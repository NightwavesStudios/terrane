#!/usr/bin/env node
/**
 * Work the world queue for the mountain-biking crawl.
 *
 * The crawl is a queue, not a one-off. `data/biking/crawl/queue.json` lists the
 * riding regions of the world, each one a bbox inside a Geofabrik OpenStreetMap
 * extract. This runner takes the next `--batch` regions, runs the collector on
 * each, and writes what it did to `data/biking/crawl/ledger.json` after every
 * region. A later run therefore starts where the last one stopped: a region is
 * skipped when the ledger says it is done, unless `--retry` names it.
 *
 * Per region it does exactly what the collector does by hand:
 *
 *   1. make sure the region's Geofabrik extract is in `.cache/biking/crawl`;
 *   2. run `scripts/biking/fetch-osm-trails.py` with the region id, label and
 *      bbox, which joins the OSM ways of one named trail into one line and
 *      writes the worksheet and the geometry shard;
 *   3. count the trails, the official ones and the map-data-only ones, and
 *      record them.
 *
 * Access comes from `data/biking/crawl/access.json`: a region with a verified
 * land-manager or operator page is `official`; a region without one is
 * `map-only`, and its trails publish with the map-data-only badge. The runner
 * never decides access itself.
 *
 * A region that fails is recorded with its error and the batch continues, so
 * one bad bbox cannot stop the other 29.
 *
 * Usage:
 *   npm run biking:crawl -- --batch 30
 *   npm run biking:crawl -- --batch 5 --retry
 *   npm run biking:crawl -- --ids bend-oregon,sedona-arizona
 *   npm run biking:crawl -- --list
 */
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { spawn } from "node:child_process";
import path from "node:path";
import process from "node:process";

const ROOT = process.cwd();
const QUEUE_FILE = path.join(ROOT, "data", "biking", "crawl", "queue.json");
const LEDGER_FILE = path.join(ROOT, "data", "biking", "crawl", "ledger.json");
const ACCESS_FILE = path.join(ROOT, "data", "biking", "crawl", "access.json");
const CACHE_DIR = path.join(ROOT, ".cache", "biking", "crawl");
const RECORD_DIR = path.join(ROOT, "data", "biking", "records");
const EXTRACT_ROOT = "https://download.geofabrik.de";
const MIN_EXTRACT_BYTES = 1_000_000;

function readJson(file, fallback) {
  if (!existsSync(file)) return fallback;
  return JSON.parse(readFileSync(file, "utf8"));
}

function writeJson(file, value) {
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, `${JSON.stringify(value, null, 1)}\n`);
}

function today() {
  return new Date().toISOString().slice(0, 10);
}

/** The cached file name of one Geofabrik extract. */
export function cacheName(extract) {
  return `${extract.replace(/\//g, "-")}.osm.pbf`;
}

/** Run one command and settle with its output, never throwing on a status. */
function run(command, args, options = {}) {
  return new Promise((resolve) => {
    const child = spawn(command, args, { cwd: ROOT, ...options });
    let stdout = "";
    let stderr = "";
    child.stdout?.on("data", (chunk) => {
      stdout += chunk;
    });
    child.stderr?.on("data", (chunk) => {
      stderr += chunk;
    });
    child.on("error", (error) => resolve({ status: 1, stdout, stderr: error.message }));
    child.on("close", (status) => resolve({ status, stdout, stderr }));
  });
}

/** The extract file, downloaded first when the cache does not hold it. */
export async function ensureExtract(extract) {
  const file = path.join(CACHE_DIR, cacheName(extract));
  if (existsSync(file) && statSync(file).size > MIN_EXTRACT_BYTES) return file;
  mkdirSync(CACHE_DIR, { recursive: true });
  const url = `${EXTRACT_ROOT}/${extract}-latest.osm.pbf`;
  console.log(`crawl: fetch ${url}`);
  const result = await run("curl", ["-sL", "--retry", "3", "-C", "-", "-o", file, url], {
    stdio: "ignore",
  });
  if (result.status !== 0 || !existsSync(file) || statSync(file).size <= MIN_EXTRACT_BYTES) {
    throw new Error(`the extract ${url} could not be fetched`);
  }
  return file;
}

