#!/usr/bin/env node
/**
 * One point per crag when the source lists the same crag twice.
 *
 * Two published map points that share a normalized name and sit within 200 m
 * of each other are the same crag drawn twice. The most trustworthy row keeps
 * the point: verified first, then source-only, then OSM-only; on a tie the
 * more complete row wins, and the stable key breaks the last tie.
 *
 * Every other row in the group becomes a section: mapPoint 0, parentKey set
 * to the kept row, its own styles kept for its page and added to the kept
 * row. The group is written to `reports/climbing/near-duplicate-merges.json`
 * so a merge can be audited row by row.
 *
 * The step is idempotent: a merged row is no longer a map point, so a second
 * run finds the same groups only if the fold reset it, and then adds the same
 * styles to the same keeper.
 *
 * Usage: node scripts/climbing/merge-near-duplicate-points.mjs
 */
import { existsSync, readFileSync } from "node:fs";
import {
  bucketOf,
  distanceMeters,
  loadRows,
  normalizedName,
  writeJsonFile,
  writeShards,
} from "../lib/climbing-spot-shards.mjs";

const REPORT_FILE = "reports/climbing/near-duplicate-merges.json";
const MANIFEST_FILE = "public/data/verification.json";
const RADIUS_M = 200;

/** Verification order: an independent identity, then a source page, then OSM. */
export function verificationRank(row) {
  if (row[10] === 2) return 0;
  if (row[10] === 3) return 1;
  return 2;
}

/** Source order inside one verification class: guidebook, then source, then OSM. */
function sourceRank(row) {
  if (row[14] === 1) return 0;
  if (row[14] === 3) return 1;
  if (row[14] === 2) return 2;
  return 3;
}

/** How much of the row is filled in; a fuller row is a better keeper. */
export function completeness(row) {
  let filled = 0;
  if (typeof row[0] === "string" && row[0]) filled += 1;
  if (typeof row[2] === "string" && row[2]) filled += 1;
  if (typeof row[3] === "string" && row[3]) filled += 1;
  if (Number.isFinite(row[4]) && Number.isFinite(row[5])) filled += 1;
  if (typeof row[6] === "string" && row[6]) filled += 1;
  if (Array.isArray(row[9])) {
    filled += row[9].length;
    filled += row[9].reduce((sum, [, count]) => sum + (Number(count) || 0), 0);
  }
  if (typeof row[11] === "string" && row[11]) filled += 1;
  if (row[12] === 1) filled += 1;
  if (typeof row[13] === "string" && row[13]) filled += 1;
  if (typeof row[15] === "string" && row[15]) filled += 1;
  if (typeof row[16] === "string" && row[16]) filled += 1;
  return filled;
}

/** Group map points by normalized name, then join the ones within the radius. */
export function nearDuplicateGroups(rows) {
  const points = rows.filter(
    (row) =>
      row[10] !== 0 &&
      row[17] === 1 &&
      Number.isFinite(row[4]) &&
      Number.isFinite(row[5]) &&
      !(row[4] === 0 && row[5] === 0),
  );
  const byName = new Map();
  for (const row of points) {
    const name = normalizedName(row[0]);
    if (!name) continue;
    const bucket = byName.get(name);
    if (bucket) bucket.push(row);
    else byName.set(name, [row]);
  }

  const groups = [];
  for (const list of byName.values()) {
    if (list.length < 2) continue;
    const parent = list.map((_, index) => index);
    const find = (index) =>
      parent[index] === index ? index : (parent[index] = find(parent[index]));
    for (let left = 0; left < list.length; left += 1) {
      for (let right = left + 1; right < list.length; right += 1) {
        if (distanceMeters(list[left], list[right]) > RADIUS_M) continue;
        const a = find(left);
        const b = find(right);
        if (a !== b) parent[a] = b;
      }
    }
    const joined = new Map();
    list.forEach((row, index) => {
      const root = find(index);
      const bucket = joined.get(root);
      if (bucket) bucket.push(row);
      else joined.set(root, [row]);
    });
    for (const members of joined.values()) {
      if (members.length < 2) continue;
      groups.push([...members].sort(keeperOrder));
    }
  }
  return groups.sort((left, right) =>
    String(left[0][0]).localeCompare(String(right[0][0])),
  );
}

function keeperOrder(left, right) {
  return (
    verificationRank(left) - verificationRank(right) ||
    sourceRank(left) - sourceRank(right) ||
    completeness(right) - completeness(left) ||
    String(left[1]).localeCompare(String(right[1]))
  );
}

function sortStyles(totals) {
  return Object.entries(totals)
    .filter(([, count]) => count > 0)
    .sort((left, right) => right[1] - left[1] || left[0].localeCompare(right[0]));
}

/** The map places only a precise point; a whole-degree default is not placed. */
function placeable(row) {
  return (
    row[10] !== 0 &&
    row[17] === 1 &&
    Number.isFinite(row[4]) &&
    Number.isFinite(row[5]) &&
    !(row[4] === 0 && row[5] === 0) &&
    !(Number.isInteger(row[4]) && Number.isInteger(row[5]))
  );
}

