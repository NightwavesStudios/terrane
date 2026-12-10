#!/usr/bin/env node
/**
 * Attach a Mountain Project area id to our rows and record its area type.
 *
 * Mountain Project is used as a directory only: id, name, location and area
 * type. No route name, grade, description or photograph is read or stored, and
 * no page body is fetched. The directory comes from the Mountain Project ids
 * that OpenBeta already publishes (CC0 1.0) in `src/data/climbing/`; this is
 * the sanctioned mirror the rest of the repository uses. The live area id
 * itself is checked by `scripts/climbing/recover-hidden.mjs`, which sends a
 * HEAD request to the exact area URL and never reads the page.
 *
 * Matching is deliberately strict: same country, the same normalized name, and
 * at most 300 m apart. One directory id attaches to at most one row, and the
 * nearest candidate wins. Where a row gains a boulder-typed area, bouldering is
 * added to its styles, because the directory says the area is a boulder area
 * and our own source recorded no style for it. No other discipline is inferred
 * from area type.
 *
 * Usage: node scripts/climbing/attach-mountain-project.mjs
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import {
  distanceMeters,
  loadRows,
  normalizedName,
  writeJsonFile,
  writeShards,
} from "../lib/climbing-spot-shards.mjs";

const MATCH_RADIUS_M = 300;
const SITEMAP_FILE = "data/climbing/mp-areas.json";
const DIRECTORY_FILE = "data/climbing/mp-directory.json";
const MATCHES_FILE = "data/climbing-mp-matches.json";
const REPORT_JSON = "reports/climbing/mp-coverage.json";
const REPORT_MD = "reports/climbing/mp-coverage.md";
const EXPORT_DIR = "src/data/climbing";

/** Read the MP directory OpenBeta mirrors: id, name, point, kind, country. */
function buildDirectory() {
  const directory = path.join(process.cwd(), EXPORT_DIR, "areas");
  const byId = new Map();
  for (const file of readdirSync(directory).filter((name) => name.endsWith(".json"))) {
    const shard = JSON.parse(readFileSync(path.join(directory, file), "utf8"));
    for (const row of Object.values(shard.items ?? {})) {
      if (row.linkProvider !== "mountain_project") continue;
      const match = /\/area\/(\d+)$/.exec(row.link ?? "");
      if (!match) continue;
      const id = match[1];
      if (byId.has(id)) continue;
      byId.set(id, {
        id,
        name: row.name,
        lat: row.lat,
        lon: row.lon,
        kind: row.kind,
        country: row.country ?? "",
      });
    }
  }
  return [...byId.values()].sort((left, right) =>
    left.id.localeCompare(right.id, "en", { numeric: true }),
  );
}

const directory = buildDirectory();
mkdirSync(path.dirname(DIRECTORY_FILE), { recursive: true });
writeJsonFile(DIRECTORY_FILE, {
  generatedAt: new Date().toISOString().slice(0, 10),
  source:
    "Mountain Project area ids mirrored by OpenBeta (CC0 1.0). Directory fields only: id, name, point, area type, country.",
  count: directory.length,
  fields: ["id", "name", "lat", "lon", "kind", "country"],
  areas: directory.map((entry) => [
    entry.id,
    entry.name,
    entry.lat,
    entry.lon,
    entry.kind,
    entry.country,
  ]),
});
const entryById = new Map(directory.map((entry) => [entry.id, entry]));

const rows = loadRows();
/* Every row carries the two directory fields, even when empty, so the tuple
   length is stable and the app can read it by index. */
for (const row of rows) while (row.length < 17) row.push(null);
const published = rows.filter((row) => row[10] !== 0);
const matches = existsSync(MATCHES_FILE)
  ? JSON.parse(readFileSync(MATCHES_FILE, "utf8"))
  : { generatedAt: new Date().toISOString().slice(0, 10), matches: {} };
const matchMap = matches.matches ?? {};

/* Every numeric key is already a Mountain Project id; record its area type. */
for (const row of published) {
  if (/^\d+$/.test(row[1])) {
    const entry = entryById.get(row[1]);
    if (entry) row[16] = entry.kind;
  }
}

/* Strict name + location matching for rows that have no Mountain Project id. */
const claimed = new Set(
  published
    .filter((row) => /^\d+$/.test(row[1]))
    .map((row) => String(row[1])),
);
for (const value of Object.values(matchMap)) claimed.add(String(value.mpId));

