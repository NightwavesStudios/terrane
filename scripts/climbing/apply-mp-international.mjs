#!/usr/bin/env node
/**
 * Turn harvested International directory facts into catalogue rows.
 *
 * Every area becomes a normal 18-field climbing row: numeric Mountain Project
 * key, tier-1 area page, source-only evidence (no invented access verdict).
 * A parent area that is published becomes the row's hierarchy parent, so the
 * final fold gives the family one point on its crag. The same audit, hierarchy
 * fold, near-duplicate merge and count scripts run afterwards; there is no
 * parallel row format.
 *
 * An area is matched before a row is added:
 *   1. a published row with the same Mountain Project id;
 *   2. a published row with the same normalized name within 200 m.
 * A match updates the row's directory fields, so one crag never gets a second
 * point. Only a real miss creates a row.
 *
 * Usage:
 *   node scripts/climbing/apply-mp-international.mjs
 *   node scripts/climbing/apply-mp-international.mjs --report
 *   node scripts/climbing/apply-mp-international.mjs --limit 50
 *
 * `--report` writes the report only and creates no row. `--limit N` caps the
 * rows created in one pass, in directory order, so a new source can be sampled
 * before a full apply.
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import {
  bucketOf,
  distanceMeters,
  loadRows,
  normalizedName,
  writeJsonFile,
  writeShards,
} from "../lib/climbing-spot-shards.mjs";
import { rowForArea } from "../lib/mp-international.mjs";

const DIRECTORY_FILE = "data/climbing/mp-international.json";
const LEDGER_FILE = "data/climbing/mp-international-ledger.json";
const APPLIED_FILE = "data/climbing/mp-international-applied.json";
const REPORT_FILE = "reports/climbing/mp-international.json";
const REPORT_MD = "reports/climbing/mp-international.md";
const MP_COVERAGE = "reports/climbing/mp-coverage.json";
const MATCH_RADIUS_M = 200;
const reportOnly = process.argv.includes("--report");
const limitIndex = process.argv.indexOf("--limit");
const limitRaw = limitIndex >= 0 ? process.argv[limitIndex + 1] : null;
const limit = limitRaw === null ? Infinity : Number(limitRaw);
if (limitRaw !== null && !(Number.isInteger(limit) && limit > 0)) {
  throw new Error("--limit needs a positive whole number, for example --limit 50.");
}

if (!existsSync(DIRECTORY_FILE)) {
  throw new Error(
    `${DIRECTORY_FILE} is missing. Run node scripts/climbing/fetch-mp-international.mjs first.`,
  );
}
const directory = JSON.parse(readFileSync(DIRECTORY_FILE, "utf8"));
const fields = directory.fields ?? [];
const areas = (directory.areas ?? []).map((values) =>
  Object.fromEntries(fields.map((field, index) => [field, values[index]])),
);
const directoryIds = new Set(areas.map((area) => String(area.id)));
/* The directory's own parent edges give each area its children, and their
   points decide whether the area is a crag or a grouping. */
const childrenByParent = new Map();
for (const area of areas) {
  const parent = area.parentId ? String(area.parentId) : null;
  if (!parent) continue;
  const list = childrenByParent.get(parent) ?? [];
  list.push(area);
  childrenByParent.set(parent, list);
}
const ledger = existsSync(LEDGER_FILE)
  ? JSON.parse(readFileSync(LEDGER_FILE, "utf8"))
  : { queue: [], visited: {}, batches: [] };
const applied = existsSync(APPLIED_FILE)
  ? JSON.parse(readFileSync(APPLIED_FILE, "utf8"))
  : { added: [], matched: {}, batches: [] };
applied.added = applied.added ?? [];
applied.matched = applied.matched ?? {};
applied.batches = applied.batches ?? [];

const rows = loadRows();
for (const row of rows) while (row.length < 18) row.push(null);
const byKey = new Map(rows.map((row) => [String(row[1]), row]));
const published = rows.filter((row) => row[10] !== 0);
const byMpId = new Map();
for (const row of published) {
  if (row[15]) byMpId.set(String(row[15]), row);
}
const byName = new Map();
for (const row of published) {
  if (!Number.isFinite(row[4]) || !Number.isFinite(row[5])) continue;
  const name = normalizedName(row[0]);
  if (!name) continue;
  const list = byName.get(name) ?? [];
  list.push(row);
  byName.set(name, list);
}

