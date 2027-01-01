#!/usr/bin/env node
/**
 * Work the world queue for the mountain-biking crawl.
 *
 * The crawl is a queue, not a one-off. `data/biking/crawl/queue-admin2-world.json`
 * lists the current riding regions (the district layer for European countries
 * that had only admin1/state/country records), each one a bbox inside a
 * Geofabrik OpenStreetMap extract. The drained world queue stays in
 * `data/biking/crawl/queue.json`, the drained France/Germany admin-3 queue in
 * `data/biking/crawl/queue-admin3.json` and the drained admin-2 Polish powiat
 * queue in `data/biking/crawl/queue-admin2.json`; all are kept as they are.
 * This runner takes the next `--batch` regions, runs the collector on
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
 *      record them;
 *   4. delete the extract at once. A finished extract is never kept: a world
 *      crawl would fill the disk. One extract can serve more than one region
 *      of a batch (British Columbia holds Whistler and Fernie), so the file
 *      goes as soon as the last region that names it is collected, and it is
 *      fetched only once while those regions run. The extract also goes when
 *      a region fails.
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
 *   npm run biking:crawl -- --batch 15
 *   npm run biking:crawl -- --batch 5 --retry
 *   npm run biking:crawl -- --ids bend-oregon,sedona-arizona
 *   npm run biking:crawl -- --list
 */
