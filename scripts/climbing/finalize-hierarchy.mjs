#!/usr/bin/env node
/**
 * Final hierarchy pass: one map point per crag family.
 *
 * This runs after every pass that can add or re-parent rows, including the
 * parent-admission pass and the Mountain Project International apply. The
 * earlier fold can run before a parent area exists; this pass uses the final
 * edges and moves the point back to the crag.
 *
 * The rule is the shared `foldHierarchy` rule: the crag is the highest
 * ancestor whose own parent is a region, state or country. Every other
 * published row in the family is a section. It keeps its page and its own
 * styles, and loses its map point.
 *
 * Idempotent: a second run with no moved row leaves the report and the shards
 * unchanged.
 *
 * Usage: node scripts/climbing/finalize-hierarchy.mjs
 */
import { existsSync, readFileSync } from "node:fs";
import {
  cragOf,
  foldHierarchy,
  isLandManagerName,
  regionKeys,
} from "../lib/climbing-hierarchy.mjs";
import {
  loadRows,
  writeJsonFile,
  writeShards,
} from "../lib/climbing-spot-shards.mjs";
import { loadCoordinateAllowlist } from "../lib/climbing-coordinate-guard.mjs";

const REPORT_FILE = "reports/climbing/hierarchy-final.json";
const BASE_FILE = "data/climbing/hierarchy-base.json";

const rows = loadRows();
for (const row of rows) while (row.length < 18) row.push(null);
const byKey = new Map(rows.map((row) => [String(row[1]), row]));
const base = new Map(
  Object.entries(
    existsSync(BASE_FILE) ? JSON.parse(readFileSync(BASE_FILE, "utf8")) : {},
  ),
);

const beforePublished = rows.filter((row) => row[10] !== 0);
const beforeRegions = regionKeys(beforePublished);
const beforeChildKeys = new Set(
  beforePublished.map((row) => row[7]).filter(Boolean).map(String),
);
/* The families whose top row is a land manager and currently holds the
   family point. A land manager nested inside a crag is already a section of
   that crag and is not a family top. */
const beforeLandManagers = beforePublished.filter(
  (row) =>
    row[17] === 1 &&
    beforeChildKeys.has(String(row[1])) &&
    isLandManagerName(row[0]),
);
const beforePoint = new Map();
const beforeCrag = new Map();
for (const row of beforePublished) {
  const key = String(row[1]);
  beforePoint.set(key, row[17] === 1);
  const crag = cragOf(row, byKey, beforeRegions);
  beforeCrag.set(key, crag ? String(crag[1]) : key);
}
const beforeCounts = {
  mapPoints: beforePublished.filter((row) => row[17] === 1).length,
  regions: beforeRegions.size,
  sections:
    beforePublished.length -
    beforePublished.filter((row) => row[17] === 1).length -
    beforeRegions.size,
  drawn: beforePublished.filter(
    (row) => row[17] === 1 && drawable(row),
  ).length,
};

const result = foldHierarchy(rows, base, { allowlist: loadCoordinateAllowlist() });
const afterPublished = rows.filter((row) => row[10] !== 0);
const afterPoint = new Map();
const afterCrag = new Map();
for (const row of afterPublished) {
  const key = String(row[1]);
  afterPoint.set(key, row[17] === 1);
  const crag = cragOf(row, byKey, result.regions);
  afterCrag.set(key, crag ? String(crag[1]) : key);
}

const moved = afterPublished.filter(
  (row) =>
    beforePoint.get(String(row[1])) === true &&
    afterPoint.get(String(row[1])) === false,
);
const gained = afterPublished.filter(
  (row) =>
    beforePoint.get(String(row[1])) === false &&
    afterPoint.get(String(row[1])) === true,
);
const changed = [...moved, ...gained];
if (!changed.length) {
  console.log(
    `Hierarchy final: no change. ${result.counts.mapPoints.toLocaleString("en-US")} map points, ` +
      `${result.counts.sections.toLocaleString("en-US")} sections.`,
  );
  process.exit(0);
}

const exactSiblings = moved.filter((row) => {
  const parent = row[7] ? byKey.get(String(row[7])) : null;
  return (
    parent &&
    parent[10] !== 0 &&
    row[4] === parent[4] &&
    row[5] === parent[5]
  );
});
/* Family totals count every published member, not only the rows that moved. */
const familyStats = new Map();
for (const row of afterPublished) {
  const key = String(row[1]);
  const familyKey = afterCrag.get(key) ?? key;
  const stats = familyStats.get(familyKey) ?? {
    key: familyKey,
    name: byKey.get(familyKey)?.[0] ?? familyKey,
    beforeMapPoints: 0,
    afterMapPoints: 0,
    changedRows: 0,
  };
  if (afterPoint.get(key)) stats.afterMapPoints += 1;
  familyStats.set(familyKey, stats);
}
const movedByFamily = new Map();
for (const row of moved) {
  const familyKey = afterCrag.get(String(row[1])) ?? String(row[1]);
  movedByFamily.set(familyKey, (movedByFamily.get(familyKey) ?? 0) + 1);
}
const gainedByFamily = new Map();
for (const row of gained) {
  const familyKey = afterCrag.get(String(row[1])) ?? String(row[1]);
  gainedByFamily.set(familyKey, (gainedByFamily.get(familyKey) ?? 0) + 1);
}
for (const [familyKey, stats] of familyStats) {
  stats.beforeMapPoints =
    stats.afterMapPoints -
    (gainedByFamily.get(familyKey) ?? 0) +
    (movedByFamily.get(familyKey) ?? 0);
}
const families = new Map();
for (const row of changed) {
  const key = String(row[1]);
  const familyKey = afterCrag.get(key) ?? key;
  const stats = familyStats.get(familyKey);
  if (!stats) continue;
  stats.changedRows += 1;
  families.set(familyKey, stats);
}

