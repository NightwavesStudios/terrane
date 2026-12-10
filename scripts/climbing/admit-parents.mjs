#!/usr/bin/env node
/**
 * Admit the parent rows of climbing groups that already ship.
 *
 * A parent can be published yet hidden, because it has no access verdict of its
 * own. Its sections still ship, so the map shows a heap of sections with no
 * crag above them. This step admits such a parent at tier 3 ("source only") and
 * keeps its own name, point, styles and citation. It never copies a child's
 * counts and never claims a check it did not pass.
 *
 * The Mountain Project directory supplies an id and area type where it can. An
 * ambiguous sitemap name attaches no id; two areas can share a name.
 *
 * Usage: node scripts/climbing/admit-parents.mjs
 */
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { cragOf, regionKeys } from "../lib/climbing-hierarchy.mjs";
import { admitParentRows } from "../lib/climbing-parent-admission.mjs";
import { loadRows, writeJsonFile, writeShards } from "../lib/climbing-spot-shards.mjs";

const MANIFEST_FILE = "public/data/verification.json";
const DIRECTORY_FILE = "data/climbing/mp-directory.json";
const SITEMAP_FILE = "data/climbing/mp-areas.json";
const REPORT_FILE = "reports/climbing/parent-admission.json";

const manifest = JSON.parse(readFileSync(path.join(process.cwd(), MANIFEST_FILE), "utf8"));
const shownKeys = new Set((manifest.verified?.climbing ?? []).map(String));
const directory = JSON.parse(
  readFileSync(path.join(process.cwd(), DIRECTORY_FILE), "utf8"),
).areas;
const sitemap = JSON.parse(
  readFileSync(path.join(process.cwd(), SITEMAP_FILE), "utf8"),
).areas;

const rows = loadRows();
for (const row of rows) while (row.length < 18) row.push(null);
const byKey = new Map(rows.map((row) => [String(row[1]), row]));
const regions = regionKeys(rows.filter((row) => row[10] !== 0));
const cragByKey = new Map();
for (const row of rows) {
  if (row[10] === 0 || row[17] !== 0) continue;
  const crag = cragOf(row, byKey, regions);
  if (crag && String(crag[1]) !== String(row[1])) {
    cragByKey.set(String(row[1]), String(crag[1]));
  }
}
const { admitted, ambiguous, counts } = admitParentRows({
  rows,
  shownKeys,
  directory,
  sitemap,
  cragByKey,
});

writeShards(rows);

/* The ledger is cumulative: a second pass finds nothing new, so it must keep
   the first pass's rows and write a byte-identical file. */
const prior = existsSync(path.join(process.cwd(), REPORT_FILE))
  ? JSON.parse(readFileSync(path.join(process.cwd(), REPORT_FILE), "utf8"))
  : { rows: [] };
const ledger = new Map((prior.rows ?? []).map((entry) => [entry.key, entry]));
for (const entry of admitted) ledger.set(entry.key, entry);
const rowsOut = [...ledger.values()].sort((left, right) =>
  left.key.localeCompare(right.key),
);
const cumulative = {
  families: rowsOut.length,
  admitted: rowsOut.length,
  directoryId: 0,
  directoryName: 0,
  sitemapUnique: 0,
  sitemapAmbiguous: 0,
  ownSource: 0,
  shownChildren: 0,
};
for (const entry of rowsOut) {
  if (entry.evidence === "directory id") cumulative.directoryId += 1;
  else if (entry.evidence === "directory name") cumulative.directoryName += 1;
  else if (entry.evidence === "sitemap name") cumulative.sitemapUnique += 1;
  else if (entry.evidence.startsWith("own source (")) cumulative.sitemapAmbiguous += 1;
  else cumulative.ownSource += 1;
  cumulative.shownChildren += entry.shownChildren ?? 0;
}
const report = {
  generatedAt: new Date().toISOString().slice(0, 10),
  rule:
    "A published parent row that does not ship, and that holds at least two published direct children that do ship, is admitted at tier 3 (source only). It keeps its own name, point, styles and citation. A Mountain Project id and area type attach from the mirrored directory, or from a sitemap name that is unique. An ambiguous sitemap name attaches no id.",
  counts: cumulative,
  ambiguous:
    prior.ambiguous?.length && admitted.length === 0
      ? prior.ambiguous
      : ambiguous,
  rows: rowsOut,
};
const text = `${JSON.stringify(report, null, 2)}\n`;
let previous = "";
try {
  previous = readFileSync(path.join(process.cwd(), REPORT_FILE), "utf8");
} catch {
  previous = "";
}
if (previous !== text) writeJsonFile(REPORT_FILE, report);
console.log(
  `Admitted ${counts.admitted.toLocaleString("en-US")} parent rows of ` +
    `${counts.families.toLocaleString("en-US")} section families ` +
    `(${counts.directoryId} directory id, ${counts.directoryName} directory name, ` +
    `${counts.sitemapUnique} sitemap name, ${counts.sitemapAmbiguous} ambiguous name, ` +
    `${counts.ownSource} own source); ${counts.shownChildren.toLocaleString("en-US")} shown sections now have a parent.`,
);