/* Index the directory by country and normalized name once, so matching stays
   linear in the number of rows. */
const directoryByName = new Map();
for (const entry of directory) {
  const key = `${entry.country}|${normalizedName(entry.name)}`;
  const list = directoryByName.get(key) ?? [];
  list.push(entry);
  directoryByName.set(key, list);
}
const candidates = [];
for (const row of published) {
  if (/^\d+$/.test(row[1])) continue;
  if (row[15]) continue;
  const name = normalizedName(row[0]);
  if (!name || row[4] === null || row[5] === null) continue;
  let best = null;
  for (const entry of directoryByName.get(`${row[2]}|${name}`) ?? []) {
    const distance = distanceMeters(row, [null, null, null, null, entry.lat, entry.lon]);
    if (distance > MATCH_RADIUS_M) continue;
    if (!best || distance < best.distance) best = { entry, distance };
  }
  if (!best) continue;
  candidates.push({ row, entry: best.entry, distance: best.distance });
}
candidates.sort(
  (left, right) =>
    left.row[1].localeCompare(right.row[1]) ||
    left.distance - right.distance,
);
let added = 0;
for (const candidate of candidates) {
  const key = String(candidate.row[1]);
  if (claimed.has(String(candidate.entry.id))) continue;
  claimed.add(String(candidate.entry.id));
  candidate.row[15] = candidate.entry.id;
  candidate.row[16] = candidate.entry.kind;
  matchMap[key] = {
    mpId: candidate.entry.id,
    mpType: candidate.entry.kind,
    name: candidate.row[0],
    distanceM: Math.round(candidate.distance),
  };
  added += 1;
  /* The directory says this area is a boulder area and our own source states
     no bouldering style: add the style the area type supplies. */
  if (candidate.entry.kind === "b" && !(candidate.row[9] ?? []).some(([style]) => style === "bouldering")) {
    candidate.row[9] = [...(candidate.row[9] ?? []), ["bouldering", 1]].sort(
      (left, right) => right[1] - left[1] || left[0].localeCompare(right[0]),
    );
  }
}

if (added) {
  matches.matches = matchMap;
  writeJsonFile(MATCHES_FILE, matches);
}
writeShards(rows);

const sitemap = existsSync(SITEMAP_FILE)
  ? JSON.parse(readFileSync(SITEMAP_FILE, "utf8"))
  : { count: 0, areas: [] };
const sitemapIds = new Set((sitemap.areas ?? []).map(([id]) => String(id)));
const rowMpId = (row) => (row[15] ? String(row[15]) : /^\d+$/.test(row[1]) ? row[1] : null);
const rowsWithMpId = published.filter((row) => rowMpId(row));
const rowMpIds = new Set(rowsWithMpId.map(rowMpId));
const byCountry = new Map();
const countryEntry = (country) => {
  const entry = byCountry.get(country) ?? {
    country,
    directoryEntries: 0,
    rows: 0,
    rowsWithMpId: 0,
    rowsWithoutMpId: 0,
    matchedByDirectory: 0,
    directoryEntriesWithoutRow: 0,
  };
  byCountry.set(country, entry);
  return entry;
};
for (const entry of directory) countryEntry(entry.country).directoryEntries += 1;
for (const row of published) {
  const entry = countryEntry(row[2]);
  entry.rows += 1;
  if (rowMpId(row)) {
    entry.rowsWithMpId += 1;
    if (row[15]) entry.matchedByDirectory += 1;
  } else {
    entry.rowsWithoutMpId += 1;
  }
}
for (const entry of directory) {
  if (!rowMpIds.has(entry.id)) countryEntry(entry.country).directoryEntriesWithoutRow += 1;
}
const countries = [...byCountry.values()].sort(
  (left, right) =>
    right.rowsWithMpId - left.rowsWithMpId || left.country.localeCompare(right.country),
);
/* A country is thin when it has a real catalogue but few Mountain Project
   ids: less than a quarter of its rows are on the directory. These are the
   countries the next Mountain Project or guidebook harvest should target. */
const thin = countries
  .filter((entry) => entry.rows >= 40 && entry.rowsWithMpId / entry.rows < 0.25)
  .sort((left, right) => right.rowsWithoutMpId - left.rowsWithoutMpId)
  .slice(0, 40)
  .map((entry) => ({
    country: entry.country,
    rows: entry.rows,
    rowsWithMpId: entry.rowsWithMpId,
    rowsWithoutMpId: entry.rowsWithoutMpId,
    mpIdShare: Number((entry.rowsWithMpId / entry.rows).toFixed(3)),
  }));