const landManagerFamilies = beforeLandManagers.map((row) => {
  const key = String(row[1]);
  const afterCrags = afterPublished.filter((child) => {
    if (child[17] !== 1) return false;
    let cursor = child[7];
    const seen = new Set();
    while (cursor && !seen.has(String(cursor))) {
      if (String(cursor) === key) return true;
      seen.add(String(cursor));
      cursor = byKey.get(String(cursor))?.[7] ?? null;
    }
    return false;
  });
  return {
    key,
    name: row[0],
    beforeMapPoints: 1,
    afterMapPoints: afterCrags.length,
    beforeChildren: beforePublished.filter(
      (child) => String(child[7]) === key,
    ).length,
    afterCragNames: afterCrags
      .map((child) => child[0])
      .sort((left, right) => left.localeCompare(right, "en")),
  };
});

const report = {
  generatedAt: new Date().toISOString().slice(0, 10),
  rule:
    "The crag is the highest published ancestor whose own parent is a region, state or country. Every other published row in the family is a section: it keeps its page and its own styles and loses its map point. Exact-coordinate children fold into their parent. A crag with only a whole-degree or zero-decimal coordinate keeps its page and gets no point unless its source states that exact point. This pass runs after every pass that can add or re-parent rows.",
  counts: {
    publishedRows: afterPublished.length,
    mapPointsBefore: beforeCounts.mapPoints,
    mapPointsAfter: result.counts.mapPoints,
    drawnBefore: beforeCounts.drawn,
    drawnAfter: afterPublished.filter(
      (row) => row[17] === 1 && drawable(row),
    ).length,
    sectionsBefore: beforeCounts.sections,
    sectionsAfter: result.counts.sections,
    regions: result.counts.regions,
    familiesChanged: families.size,
    movedToSection: moved.length,
    gainedPoint: gained.length,
    suppressedRegionalDefaults: result.counts.suppressedRegionalDefaults,
    exactCoordinateSiblings: exactSiblings.length,
    distinctCoordinateSections: moved.length - exactSiblings.length,
  },
  suppressedRegionalDefaults: result.suppressed,
  landManagerFamilies,
  families: [...families.values()].sort(
    (left, right) =>
      right.changedRows - left.changedRows ||
      left.name.localeCompare(right.name, "en"),
  ),
  moved: moved
    .map((row) => ({
      name: row[0],
      key: String(row[1]),
      cragKey: afterCrag.get(String(row[1])) ?? String(row[1]),
      cragName: byKey.get(afterCrag.get(String(row[1])) ?? "")?.[0] ?? null,
      exactCoordinateSibling: exactSiblings.includes(row),
    }))
    .sort((left, right) => left.name.localeCompare(right.name, "en")),
  gained: gained
    .map((row) => ({
      name: row[0],
      key: String(row[1]),
      sections: afterPublished.filter(
        (child) =>
          String(child[7]) === String(row[1]) &&
          child[17] === 0,
      ).length,
    }))
    .sort((left, right) => left.name.localeCompare(right.name, "en")),
};
writeJsonFile(
  BASE_FILE,
  Object.fromEntries(
    [...base.entries()].sort((left, right) => left[0].localeCompare(right[0])),
  ),
);
writeShards(rows);
writeJsonFile(REPORT_FILE, report);
console.log(
  `Hierarchy final: ${report.counts.mapPointsBefore.toLocaleString("en-US")} -> ` +
    `${report.counts.mapPointsAfter.toLocaleString("en-US")} map points, ` +
    `${report.counts.sectionsBefore.toLocaleString("en-US")} -> ` +
    `${report.counts.sectionsAfter.toLocaleString("en-US")} sections, ` +
    `${families.size.toLocaleString("en-US")} families changed ` +
    `(${moved.length} rows became sections, ${gained.length} crags gained a point, ` +
    `${result.counts.suppressedRegionalDefaults} regional-default pins suppressed, ` +
    `${exactSiblings.length} exact-coordinate siblings).`,
);

function drawable(row) {
  const lat = row[4];
  const lon = row[5];
  if (
    lat === null ||
    lon === null ||
    !Number.isFinite(lat) ||
    !Number.isFinite(lon) ||
    (lat === 0 && lon === 0)
  ) {
    return false;
  }
  return !(Number.isInteger(lat) && Number.isInteger(lon));
}
