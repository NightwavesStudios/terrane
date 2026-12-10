#!/usr/bin/env node
/**
 * Fold sectors, sub-areas, boulders and single-problem rows into their parent
 * crag, so the catalogue has one point per crag.
 *
 * The rule is documented in `docs/climbing-data.md` and is deliberately
 * narrow. A child merges only when all of these hold:
 *
 *   - the parent is a published climbing place (audit code not 0), and
 *   - the child is one of: a boulder row (kind `b`); a leaf row with exactly
 *     one recorded climb; or a leaf row whose normalized name contains the
 *     parent's name, or is contained by it.
 *   - the two points are within the rule's distance radius:
 *       boulder           2,000 m
 *       single problem      300 m
 *       sector / sub-area   300 m
 *
 * A merge walks up to the nearest ancestor that survives, so a boulder inside
 * a sector inside a crag lands on the crag. The child's discipline weights add
 * to the survivor's, which keeps "areas you can do X" honest: the routes are
 * still counted, on the point a person would actually go to.
 *
 * A parent that is a different climbing place is not folded: a crag inside a
 * mountain keeps its own point unless its name is the mountain's name (or is
 * contained by it) and it is a leaf within 300 m. No row is dropped silently:
 * every merged key, its target, its rule, its distance and its weights are in
 * `reports/climbing/merges.json`.
 *
 * Usage: node scripts/climbing/merge-subareas.mjs
 */
import { existsSync, readFileSync } from "node:fs";
import {
  distanceMeters,
  loadRows,
  normalizedName,
  recordedTotal,
  writeJsonFile,
  writeShards,
} from "../lib/climbing-spot-shards.mjs";

const MERGES_FILE = "reports/climbing/merges.json";
const VERIFICATION_FILE = "data/climbing-verification.json";
const MANIFEST_FILE = "public/data/verification.json";
const EVIDENCE_FILE = "data/poi-doability-evidence.json";
const POI_REPORT_FILE = "data/poi-verification-report.json";

const BOULDER_RADIUS_M = 2_000;
const SINGLE_PROBLEM_RADIUS_M = 300;
const SECTOR_RADIUS_M = 300;

/** Why this child is a sub-area of its parent, or null when it is its own place. */
export function mergeRule(child, parent, childCount, distance) {
  if (!parent || parent[1] === child[1]) return null;
  if (parent[10] === 0) return null;
  /* A boulder row is a problem or a boulder, never the crag itself. */
  if (child[6] === "b") {
    return distance <= BOULDER_RADIUS_M ? "boulder" : null;
  }
  /* Only a leaf can be a sector: a row with published children is a group. */
  if (childCount > 0) return null;
  if (recordedTotal(child) === 1 && distance <= SINGLE_PROBLEM_RADIUS_M) {
    return "single_problem";
  }
  const childName = normalizedName(child[0]);
  const parentName = normalizedName(parent[0]);
  if (!childName || !parentName) return null;
  const relate =
    childName === parentName ||
    childName.includes(parentName) ||
    parentName.includes(childName);
  if (relate && distance <= SECTOR_RADIUS_M) return "sector_or_sub_area";
  return null;
}

/**
 * The audit's duplicate identity: one normalized name at one five-decimal
 * point, whatever the parent or kind. A merge must not target a row that sits
 * in such a group: removing the last child can flip which copy the audit keeps
 * and strand the merged styles on a blocked row. Those children stay their own
 * points, and the report says why.
 */
function duplicateIdentity(row) {
  const name = normalizedName(row[0]);
  if (!name || !Number.isFinite(row[4]) || !Number.isFinite(row[5])) return null;
  if (row[4] === 0 && row[5] === 0) return null;
  return `${name}|${row[4].toFixed(5)},${row[5].toFixed(5)}`;
}

function sortStyles(totals) {
  return Object.entries(totals)
    .filter(([, count]) => count > 0)
    .sort((left, right) => right[1] - left[1] || left[0].localeCompare(right[0]));
}