const sitemapMatched = [...rowMpIds].filter((id) => sitemapIds.has(String(id))).length;
const report = {
  generatedAt: new Date().toISOString().slice(0, 10),
  source:
    "Mountain Project published area sitemap (area ids and slugs) plus the OpenBeta (CC0 1.0) mirror that carries a name, point and area type for 34,992 ids. Directory fields only; no route name, grade, description or photograph is read or stored.",
  rule:
    "A row and a mirrored directory area match when they are in the same country, their normalized names are identical, and their points are at most 300 m apart. One directory id attaches to at most one row; the nearest candidate wins.",
  directoryEntries: sitemap.count,
  mirroredEntries: directory.length,
  rows: published.length,
  rowsWithMpId: rowsWithMpId.length,
  rowsWithoutMpId: published.length - rowsWithMpId.length,
  matchedByDirectory: Object.keys(matchMap).length,
  directoryEntriesWithoutRow: sitemapIds.size - sitemapMatched,
  rowsOnListedDirectoryArea: sitemapMatched,
  directoryAreasWithoutCountry: [...sitemapIds].filter((id) => !entryById.has(String(id))).length,
  thinCoverage: thin,
  countries,
};
writeJsonFile(REPORT_JSON, report);

const table = [
  "| Country | Rows | Mirrored MP directory areas | Rows with an MP id | Matched by name + location | Rows without an MP id | Directory areas with no row |",
  "| --- | ---: | ---: | ---: | ---: | ---: | ---: |",
  ...countries.map(
    (entry) =>
      `| ${entry.country || "Unknown"} | ${entry.rows} | ${entry.directoryEntries} | ${entry.rowsWithMpId} | ${entry.matchedByDirectory} | ${entry.rowsWithoutMpId} | ${entry.directoryEntriesWithoutRow} |`,
  ),
];
const lines = [
  "# Mountain Project coverage",
  "",
  `Generated: ${report.generatedAt}`,
  "",
  report.source,
  "",
  `Rule: ${report.rule}`,
  "",
  `- Directory areas: **${sitemap.count.toLocaleString("en-US")}** (published area sitemap)`,
  `- Directory areas with a mirrored name, point and type: **${directory.length.toLocaleString("en-US")}**`,
  `- Published rows: **${published.length.toLocaleString("en-US")}**`,
  `- Rows with a Mountain Project id: **${rowsWithMpId.length.toLocaleString("en-US")}**`,
  `- Rows matched by name and location in the committed ledger: **${Object.keys(matchMap).length.toLocaleString("en-US")}** (${added.toLocaleString("en-US")} new this pass)`,
  `- Rows with no Mountain Project id: **${(published.length - rowsWithMpId.length).toLocaleString("en-US")}**`,
  `- Directory areas with no row: **${(sitemapIds.size - sitemapMatched).toLocaleString("en-US")}**`,
  `- Directory areas with no mirrored country: **${[...sitemapIds].filter((id) => !entryById.has(String(id))).length.toLocaleString("en-US")}**`,
  "",
  "## Per-country coverage",
  "",
  "The country column comes from the OpenBeta mirror. A directory area with no mirrored country is counted in the totals above, not in a country row.",
  "",
  ...table,
  "",
  "## Thin coverage",
  "",
  "Countries with at least 40 rows where fewer than a quarter of them carry a Mountain Project id. These are the countries the next harvest should target.",
  "",
  thin.length
    ? [
        "| Country | Rows | Rows with an MP id | Rows without one | MP id share |",
        "| --- | ---: | ---: | ---: | ---: |",
        ...thin.map(
          (entry) =>
            `| ${entry.country || "Unknown"} | ${entry.rows} | ${entry.rowsWithMpId} | ${entry.rowsWithoutMpId} | ${(entry.mpIdShare * 100).toFixed(1)}% |`,
        ),
      ].join("\n")
    : "No country is below the threshold.",
  "",
];
writeFileSync(REPORT_MD, `${lines.join("\n")}\n`, "utf8");

console.log(
  `Mountain Project directory: ${directory.length.toLocaleString("en-US")} areas; ` +
    `${rowsWithMpId.length.toLocaleString("en-US")} of ${published.length.toLocaleString("en-US")} rows carry an id; ` +
    `${added.toLocaleString("en-US")} matched by name and location this pass.`,
);