/** Run the collector for one region and return its worksheet. */
export async function collectRegion(region, pbf) {
  const result = await run("python3", [
    "scripts/biking/fetch-osm-trails.py",
    "--pbf",
    pbf,
    "--region-id",
    region.id,
    "--region",
    region.region,
    "--country",
    region.country ?? "Not stated",
    `--bbox=${region.bbox.join(",")}`,
  ]);
  if (result.status !== 0) {
    const detail = `${result.stderr}${result.stdout}`.trim().split("\n").slice(-2).join(" ");
    throw new Error(detail || "the collector failed");
  }
  return readJson(path.join(RECORD_DIR, `${region.id}.json`), null);
}

/** The counts one finished region contributes to the ledger. */
export function regionCounts(sheet) {
  const trails = sheet?.trails ?? [];
  const official = trails.filter((trail) => trail.accessSourceId && trail.accessSourceId !== "osm");
  return {
    trails: trails.length,
    official: official.length,
    mapOnly: trails.length - official.length,
    withheld: (sheet?.rejected ?? []).length,
    areas: (sheet?.areas ?? []).length,
  };
}

function parseArgs(argv) {
  const options = { batch: 30, retry: false, list: false, ids: null, concurrency: 3 };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--batch") options.batch = Number(argv[++index]);
    else if (arg === "--retry") options.retry = true;
    else if (arg === "--list") options.list = true;
    else if (arg === "--concurrency") options.concurrency = Number(argv[++index]);
    else if (arg === "--ids") options.ids = String(argv[++index] ?? "").split(",").filter(Boolean);
    else if (arg.startsWith("--batch=")) options.batch = Number(arg.slice(8));
    else if (arg.startsWith("--ids=")) options.ids = arg.slice(6).split(",").filter(Boolean);
    else if (arg.startsWith("--concurrency=")) options.concurrency = Number(arg.slice(14));
    else if (arg === "--help" || arg === "-h") {
      console.log(
        "usage: npm run biking:crawl -- --batch 30 [--concurrency 3] [--retry] [--ids a,b] [--list]",
      );
      process.exit(0);
    } else {
      console.error(`crawl: unknown argument ${arg}`);
      process.exit(2);
    }
  }
  if (!Number.isInteger(options.batch) || options.batch < 1) {
    console.error("crawl: --batch needs a whole number of regions");
    process.exit(2);
  }
  if (!Number.isInteger(options.concurrency) || options.concurrency < 1) {
    options.concurrency = 1;
  }
  return options;
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const queue = readJson(QUEUE_FILE, { regions: [] });
  const access = readJson(ACCESS_FILE, { regions: {} }).regions ?? {};
  const ledger = readJson(LEDGER_FILE, { done: [], failed: [] });
  const regions = queue.regions ?? [];

  const byId = new Map(regions.map((region) => [region.id, region]));
  const doneIds = new Set(ledger.done.map((entry) => entry.id));
  const failedIds = new Set(ledger.failed.map((entry) => entry.id));

  let batch = regions.filter((region) => !doneIds.has(region.id) && !failedIds.has(region.id));
  if (options.ids) {
    batch = options.ids.map((id) => byId.get(id)).filter(Boolean);
  } else if (options.retry) {
    batch = regions.filter((region) => !doneIds.has(region.id));
  }
  batch = batch.slice(0, options.batch);

  if (options.list) {
    console.log(
      `crawl: ${regions.length} regions queued, ${doneIds.size} done, ${failedIds.size} failed`,
    );
    for (const region of batch) console.log(`  ${region.id} — ${region.region} (${region.extract})`);
    return 0;
  }
  if (!batch.length) {
    console.log(
      "crawl: the queue has no region left to do. Add regions to data/biking/crawl/queue.json.",
    );
    return 0;
  }

  console.log(
    `crawl: ${batch.length} regions in this batch, of ${regions.length} queued, ` +
      `${options.concurrency} at a time`,
  );
  let finished = 0;
  let failed = 0;

  async function work(region, index) {
    console.log(`\ncrawl: [${index + 1}/${batch.length}] ${region.region}`);
    const entry = {
      id: region.id,
      region: region.region,
      country: region.country ?? "Not stated",
      extract: region.extract,
      bbox: region.bbox,
      batch: today(),
    };
    try {
      const pbf = await ensureExtract(region.extract);
      const sheet = await collectRegion(region, pbf);
      const counts = regionCounts(sheet);
      const decision = access[region.id] ?? {
        access: "map-only",
        scope: "no page was checked for this region",
      };
      ledger.done = ledger.done.filter((row) => row.id !== region.id);
      ledger.done.push({
        ...entry,
        finished: today(),
        access: decision.access,
        accessScope: decision.scope ?? null,
        source: decision.source ?? null,
        ...counts,
        note:
          counts.trails === 0
            ? "no named mountain-bike way in the bbox"
            : decision.access === "official"
              ? "trails carry the verified page for the region"
              : "trails publish as map data only",
      });
      ledger.failed = ledger.failed.filter((row) => row.id !== region.id);
      finished += 1;
      console.log(
        `crawl: ${region.id} — ${counts.trails} trails (${counts.official} official, ` +
          `${counts.mapOnly} map data only), ${counts.withheld} withheld`,
      );
    } catch (error) {
      ledger.failed = ledger.failed.filter((row) => row.id !== region.id);
      ledger.failed.push({ ...entry, failed: today(), error: error.message });
      failed += 1;
      console.error(`crawl: ${region.id} failed — ${error.message}`);
    }
    writeLedger(ledger, regions);
  }

  let next = 0;
  async function worker() {
    while (next < batch.length) {
      const index = next;
      next += 1;
      await work(batch[index], index);
    }
  }
  await Promise.all(
    Array.from({ length: Math.min(options.concurrency, batch.length) }, () => worker()),
  );

  writeLedger(ledger, regions);
  const doneIdsNow = new Set(ledger.done.map((entry) => entry.id));
  const failedIdsNow = new Set(ledger.failed.map((entry) => entry.id));
  const queued = regions.filter((region) => !doneIdsNow.has(region.id) && !failedIdsNow.has(region.id));
  console.log(
    `\ncrawl: batch finished ${finished}/${batch.length}, ${failed} failed. ` +
      `${doneIdsNow.size} regions done, ${failedIdsNow.size} failed, ${queued.length} still queued.`,
  );
  if (queued.length) console.log(`crawl: next batch — npm run biking:crawl -- --batch ${options.batch}`);
  return 0;
}