/**
 * Prune a keyed set or evidence list down to the keys the catalogue keeps.
 * Returns the number of entries removed.
 */
function pruneManifest(removedKeys) {
  if (!existsSync(MANIFEST_FILE)) return;
  const manifest = JSON.parse(readFileSync(MANIFEST_FILE, "utf8"));
  const before = manifest.verified?.climbing?.length ?? 0;
  const kept = (manifest.verified?.climbing ?? []).filter(
    (key) => !removedKeys.has(String(key)),
  );
  manifest.verified = { ...manifest.verified, climbing: kept };
  const climbing = manifest.counts?.climbing ?? {};
  manifest.counts = {
    ...manifest.counts,
    climbing: {
      ...climbing,
      seen: Math.max(0, (climbing.seen ?? 0) - removedKeys.size),
      verified: kept.length,
      unverified: Math.max(
        0,
        (climbing.seen ?? 0) - removedKeys.size - kept.length,
      ),
    },
  };
  const totals = { seen: 0, verified: 0, unverified: 0 };
  for (const name of ["activity", "climbing", "cave", "peak"]) {
    const entry = manifest.counts?.[name];
    if (!entry) continue;
    totals.seen += entry.seen ?? 0;
    totals.verified += entry.verified ?? 0;
    totals.unverified += entry.unverified ?? 0;
  }
  manifest.counts = { ...manifest.counts, totals };
  writeJsonFile(MANIFEST_FILE, manifest);

  if (existsSync(EVIDENCE_FILE)) {
    const evidence = JSON.parse(readFileSync(EVIDENCE_FILE, "utf8"));
    if (Array.isArray(evidence.records?.climbing)) {
      evidence.records.climbing = evidence.records.climbing.filter(
        (row) => !removedKeys.has(String(row?.[0])),
      );
      writeJsonFile(EVIDENCE_FILE, evidence);
    }
  }
  console.log(`  pruned ${before - kept.length} doability keys for merged rows`);
}

function pruneVerification(removedKeys) {
  if (!existsSync(VERIFICATION_FILE)) return;
  const verification = JSON.parse(readFileSync(VERIFICATION_FILE, "utf8"));
  const before = Object.keys(verification.records ?? {}).length;
  verification.records = Object.fromEntries(
    Object.entries(verification.records ?? {}).filter(
      ([key]) => !removedKeys.has(key),
    ),
  );
  writeJsonFile(VERIFICATION_FILE, verification);
  console.log(
    `  pruned ${before - Object.keys(verification.records).length} verification records for merged rows`,
  );
}

function updatePoiReport(published) {
  if (!existsSync(POI_REPORT_FILE)) return;
  const report = JSON.parse(readFileSync(POI_REPORT_FILE, "utf8"));
  if (!report.categories?.climbing) return;
  const climbing = report.categories.climbing;
  const quarantined = climbing.quarantined ?? 0;
  report.categories.climbing = {
    ...climbing,
    published,
    seen: published + quarantined,
  };
  writeJsonFile(POI_REPORT_FILE, report);
}

const rows = loadRows();
for (const row of rows) while (row.length < 17) row.push(null);
const published = rows.filter((row) => row[10] !== 0);
/* A merge removes the child, so its target must be a row the site ships.
   Otherwise the child's styles vanish with a parent nobody can open. A parent
   admitted at tier 3 by `admit-parents.mjs` does ship, so it can be a target. */
const verifiedClimbing = new Set(
  JSON.parse(readFileSync(MANIFEST_FILE, "utf8")).verified?.climbing ?? [],
);
const ships = (row) =>
  row[10] !== 0 &&
  (row[14] === 2 || row[14] === 3 || verifiedClimbing.has(String(row[1])));