import {
  createReadStream,
  createWriteStream,
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { pipeline } from "node:stream/promises";
import { spawn } from "node:child_process";
import path from "node:path";
import process from "node:process";

const ROOT = process.cwd();
const QUEUE_FILE = path.join(ROOT, "data", "biking", "crawl", "queue-admin2-world.json");
const QUEUE_REL = "data/biking/crawl/queue-admin2-world.json";
const LEDGER_FILE = path.join(ROOT, "data", "biking", "crawl", "ledger.json");
const ACCESS_FILE = path.join(ROOT, "data", "biking", "crawl", "access.json");
const CACHE_DIR = path.join(ROOT, ".cache", "biking", "crawl");
const RECORD_DIR = path.join(ROOT, "data", "biking", "records");
const EXTRACT_ROOT = "https://download.geofabrik.de";
const MIN_EXTRACT_BYTES = 1_000_000;
/* One connection to Geofabrik is slow. Four byte ranges in parallel fill the
   file in a fraction of the time, which is what a 1.25 GB province needs. */
const DOWNLOAD_PARTS = 4;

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

/**
 * The full size the server states for an extract, or null when it does not say.
 * Geofabrik answers with two redirects first, and each of those carries the
 * small length of its own body. The file is the last content-length.
 */
async function remoteExtractSize(url) {
  const result = await run("curl", ["-sIL", "--retry", "3", url]);
  const found = [...result.stdout.matchAll(/content-length:\s*(\d+)/gi)];
  return found.length ? Number(found[found.length - 1][1]) : null;
}

/** The md5 the server publishes beside an extract, or null when it does not. */
async function remoteMd5(url) {
  const result = await run("curl", ["-sfL", "--retry", "3", `${url}.md5`]);
  const match = result.status === 0 ? /^([0-9a-f]{32})\b/i.exec(result.stdout.trim()) : null;
  return match ? match[1].toLowerCase() : null;
}

/** The md5 of a local file, or null when md5sum is not there. */
async function localMd5(file) {
  const result = await run("md5sum", [file]);
  if (result.status !== 0) return null;
  return result.stdout.trim().split(/\s+/)[0].toLowerCase();
}

/**
 * One byte range, kept and resumed across retries until it holds exactly the
 * bytes it was asked for. A transfer that crawls below 2 KB/s for a minute is
 * stopped, and the next attempt starts from the byte it had reached.
 */
async function fetchPart(url, part, start, end) {
  const want = end - start + 1;
  for (let attempt = 1; attempt <= 6; attempt += 1) {
    const have = existsSync(part) ? statSync(part).size : 0;
    if (have === want) return;
    if (have > want) rmSync(part, { force: true });
    const done = existsSync(part) ? statSync(part).size : 0;
    const tail = `${part}.tail`;
    rmSync(tail, { force: true });
    await run(
      "curl",
      [
        "-fsL",
        "--retry",
        "2",
        "--speed-limit",
        "2000",
        "--speed-time",
        "60",
        "-r",
        `${start + done}-${end}`,
        "-o",
        tail,
        url,
      ],
      { stdio: "ignore" },
    );
    if (existsSync(tail) && statSync(tail).size > 0) {
      const out = createWriteStream(part, { flags: "a" });
      await pipeline(createReadStream(tail), out);
      rmSync(tail, { force: true });
    }
    const size = existsSync(part) ? statSync(part).size : 0;
    if (size === want) return;
    if (attempt === 6) {
      throw new Error(`${path.basename(part)} of ${url} is ${size} bytes, not ${want}`);
    }
    await new Promise((resolve) => setTimeout(resolve, 2000 * attempt));
  }
}

/**
 * Download one extract in parallel byte ranges and join them in order. The
 * parts are deleted as they are joined, so the disk holds the finished file
 * and the parts still to read, never two whole copies.
 */
async function fetchInParts(url, file, expected) {
  const span = Math.ceil(expected / DOWNLOAD_PARTS);
  const parts = [];
  const jobs = [];
  for (let index = 0; index < DOWNLOAD_PARTS; index += 1) {
    const start = index * span;
    if (start > expected - 1) break;
    const end = Math.min(start + span - 1, expected - 1);
    const part = `${file}.part-${index}`;
    parts.push(part);
    jobs.push(fetchPart(url, part, start, end));
  }
  try {
    await Promise.all(jobs);
  } catch (error) {
    for (const part of parts) rmSync(part, { force: true });
    throw new Error(`the extract ${url} could not be fetched: ${error.message}`);
  }
  rmSync(file, { force: true });
  const out = createWriteStream(file);
  /* Each part adds its own listeners to the one stream; that is expected. */
  out.setMaxListeners(0);
  for (const part of parts) {
    await pipeline(createReadStream(part), out, { end: false });
    rmSync(part, { force: true });
  }
  await new Promise((resolve, reject) => {
    out.end((error) => (error ? reject(error) : resolve()));
  });
}

/**
 * The extract file, downloaded first when the cache does not hold all of it.
 * A half-written file from a stopped run is not a usable extract: it reads as
 * `PBF error: unexpected EOF`. The file is kept only when its size is the size
 * the server states, and a short file is fetched again in parts.
 */
/** True when the extract opens and parses to the end with osmium. */
async function extractParses(file) {
  const result = await run("python3", ["scripts/biking/check-extract.py", file]);
  return result.status === 0;
}

/**
 * A small extract (under MIN_EXTRACT_BYTES) is accepted only when both checks
 * pass: its size equals the size Geofabrik states for it, and the file opens
 * and parses as a valid extract. Any other small file is rejected as before.
 */
async function smallExtractOk(file, expected) {
  if (expected === null || !existsSync(file)) return false;
  if (statSync(file).size !== expected) return false;
  return extractParses(file);
}

export async function ensureExtract(extract) {
  const file = path.join(CACHE_DIR, cacheName(extract));
  const url = `${EXTRACT_ROOT}/${extract}-latest.osm.pbf`;
  mkdirSync(CACHE_DIR, { recursive: true });
  const expected = await remoteExtractSize(url);
  if (existsSync(file)) {
    if (statSync(file).size > MIN_EXTRACT_BYTES) {
      if (expected === null || statSync(file).size === expected) return file;
      console.log(`crawl: discard a short copy of ${url}`);
      rmSync(file, { force: true });
    } else if (await smallExtractOk(file, expected)) {
      return file;
    }
  }
  console.log(`crawl: fetch ${url}${expected ? ` (${(expected / 1e6).toFixed(0)} MB)` : ""}`);
  const wanted = await remoteMd5(url);
  for (let attempt = 1; attempt <= 2; attempt += 1) {
    if (expected && expected > MIN_EXTRACT_BYTES) {
      await fetchInParts(url, file, expected);
    } else {
      await run("curl", ["-fsL", "--retry", "3", "-o", file, url], { stdio: "ignore" });
    }
    if (!existsSync(file)) {
      throw new Error(`the extract ${url} could not be fetched`);
    }
    const size = statSync(file).size;
    if (size <= MIN_EXTRACT_BYTES) {
      if (!(await smallExtractOk(file, expected))) {
        throw new Error(`the extract ${url} could not be fetched`);
      }
    } else if (expected !== null && size !== expected) {
      throw new Error(
        `the extract ${url} is ${size} bytes, not the ${expected} the server states`,
      );
    }
    if (!wanted) return file;
    const got = await localMd5(file);
    if (got === wanted) return file;
    rmSync(file, { force: true });
    console.log(`crawl: the copy of ${url} is corrupt (md5 ${got}, server states ${wanted})`);
    if (attempt === 2) {
      throw new Error(`the extract ${url} is corrupt (md5 ${got}, server states ${wanted})`);
    }
  }
  return file;
}

/** The extract downloads that are running, so a shared extract is fetched once. */
const inflight = new Map();

/** Delete a finished extract and return the bytes it held. */
export function removeExtract(file) {
  if (!file || !existsSync(file)) return 0;
  const bytes = statSync(file).size;
  rmSync(file, { force: true });
  return bytes;
}

/* One download per extract, shared by every region of the batch that names it. */
async function ensureSharedExtract(extract) {
  if (!inflight.has(extract)) {
    const download = ensureExtract(extract).finally(() => inflight.delete(extract));
    inflight.set(extract, download);
  }
  return inflight.get(extract);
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

/** Why a region with no trail stays empty: written into the ledger so it is not retried. */
export function emptyReason(sheet) {
  const reasons = new Map();
  for (const row of sheet?.rejected ?? []) {
    const key = String(row.reason ?? "withheld");
    reasons.set(key, (reasons.get(key) ?? 0) + 1);
  }
  const withheld = [...reasons.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([reason, count]) => `${count} withheld (${reason})`)
    .join(", ");
  return (
    "empty after a widened scan of the extract: named highway=path|track|cycleway|bridleway ways " +
    "with mtb:scale, mtb:scale:imba, mtb:type, mtb=yes or bicycle=yes, " +
    "and member ways of route=mtb or mtb/bicycle-tagged route relations (named or unnamed), in the bbox" +
    (withheld ? `; ${withheld}` : "; no candidate way") +
    "; do not retry"
  );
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
  const options = { batch: 15, retry: false, list: false, ids: null, concurrency: 3 };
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
        "usage: npm run biking:crawl -- --batch 15 [--concurrency 3] [--retry] [--ids a,b] [--list]",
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
      `crawl: the queue has no region left to do. Add regions to ${QUEUE_REL}.`,
    );
    return 0;
  }

  console.log(
    `crawl: ${batch.length} regions in this batch, of ${regions.length} queued, ` +
      `${options.concurrency} at a time`,
  );
  let finished = 0;
  let failed = 0;
  let freed = 0;
  /* How many regions of this batch still need each extract. */
  const pendingExtracts = new Map();
  for (const region of batch) {
    pendingExtracts.set(region.extract, (pendingExtracts.get(region.extract) ?? 0) + 1);
  }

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
    let pbf = null;
    try {
      pbf = await ensureSharedExtract(region.extract);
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
            ? emptyReason(sheet)
            : decision.access === "official"
              ? decision.scope
                ? `trails carry the verified page: ${decision.scope}`
                : "trails carry the verified page for the region"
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
    } finally {
      /* The trails and their lines are on disk. When no other region of this
         batch needs the same extract, delete it and free the space. */
      const left = (pendingExtracts.get(region.extract) ?? 1) - 1;
      pendingExtracts.set(region.extract, left);
      if (left <= 0 && pbf) {
        const doneNow = new Set(ledger.done.map((row) => row.id));
        const failedNow = new Set(ledger.failed.map((row) => row.id));
        const stillQueued = regions.filter(
          (row) =>
            row.extract === region.extract &&
            !doneNow.has(row.id) &&
            !failedNow.has(row.id),
        ).length;
        if (stillQueued > 0) {
          console.log(
            `crawl: kept the ${region.extract} extract for ${stillQueued} queued region(s)`,
          );
        } else {
          const bytes = removeExtract(pbf);
          freed += bytes;
          if (bytes) {
            console.log(
              `crawl: removed the ${region.extract} extract (${(bytes / 1e6).toFixed(0)} MB)`,
            );
          }
        }
      }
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
      `${doneIdsNow.size} regions done, ${failedIdsNow.size} failed, ${queued.length} still queued. ` +
      `${(freed / 1e6).toFixed(0)} MB of extracts deleted.`,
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
      file: QUEUE_REL,
      updated: today(),
      regions: regions.length,
    },
    counts: {
      regions: doneIds.size + failedIds.size + queued.length,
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