const rows = loadRows();
for (const row of rows) while (row.length < 18) row.push(null);
const verified = new Set(
  existsSync(MANIFEST_FILE)
    ? JSON.parse(readFileSync(MANIFEST_FILE, "utf8")).verified?.climbing ?? []
    : [],
);
const drawnBefore = rows.filter(
  (row) =>
    row[10] !== 0 &&
    row[17] === 1 &&
    (row[14] === 2 ||
      row[14] === 3 ||
      verified.has(String(row[1]))),
).length;
const pointsBefore = rows.filter((row) => row[10] !== 0 && row[17] === 1).length;

const groups = nearDuplicateGroups(rows);
const ledger = [];
for (const group of groups) {
  const [keeper, ...merged] = group;
  const keeperKey = String(keeper[1]);
  const additions = {};
  for (const [style, count] of keeper[9] ?? []) {
    additions[style] = (additions[style] ?? 0) + (Number(count) || 0);
  }
  const entries = [];
  for (const row of merged) {
    const distance = distanceMeters(keeper, row);
    entries.push({
      key: String(row[1]),
      name: row[0],
      distanceM: Math.round(distance),
      disciplineTotal: (row[9] ?? []).reduce(
        (sum, [, count]) => sum + (Number(count) || 0),
        0,
      ),
      verification:
        row[10] === 2 ? "verified" : row[10] === 3 ? "source" : "recorded",
      sourceTier: row[14] ?? null,
    });
    for (const [style, count] of row[9] ?? []) {
      additions[style] = (additions[style] ?? 0) + (Number(count) || 0);
    }
  }
  keeper[9] = sortStyles(additions);
  for (const row of merged) {
    row[17] = 0;
    row[7] = keeperKey;
  }
  ledger.push({
    name: keeper[0],
    keptKey: keeperKey,
    keptName: keeper[0],
    keptVerification:
      keeper[10] === 2 ? "verified" : keeper[10] === 3 ? "source" : "recorded",
    keptSourceTier: keeper[14] ?? null,
    merged: entries,
  });
}

if (ledger.length) {
  /* Rebuild the child index for a keeper and move any direct child of a
     merged row to the keeper, so no published row points at a section. */
  const mergedKeys = new Set(
    ledger.flatMap((entry) => entry.merged.map((row) => row.key)),
  );
  const keeperOf = new Map(
    ledger.flatMap((entry) =>
      entry.merged.map((row) => [row.key, entry.keptKey]),
    ),
  );
  const byKey = new Map(rows.map((row) => [String(row[1]), row]));
  for (const row of rows) {
    if (row[10] === 0 || !row[7]) continue;
    const target = keeperOf.get(String(row[7]));
    if (target) row[7] = target;
  }
  const buckets = new Map();
  for (const row of rows) {
    if (row[10] === 0 || !row[7]) continue;
    if (!byKey.has(String(row[7]))) continue;
    const set = buckets.get(String(row[7])) ?? new Set();
    set.add(bucketOf(String(row[1])));
    buckets.set(String(row[7]), set);
  }
  for (const row of rows) {
    if (row[10] === 0) continue;
    row[8] = [...(buckets.get(String(row[1])) ?? [])].sort(
      (left, right) => left - right,
    );
  }
  writeShards(rows);
}

const pointsAfter = rows.filter((row) => row[10] !== 0 && row[17] === 1).length;
const mergedRows = ledger.reduce((sum, entry) => sum + entry.merged.length, 0);

/* A rerun has nothing to merge. Keep the committed ledger: it is the audit
   trail for the rows that became sections, not a description of this run. */
if (!mergedRows && existsSync(REPORT_FILE)) {
  const previous = JSON.parse(readFileSync(REPORT_FILE, "utf8"));
  if ((previous.counts?.merged ?? 0) > 0) {
    /* Keep the audit trail, but keep its drawn total true to the globe. */
    const drawnAfter = rows.filter(placeable).length;
    if (previous.counts.drawnAfter !== drawnAfter) {
      previous.counts.drawnAfter = drawnAfter;
      writeJsonFile(REPORT_FILE, previous);
    }
    console.log(
      `No new duplicate to merge: ${pointsAfter.toLocaleString("en-US")} map ` +
        "points already have one row per crag.",
    );
    process.exit(0);
  }
}
const payload = {
  generatedAt: new Date().toISOString().slice(0, 10),
  rule:
    "A published map point whose normalized name matches another map point within 200 m is the same crag. The most trustworthy row keeps the point (verified, then source, then OSM-only; the fuller row breaks a tie); the others become sections under it, keep their own styles for their page, and add those styles to the kept row.",
  counts: {
    groups: ledger.length,
    rowsInGroups: mergedRows + ledger.length,
    merged: mergedRows,
    pointsBefore,
    pointsAfter,
    drawnBefore,
    drawnAfter: rows.filter(placeable).length,
    radiusM: RADIUS_M,
  },
  groups: ledger,
};
writeJsonFile(REPORT_FILE, payload);

const verb = mergedRows ? "Merged" : "No new duplicate to merge:";
console.log(
  mergedRows
    ? `${verb} ${mergedRows.toLocaleString("en-US")} rows in ` +
        `${ledger.length.toLocaleString("en-US")} near-duplicate groups; ` +
        `${pointsBefore.toLocaleString("en-US")} → ` +
        `${pointsAfter.toLocaleString("en-US")} map points.`
    : `${verb} ${pointsAfter.toLocaleString("en-US")} map points already ` +
        `have one row per crag.`,
);
