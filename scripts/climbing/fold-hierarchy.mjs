#!/usr/bin/env node
/**
 * One map point per crag, from the published hierarchy.
 *
 * A section keeps its page but loses its map point; its styles add to the crag.
 * A region, state or country row never becomes a climbing point. The rule is in
 * docs/climbing-data.md.
 *
 * Usage: node scripts/climbing/fold-hierarchy.mjs
 */
import { existsSync, readFileSync } from "node:fs";
import { foldHierarchy } from "../lib/climbing-hierarchy.mjs";
import { loadCoordinateAllowlist } from "../lib/climbing-coordinate-guard.mjs";
import { loadRows, writeJsonFile, writeShards } from "../lib/climbing-spot-shards.mjs";

const REPORT_FILE = "reports/climbing/hierarchy-fold.json";
const BASE_FILE = "data/climbing/hierarchy-base.json";

const rows = loadRows();
for (const row of rows) while (row.length < 18) row.push(null);
const base = new Map(
  Object.entries(
    existsSync(BASE_FILE) ? JSON.parse(readFileSync(BASE_FILE, "utf8")) : {},
  ),
);
const result = foldHierarchy(rows, base, { allowlist: loadCoordinateAllowlist() });
writeJsonFile(
  BASE_FILE,
  Object.fromEntries([...base.entries()].sort((left, right) => left[0].localeCompare(right[0]))),
);
writeShards(rows);
writeJsonFile(REPORT_FILE, {
  generatedAt: new Date().toISOString().slice(0, 10),
  rule:
    "A published row whose parent is a published climbing place is a section of that place, with no distance, name or climb-count test. It keeps its page and its own styles, loses its map point, and its styles add to the crag. The crag is the highest ancestor whose own parent is a region, state or country. A region, state or country row is never a climbing point. A crag with only a whole-degree or zero-decimal coordinate keeps its page and gets no point unless its source states that exact point.",
  counts: result.counts,
  sections: result.sections,
  suppressedRegionalDefaults: result.suppressed,
});
console.log(
  `Hierarchy fold: ${result.counts.mapPoints.toLocaleString("en-US")} map points, ` +
    `${result.counts.sections.toLocaleString("en-US")} sections under ` +
    `${result.counts.cragsWithSections.toLocaleString("en-US")} crags, ` +
    `${result.counts.regions.toLocaleString("en-US")} region rows without a point, ` +
    `${result.counts.suppressedRegionalDefaults} regional-default pins suppressed.`,
);
