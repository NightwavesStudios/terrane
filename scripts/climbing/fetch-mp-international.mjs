#!/usr/bin/env node
/**
 * Harvest directory facts from Mountain Project's International branch.
 *
 * The sitemap gives every area id and slug but no country or point, and the
 * OpenBeta mirror behind the US pass has no international rows. This stage
 * follows the public International area pages, starting at a continent root,
 * and stores directory fields only: id, name, slug, point, breadcrumb and the
 * child areas the page lists. It never reads or stores a route, grade,
 * description, photograph or topo.
 *
 * Politeness and resumability:
 *   - robots.txt is read first and its Crawl-delay is obeyed (60 s today);
 *   - every page is cached under `.cache/mp-international/`, so a re-run costs
 *     nothing for a page already read;
 *   - the queue and visited facts live in a committed ledger, so a later run
 *     continues where the last one stopped;
 *   - `--limit` caps one run. A batch commits its own coverage report.
 *
 * A page is processed depth-first, so a small batch reaches real areas under a
 * country instead of stopping at every country node.
 *
 * Usage:
 *   node scripts/climbing/fetch-mp-international.mjs --limit 30
 *   node scripts/climbing/fetch-mp-international.mjs --root 106661469
 *   node scripts/climbing/fetch-mp-international.mjs --all-roots
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import {
  CONTINENT_IDS,
  MP_FIELDS,
  parseAreaPage,
} from "../lib/mp-international.mjs";

const BASE = "https://www.mountainproject.com";
const ROBOTS_URL = `${BASE}/robots.txt`;
const SITEMAP_FILE = "data/climbing/mp-areas.json";
const DIRECTORY_FILE = "data/climbing/mp-international.json";
const LEDGER_FILE = "data/climbing/mp-international-ledger.json";
const CACHE_DIR = ".cache/mp-international";
const USER_AGENT =
  "Terrane climbing directory bot (directory fields only; https://github.com/NightwavesStudios/terrane)";
const DEFAULT_LIMIT = 30;

function argValue(name) {
  const index = process.argv.indexOf(name);
  return index >= 0 ? process.argv[index + 1] : null;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function readJson(file, fallback) {
  try {
    return JSON.parse(readFileSync(file, "utf8"));
  } catch {
    return fallback;
  }
}

function writeJson(file, value) {
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`, "utf8");
}

/** Read robots.txt and return the crawl delay and whether /area is allowed. */
async function robotsPolicy() {
  const response = await fetch(ROBOTS_URL, {
    headers: { "user-agent": USER_AGENT },
    signal: AbortSignal.timeout(30_000),
  });
  if (!response.ok) {
    throw new Error(`robots.txt returned HTTP ${response.status}`);
  }
  const text = await response.text();
  let applies = false;
  let delay = 60;
  const disallow = [];
  for (const line of text.split(/\r?\n/)) {
    const clean = line.replace(/#.*/, "").trim();
    if (!clean) continue;
    const [rawKey, ...rest] = clean.split(":");
    const key = rawKey.trim().toLowerCase();
    const value = rest.join(":").trim();
    if (key === "user-agent") applies = value === "*";
    if (!applies) continue;
    if (key === "crawl-delay") delay = Number(value) || delay;
    if (key === "disallow") disallow.push(value);
  }
  if (disallow.some((value) => value === "/" || value.startsWith("/area"))) {
    throw new Error("robots.txt disallows the area pages; the harvest stops.");
  }
  return { delaySeconds: Math.max(1, delay), text: text.slice(0, 4000) };
}

const limit = Math.max(1, Number(argValue("--limit") ?? DEFAULT_LIMIT));
const allRoots = process.argv.includes("--all-roots");
/* One-run flag: keep the current queue order instead of diving into the
   children of the page just read. It closes out the level-1 country list
   before the deeper branches, and the default walk stays depth-first. */
const keepQueueOrder = process.argv.includes("--keep-queue-order");
/* Deepest area level the walk follows. A level-5 page is read for its own
   facts, but its children are not queued, so no chain runs past level 5. */
const MAX_LEVEL = 5;
const requestedRoots = [];
for (let index = 0; index < process.argv.length; index += 1) {
  if (process.argv[index] === "--root" && process.argv[index + 1]) {
    requestedRoots.push(String(process.argv[index + 1]));
  }
}
const roots = allRoots
  ? Object.keys(CONTINENT_IDS).filter((id) => CONTINENT_IDS[id] !== "International")
  : requestedRoots.length
    ? requestedRoots
    : ["106660030"];

const sitemap = readJson(SITEMAP_FILE, { areas: [] });
const slugById = new Map(
  (sitemap.areas ?? []).map(([id, slug]) => [String(id), String(slug ?? "")]),
);

const ledger = readJson(LEDGER_FILE, {
  generatedAt: null,
  roots,
  crawlDelaySeconds: null,
  queue: [...roots],
  visited: {},
  failed: {},
  batches: [],
});
ledger.queue = Array.isArray(ledger.queue) ? ledger.queue : [...roots];
ledger.visited = ledger.visited ?? {};
ledger.failed = ledger.failed ?? {};
ledger.batches = ledger.batches ?? [];
for (const root of roots) {
  if (!ledger.visited[root] && !ledger.queue.includes(root)) {
    ledger.queue.push(root);
  }
}

mkdirSync(CACHE_DIR, { recursive: true });

function directoryFromVisited() {
  const areas = Object.values(ledger.visited)
    .filter(
      (area) =>
        area.level !== null &&
        area.level >= 2 &&
        area.name &&
        Number.isFinite(area.lat) &&
        Number.isFinite(area.lon),
    )
    .sort((left, right) =>
      String(left.id).localeCompare(String(right.id), "en", { numeric: true }),
    )
    .map((area) => MP_FIELDS.map((field) => area[field] ?? null));
  return {
    generatedAt: new Date().toISOString().slice(0, 10),
    source:
      "Mountain Project public area directory pages in the International branch. Directory fields only: id, name, slug, point, breadcrumb, child list. No route, grade, description, photograph or topo is read or stored.",
    method:
      "Depth-first walk from a continent root, one cached page per area, robots.txt Crawl-delay obeyed. The area-type field is not published on the page; it is derived from the child list and the name and labelled as derived.",
    crawlDelaySeconds: ledger.crawlDelaySeconds,
    fields: MP_FIELDS,
    count: areas.length,
    areas,
  };
}

const startedAt = new Date().toISOString();
const startMs = Date.now();
let processed = 0;
let networkFetches = 0;
let cacheHits = 0;
let failures = 0;
let newAreas = 0;
let addedCountries = new Set();
let crawlDelay = ledger.crawlDelaySeconds ?? 0;

if (!crawlDelay) {
  const policy = await robotsPolicy();
  crawlDelay = policy.delaySeconds;
  ledger.crawlDelaySeconds = crawlDelay;
  ledger.robots = { url: ROBOTS_URL, checkedAt: startedAt, crawlDelaySeconds: crawlDelay };
  writeJson(LEDGER_FILE, ledger);
  /* The robots request is a request too. Wait before the first page. */
  await sleep(crawlDelay * 1000);
}

while (ledger.queue.length && processed < limit) {
  const id = String(ledger.queue.shift());
  if (ledger.visited[id]) continue;
  const cacheFile = path.join(CACHE_DIR, `${id}.html`);
  let html;
  let fromCache = false;
  if (existsSync(cacheFile)) {
    html = readFileSync(cacheFile, "utf8");
    fromCache = true;
    cacheHits += 1;
  } else {
    const url = `${BASE}/area/${id}`;
    try {
      const response = await fetch(url, {
        headers: {
          "user-agent": USER_AGENT,
          accept: "text/html",
        },
        redirect: "follow",
        signal: AbortSignal.timeout(30_000),
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      html = await response.text();
      writeFileSync(cacheFile, html, "utf8");
      networkFetches += 1;
    } catch (error) {
      failures += 1;
      ledger.failed[id] = {
        at: new Date().toISOString(),
        reason: error instanceof Error ? error.message : String(error),
      };
      ledger.queue.push(id);
      writeJson(LEDGER_FILE, ledger);
      console.log(`[${processed + 1}/${limit}] ${id} failed: ${ledger.failed[id].reason}`);
      await sleep(crawlDelay * 1000);
      processed += 1;
      continue;
    }
  }

  const slug = slugById.get(id) ?? "";
  const area = parseAreaPage(html, { id, slug });
  const children = area.children ?? [];
  delete area.children;
  ledger.visited[id] = {
    ...area,
    fetchedAt: new Date().toISOString(),
    source: fromCache ? "cache" : "network",
  };
  delete ledger.failed[id];
  if (area.level !== null && area.level >= 2 && area.name) {
    newAreas += 1;
    if (area.country) addedCountries.add(area.country);
  }
  /* Depth-first: the lowest child id is processed next. A page at the level
     cap adds no children to the queue. */
  const atDepthCap = Number.isInteger(area.level) && area.level >= MAX_LEVEL;
  const pending = (atDepthCap ? [] : children)
    .map((child) => String(child.id))
    .filter((child) => !ledger.visited[child] && !ledger.queue.includes(child))
    .sort((left, right) => left.localeCompare(right, "en", { numeric: true }));
  if (keepQueueOrder) ledger.queue.push(...pending);
  else ledger.queue.unshift(...pending);
  processed += 1;
  writeJson(LEDGER_FILE, ledger);
  console.log(
    `[${processed}/${limit}] ${id} ${area.name ?? "(no name)"} level=${area.level ?? "?"} ` +
      `children=${children.length} ${fromCache ? "cache" : "network"}`,
  );
  if (!fromCache) await sleep(crawlDelay * 1000);
}

const finishedAt = new Date().toISOString();
const durationSeconds = Math.round((Date.now() - startMs) / 1000);
const batch = {
  number: ledger.batches.length + 1,
  roots,
  startedAt,
  finishedAt,
  durationSeconds,
  pagesProcessed: processed,
  networkFetches,
  cacheHits,
  failures,
  areasWithFacts: newAreas,
  countriesTouched: [...addedCountries].sort(),
  queueRemaining: ledger.queue.length,
};
ledger.batches.push(batch);
ledger.generatedAt = finishedAt.slice(0, 10);
writeJson(LEDGER_FILE, ledger);
const directory = directoryFromVisited();
writeJson(DIRECTORY_FILE, directory);

console.log(
  `Batch ${batch.number}: ${processed} pages (${networkFetches} network, ${cacheHits} cache), ` +
    `${newAreas} areas with facts, ${directory.count.toLocaleString("en-US")} directory areas, ` +
    `${Math.floor(durationSeconds / 60)}m ${durationSeconds % 60}s, ${ledger.queue.length} queued.`,
);