const byKey = new Map(published.map((row) => [row[1], row]));
const childCount = new Map();
for (const row of published) {
  if (!row[7] || !byKey.has(row[7])) continue;
  childCount.set(row[7], (childCount.get(row[7]) ?? 0) + 1);
}
const duplicateGroups = new Map();
for (const row of published) {
  const identity = duplicateIdentity(row);
  if (!identity) continue;
  duplicateGroups.set(identity, (duplicateGroups.get(identity) ?? 0) + 1);
}
const isDuplicate = (row) => {
  const identity = duplicateIdentity(row);
  return Boolean(identity && (duplicateGroups.get(identity) ?? 0) > 1);
};

/* Decide every merge against the hierarchy as it stands before this run. */
const mergedByKey = new Map();
let keptForDuplicateParent = 0;
let keptForHiddenParent = 0;
for (const child of published) {
  const parent = byKey.get(child[7]);
  if (!parent) continue;
  if (!ships(parent)) {
    keptForHiddenParent += 1;
    continue;
  }
  const distance = distanceMeters(child, parent);
  const rule = mergeRule(child, parent, childCount.get(child[1]) ?? 0, distance);
  if (!rule) continue;
  if (isDuplicate(parent)) {
    keptForDuplicateParent += 1;
    continue;
  }
  mergedByKey.set(child[1], {
    key: child[1],
    name: child[0],
    kind: child[6],
    parentKey: parent[1],
    parentName: parent[0],
    distanceM: Math.round(distance),
    rule,
    styles: child[9] ?? [],
  });
}

/* Walk through merged parents to the nearest surviving ancestor. */
function survivorOf(key) {
  const seen = new Set();
  let cursor = byKey.get(key)?.[7] ?? null;
  while (cursor && mergedByKey.has(cursor)) {
    if (seen.has(cursor)) return null;
    seen.add(cursor);
    cursor = byKey.get(cursor)?.[7] ?? null;
  }
  return cursor && byKey.has(cursor) ? cursor : null;
}

const additions = new Map();
const ledger = [];
let unresolved = 0;
for (const entry of mergedByKey.values()) {
  const target = survivorOf(entry.key);
  if (!target) {
    unresolved += 1;
    continue;
  }
  const totals = additions.get(target) ?? {};
  for (const [style, count] of entry.styles) {
    totals[style] = (totals[style] ?? 0) + (Number(count) || 0);
  }
  additions.set(target, totals);
  ledger.push({ ...entry, targetKey: target, targetName: byKey.get(target)[0] });
}

if (ledger.length) {
  for (const row of published) {
    const added = additions.get(row[1]);
    if (!added) continue;
    const totals = {};
    for (const [style, count] of row[9] ?? []) totals[style] = (totals[style] ?? 0) + count;
    for (const [style, count] of Object.entries(added)) totals[style] = (totals[style] ?? 0) + count;
    row[9] = sortStyles(totals);
  }
  const removedKeys = new Set(ledger.map((entry) => entry.key));
  const targetOf = new Map(ledger.map((entry) => [entry.key, entry.targetKey]));
  const kept = rows.filter((row) => !removedKeys.has(String(row[1])));
  const keptByKey = new Map(kept.map((row) => [String(row[1]), row]));
  /* A published child must never point at a removed parent. Any surviving row
     whose parent was merged is re-parented to the merge target. */
  for (const row of kept) {
    if (row[10] === 0) continue;
    let cursor = row[7];
    const seen = new Set();
    while (cursor && removedKeys.has(cursor)) {
      if (seen.has(cursor)) {
        cursor = null;
        break;
      }
      seen.add(cursor);
      cursor = targetOf.get(cursor) ?? byKey.get(cursor)?.[7] ?? null;
    }
    row[7] = cursor;
  }
  /* Rebuild the child-shard index from the surviving published children. */
  const buckets = new Map();
  for (const row of kept) {
    if (row[10] === 0 || !row[7]) continue;
    const parent = keptByKey.get(String(row[7]));
    if (!parent || parent[10] === 0) continue;
    const set = buckets.get(row[7]) ?? new Set();
    set.add(bucketFor(String(row[1])));
    buckets.set(row[7], set);
  }
  for (const row of kept) {
    if (row[10] === 0) continue;
    row[8] = [...(buckets.get(row[1]) ?? [])].sort((left, right) => left - right);
  }
  writeShards(kept);
  pruneVerification(removedKeys);
  pruneManifest(removedKeys);
  updatePoiReport(kept.filter((row) => row[10] !== 0).length);
  writeMerges(ledger, targetOf, published.length - ledger.length);
  console.log(
    `Merged ${ledger.length.toLocaleString("en-US")} rows this pass into ${additions.size.toLocaleString("en-US")} parents; ` +
      `${(published.length - ledger.length).toLocaleString("en-US")} published rows remain.`,
  );
  if (unresolved) console.log(`  ${unresolved} rows had no surviving ancestor and stayed put.`);
} else {
  /* No new merge, but a later pass may have folded a ledger target into a
     further ancestor. Normalise the committed ledger and rewrite it only when
     it changes, so a rerun is a byte-identical no-op. */
  writeMerges([], new Map(), published.length);
  console.log("No rows to merge; the catalogue already has one point per crag.");
}