function writeLedger(ledger, regions) {
  const doneIds = new Set(ledger.done.map((entry) => entry.id));
  const failedIds = new Set(ledger.failed.map((entry) => entry.id));
  const queued = regions.filter((region) => !doneIds.has(region.id) && !failedIds.has(region.id));
  const sum = (key) => ledger.done.reduce((total, entry) => total + (entry[key] ?? 0), 0);
  const body = {
    updated: today(),
    note:
      "The crawl ledger. `done` is what each finished region produced, `failed` is what could not be read and why, `queued` is what is still to do. A run skips a region that is in `done`, so the crawl continues from here.",
    queue: {
      file: "data/biking/crawl/queue.json",
      updated: ledger.queue?.updated ?? today(),
      regions: regions.length,
    },
    counts: {
      regions: regions.length,
      done: ledger.done.length,
      failed: ledger.failed.length,
      queued: queued.length,
      trails: sum("trails"),
      official: sum("official"),
      mapOnly: sum("mapOnly"),
      withheld: sum("withheld"),
      areas: sum("areas"),
      empty: ledger.done.filter((entry) => entry.trails === 0).length,
    },
    queued: queued.map((region) => ({ id: region.id, region: region.region, country: region.country ?? null })),
    done: [...ledger.done].sort((left, right) => left.id.localeCompare(right.id)),
    failed: [...ledger.failed].sort((left, right) => left.id.localeCompare(right.id)),
  };
  writeJson(LEDGER_FILE, body);
}

const isMain =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname);
if (isMain) {
  main()
    .then((code) => process.exit(code))
    .catch((error) => {
      console.error(`crawl: failed — ${error.message}`);
      process.exit(1);
    });
}