let addedThisPass = 0;
let matchedThisPass = 0;
let parentedThisPass = 0;
const addedCountries = {};
if (!reportOnly) {
  for (const area of areas) {
    if (addedThisPass >= limit) break;
    const id = String(area.id);
    if (!area.name || !Number.isFinite(area.lat) || !Number.isFinite(area.lon)) {
      continue;
    }
    const existing = byKey.get(id) ?? byMpId.get(id);
    if (existing) {
      if (!applied.added.includes(id)) applied.matched[id] = String(existing[1]);
      continue;
    }
    const name = normalizedName(area.name);
    let best = null;
    for (const candidate of byName.get(name) ?? []) {
      const distance = distanceMeters(candidate, [null, null, null, null, area.lat, area.lon]);
      if (distance > MATCH_RADIUS_M) continue;
      if (!best || distance < best.distance) best = { row: candidate, distance };
    }
    if (best) {
      best.row[15] = id;
      best.row[16] = area.areaType ?? null;
      byMpId.set(id, best.row);
      applied.matched[id] = String(best.row[1]);
      matchedThisPass += 1;
      continue;
    }
    const row = rowForArea(area, childrenByParent.get(id) ?? []);
    if (!row) continue;
    rows.push(row);
    byKey.set(id, row);
    byMpId.set(id, row);
    applied.added.push(id);
    const list = byName.get(name) ?? [];
    list.push(row);
    byName.set(name, list);
    addedCountries[area.country ?? ""] = (addedCountries[area.country ?? ""] ?? 0) + 1;
    addedThisPass += 1;
  }
  /* A published directory parent is the hierarchy edge. The final fold uses
     it; without it a late-added parent can never take the point back from its
     children. Link only rows this source added, and only to published rows. */
  for (const area of areas) {
    const id = String(area.id);
    if (!applied.added.includes(id)) continue;
    const row = byKey.get(id);
    if (!row || row[10] === 0) continue;
    const parentId = area.parentId ? String(area.parentId) : null;
    if (!parentId || parentId === id) continue;
    const parent = byKey.get(parentId);
    if (!parent || parent[10] === 0) continue;
    if (String(row[7]) !== parentId) {
      row[7] = parentId;
      parentedThisPass += 1;
    }
    parent[8] = Array.isArray(parent[8]) ? parent[8] : [];
    const bucket = bucketOf(String(row[1]));
    if (!parent[8].includes(bucket)) parent[8].push(bucket);
  }
  if (addedThisPass || matchedThisPass || parentedThisPass) {
    writeShards(rows);
    applied.batches.push({
      at: new Date().toISOString(),
      batch: ledger.batches?.length ?? 0,
      directoryAreas: areas.length,
      added: addedThisPass,
      matched: matchedThisPass,
      addedCountries,
    });
  }
  writeJsonFile(APPLIED_FILE, {
    generatedAt: new Date().toISOString().slice(0, 10),
    rule:
      "A harvested area matches a published row by the same Mountain Project id, then by the same normalized name within 200 m. A match updates the directory fields; only a miss becomes a new row.",
    added: [...applied.added].sort((left, right) =>
      left.localeCompare(right, "en", { numeric: true }),
    ),
    matched: Object.fromEntries(
      Object.entries(applied.matched).sort(([left], [right]) =>
        left.localeCompare(right, "en", { numeric: true }),
      ),
    ),
    batches: applied.batches,
  });
}

/* Current facts after the shared pipeline has run (fold, merge, audit). */
const addedRows = applied.added
  .map((id) => byKey.get(String(id)))
  .filter(Boolean);
const addedPoints = addedRows.filter((row) => row[17] === 1 && row[10] !== 0);
const matchedRows = Object.entries(applied.matched)
  .map(([id, key]) => [id, byKey.get(String(key))])
  .filter(([, row]) => Boolean(row));
const directoryRowIds = new Set(
  areas
    .map((area) => String(area.id))
    .filter((id) => byKey.has(id) || byMpId.has(id)),
);
const countryStats = new Map();
const countryEntry = (country) => {
  const key = country || "Unknown";
  const entry = countryStats.get(key) ?? {
    country: key,
    directoryAreas: 0,
    rows: 0,
    mapPoints: 0,
    added: 0,
  };
  countryStats.set(key, entry);
  return entry;
};
for (const area of areas) {
  if (area.country) countryEntry(area.country).directoryAreas += 1;
}
for (const area of areas) {
  const row = byKey.get(String(area.id)) ?? byMpId.get(String(area.id));
  if (!row) continue;
  const entry = countryEntry(area.country ?? row[2]);
  entry.rows += 1;
  if (row[17] === 1 && row[10] !== 0) entry.mapPoints += 1;
  if (applied.added.includes(String(area.id))) entry.added += 1;
}
const countries = [...countryStats.values()].sort(
  (left, right) =>
    right.added - left.added ||
    right.directoryAreas - left.directoryAreas ||
    left.country.localeCompare(right.country),
);

const publishedNow = rows.filter((row) => row[10] !== 0);
const harvestedCountries = new Set(areas.map((area) => area.country).filter(Boolean));
const coverage = existsSync(MP_COVERAGE)
  ? JSON.parse(readFileSync(MP_COVERAGE, "utf8"))
  : { thinCoverage: [] };