/**
 * Write the cumulative merge ledger.
 *
 * A target can itself be merged in a later pass, so every entry resolves
 * through the ledger's own key-to-target map until it reaches a surviving
 * ancestor. `mergedThisPass` is the only field that reflects the current run;
 * the ledger rows and totals are cumulative and sorted.
 */
function writeMerges(ledger, targetOfThisPass, publishedAfter) {
  const prior = existsSync(MERGES_FILE)
    ? JSON.parse(readFileSync(MERGES_FILE, "utf8"))
    : { rows: [] };
  const known = new Map((prior.rows ?? []).map((entry) => [entry.key, entry]));
  for (const entry of ledger) known.set(entry.key, entry);
  const keyTarget = new Map(
    [...known.values()].map((entry) => [entry.key, entry.targetKey]),
  );
  for (const [key, target] of targetOfThisPass) keyTarget.set(key, target);
  const resolve = (key) => {
    let cursor = key;
    const seen = new Set();
    while (keyTarget.has(cursor)) {
      if (seen.has(cursor)) return cursor;
      seen.add(cursor);
      cursor = keyTarget.get(cursor);
    }
    return cursor;
  };
  const allRows = [...known.values()]
    .map((entry) => {
      const target = resolve(entry.targetKey);
      return {
        ...entry,
        targetKey: target,
        targetName: byKey.get(target)?.[0] ?? entry.targetName,
      };
    })
    .sort((left, right) => left.key.localeCompare(right.key));
  const byRule = {};
  for (const entry of allRows) byRule[entry.rule] = (byRule[entry.rule] ?? 0) + 1;
  const payload = {
    generatedAt: new Date().toISOString().slice(0, 10),
    rule:
      "A published sector, sub-area, boulder or single-problem row folds into its published parent climbing place. Boulder rows merge within 2 km; a leaf row with exactly one recorded climb within 300 m; a leaf whose name contains its parent's name, or is contained by it, within 300 m. The child's styles add to the nearest surviving ancestor. Rows whose parent is a different climbing place keep their own point. The rule is in docs/climbing-data.md.",
    counts: {
      merged: allRows.length,
      mergedThisPass: ledger.length,
      unresolved,
      keptForDuplicateParent,
      keptForHiddenParent,
      publishedAfter,
      byRule,
    },
    rows: allRows,
  };
  const text = `${JSON.stringify(payload, null, 2)}\n`;
  let previous = null;
  try {
    previous = readFileSync(MERGES_FILE, "utf8");
  } catch {
    previous = null;
  }
  if (previous !== text) writeJsonFile(MERGES_FILE, payload);
}

function bucketFor(key) {
  return /^\d+$/.test(key)
    ? Number(key) % 32
    : Number.parseInt(key.slice(2, 10), 16) % 32;
}

function resolvedByRule(byRule) {
  return Object.entries(byRule)
    .map(([rule, count]) => `${count} ${rule}`)
    .join(", ");
}