const stillThin = (coverage.thinCoverage ?? []).map((entry) => {
  const areaCount = countryStats.get(entry.country)?.directoryAreas ?? 0;
  const rowsNow = publishedNow.filter((row) => row[2] === entry.country).length;
  let reason;
  if (!harvestedCountries.has(entry.country)) {
    reason = "not reached: no International directory page harvested for this country yet";
  } else if (areaCount > 0 && rowsNow === 0) {
    reason = "harvested, but no area has a usable point or the audit blocked the rows";
  } else {
    reason = "below the MP id share threshold; the next batch adds more areas";
  }
  return { ...entry, harvestedAreas: areaCount, rowsNow, reason };
});

const lastBatch = (ledger.batches ?? []).at(-1) ?? null;
const report = {
  generatedAt: new Date().toISOString().slice(0, 10),
  source:
    "Mountain Project public area directory pages in the International branch. Directory fields only; no route, grade, description, photograph or topo.",
  method:
    "Depth-first crawl from a continent root, robots.txt Crawl-delay obeyed, cached under .cache/mp-international/. Each area becomes a normal row or matches an existing crag by MP id, then by name within 200 m. The shared fold, near-duplicate merge, audit and count scripts do the rest.",
  areasSeen: Object.keys(ledger.visited ?? {}).length,
  directoryAreas: areas.length,
  queueRemaining: (ledger.queue ?? []).length,
  batchesSoFar: (ledger.batches ?? []).length,
  lastBatch,
  coverage: {
    directoryIdsWithRow: directoryRowIds.size,
    rowsAdded: applied.added.length,
    matchedByMpIdOrLocation: Object.keys(applied.matched).length,
    addedRowsStillPresent: addedRows.length,
    addedRowsWithMapPoint: addedPoints.length,
    addedRowsMergedOrBlocked: addedRows.length - addedPoints.length,
    addedThisPass,
    matchedThisPass,
  },
  countries,
  stillThin,
  appliedBatches: applied.batches,
};
const lines = [
  "# Mountain Project International coverage",
  "",
  `Generated: ${report.generatedAt}`,
  "",
  report.method,
  "",
  `- Directory areas seen: **${report.areasSeen.toLocaleString("en-US")}**`,
  `- Areas with a usable point: **${report.directoryAreas.toLocaleString("en-US")}**`,
  `- Directory ids with a row: **${directoryRowIds.size.toLocaleString("en-US")}**`,
  `- Rows added by this source: **${report.coverage.rowsAdded.toLocaleString("en-US")}**`,
  `- New rows that still carry a map point: **${report.coverage.addedRowsWithMapPoint.toLocaleString("en-US")}**`,
  `- Matched to an existing crag: **${report.coverage.matchedByMpIdOrLocation.toLocaleString("en-US")}**`,
  `- Queue remaining: **${report.queueRemaining.toLocaleString("en-US")}**`,
  "",
  lastBatch
    ? `Last batch: ${lastBatch.number}, ${lastBatch.pagesProcessed} pages in ${lastBatch.durationSeconds}s, ${lastBatch.networkFetches} network and ${lastBatch.cacheHits} cache.`
    : "No batch has run yet.",
  "",
  "## New map points per country",
  "",
  "| Country | Directory areas | Rows now | Map points | Rows added |",
  "| --- | ---: | ---: | ---: | ---: |",
  ...countries
    .filter((entry) => entry.directoryAreas)
    .map(
      (entry) =>
        `| ${entry.country} | ${entry.directoryAreas} | ${entry.rows} | ${entry.mapPoints} | ${entry.added} |`,
    ),
  "",
  "## Countries still thin",
  "",
  stillThin.length
    ? [
        "| Country | Rows | Rows with an MP id | Harvested areas | Reason |",
        "| --- | ---: | ---: | ---: | --- |",
        ...stillThin.map(
          (entry) =>
            `| ${entry.country} | ${entry.rows} | ${entry.rowsWithMpId} | ${entry.harvestedAreas} | ${entry.reason} |`,
        ),
      ].join("\n")
    : "No country is below the threshold.",
  "",
];
writeJsonFile(REPORT_FILE, report);
writeFileSync(REPORT_MD, `${lines.join("\n")}\n`, "utf8");

console.log(
  `International directory: ${report.directoryAreas.toLocaleString("en-US")} areas with facts; ` +
    `${directoryRowIds.size.toLocaleString("en-US")} ids have a row; ` +
    `${addedThisPass} added, ${matchedThisPass} matched and ${parentedThisPass} parent links set this pass` +
    `${Number.isFinite(limit) ? ` (limit ${limit})` : ""}; ` +
    `${addedPoints.length.toLocaleString("en-US")} new rows carry a map point after the final fold.`,
);
