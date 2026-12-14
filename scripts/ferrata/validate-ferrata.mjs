#!/usr/bin/env node
/**
 * Via ferrata data gate.
 *
 * A route is published only when it has a name, a coordinate, a country,
 * ferrata evidence and a source. These checks enforce that at every build, so a
 * truncated export cannot look like a small world.
 */
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { isRegionalDefaultPoint } from "../lib/climbing-coordinate-guard.mjs";

const root = process.cwd();
const read = (path) => JSON.parse(readFileSync(join(root, path), "utf8"));
const checks = [];
const check = (name, ok, detail) => checks.push({ name, ok: Boolean(ok), detail });

const CATALOG = "src/data/ferrata/catalog.json";
const META = "src/data/ferrata/meta.json";
const LINKS = "src/data/ferrata/links.json";
const SHARD_DIR = "src/data/ferrata/routes";

if (!existsSync(join(root, CATALOG))) {
  console.error("validate:ferrata: no catalog. Run `npm run ferrata:build`.");
  process.exit(1);
}

const catalogFile = read(CATALOG);
const meta = read(META);
const routes = [];
let shardFiles = 0;
for (const name of readdirSync(join(root, SHARD_DIR))) {
  if (!name.endsWith(".json")) continue;
  shardFiles += 1;
  const shard = read(`${SHARD_DIR}/${name}`);
  routes.push(...Object.values(shard.items ?? {}));
}
const registry = new Set((read("src/data/sources.json").sources ?? []).map((row) => row.id));
const coordOk = (lat, lon) =>
  Number.isFinite(lat) && Number.isFinite(lon) && lat >= -90 && lat <= 90 && lon >= -180 && lon <= 180;
const allowedBasis = new Set([
  "osm:highway=via_ferrata",
  "osm:route=via_ferrata",
  "osm:via_ferrata",
  "osm:sport=via_ferrata",
  "osm:via_ferrata_scale",
  "osm:climbing=route",
  "sat:elenco-vie-ferrate",
  "official:via-ferrata-page",
  "official:land-manager-page",
]);
const nameKey = (value) =>
  String(value ?? "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

check("shards are present", shardFiles > 0, `${shardFiles} files`);
check("catalog index count matches", catalogFile.count === routes.length, `${catalogFile.count}/${routes.length}`);
check("catalog count matches meta", routes.length === meta.published, `${routes.length}/${meta.published}`);

const ids = new Set();
const slugs = new Set();
let duplicateId = 0;
let duplicateSlug = 0;
for (const row of routes) {
  if (ids.has(row.id)) duplicateId += 1;
  if (slugs.has(row.slug)) duplicateSlug += 1;
  ids.add(row.id);
  slugs.add(row.slug);
}
check("route ids are unique", duplicateId === 0, `${duplicateId} duplicates`);
check("slugs are unique", duplicateSlug === 0, `${duplicateSlug} duplicates`);

check(
  "every row has a name",
  routes.every((row) => typeof row.name === "string" && row.name.trim().length >= 2),
  routes.filter((row) => !row.name || row.name.trim().length < 2).length + " bad",
);
check(
  "every row has valid coordinates",
  routes.every((row) => coordOk(row.lat, row.lon)),
  routes.filter((row) => !coordOk(row.lat, row.lon)).length + " bad",
);
check(
  "every row names a country",
  routes.every((row) => typeof row.country === "string" && row.country.length > 0),
  routes.filter((row) => !row.country).length + " bad",
);
check(
  "every row has ferrata evidence",
  routes.every((row) => Array.isArray(row.evidence) && row.evidence.length > 0),
  routes.filter((row) => !row.evidence?.length).length + " bad",
);
check(
  "every evidence basis is known",
  routes.every((row) => row.evidence.every((basis) => allowedBasis.has(basis))),
  [...new Set(routes.flatMap((row) => row.evidence).filter((basis) => !allowedBasis.has(basis)))].join(",") ||
    "ok",
);
check(
  "every row is verified or corroborated",
  routes.every((row) => row.verification === "verified" || row.verification === "corroborated"),
  routes.filter((row) => !["verified", "corroborated"].includes(row.verification)).length + " bad",
);
check(
  "every row names at least one source",
  routes.every((row) => Array.isArray(row.sources) && row.sources.length > 0),
  "no source",
);
check(
  "every source is in the registry",
  routes.every((row) => row.sources.every((source) => registry.has(source))),
  [...new Set(routes.flatMap((row) => row.sources).filter((source) => !registry.has(source)))].join(",") ||
    "ok",
);

/* An official operator or land-manager row is only evidence when the record
   carries the page it came from. */
const officialRows = routes.filter((row) =>
  (row.evidence ?? []).some((basis) => String(basis).startsWith("official:")),
);
check(
  "every official row states its page",
  officialRows.every((row) =>
    (row.links ?? []).some((link) => link.provider && /^https?:\/\//.test(link.url ?? "")),
  ),
  `${officialRows.filter((row) => !(row.links ?? []).some((link) => link.provider && /^https?:\/\//.test(link.url ?? ""))).length} without a page`,
);
/* An entrance point says so in words, and only an entrance point carries the
   note. The page states the start; the record never implies it is the line. */
const entranceRows = routes.filter((row) => row.pointBasis === "entrance");
check(
  "every entrance point says what it is",
  entranceRows.every((row) => typeof row.pointNote === "string" && row.pointNote.length > 10),
  entranceRows.filter((row) => !row.pointNote).map((row) => row.slug).join(", ") || "ok",
);
check(
  "only an entrance point carries the entrance note",
  routes.filter((row) => row.pointNote && row.pointBasis !== "entrance").length === 0,
  "note without an entrance basis",
);
check(
  "every point basis is known",
  routes.every((row) => !row.pointBasis || ["route", "entrance"].includes(row.pointBasis)),
  "unknown point basis",
);

check(
  "every official row names an operator source",
  officialRows.every((row) => (row.sources ?? []).length > 0),
  "official row without a source",
);

/* The same regional-default guard the climbing rows use. A whole-degree point
   is a region, not a route, so it never becomes a ferrata map point. */
const regionalDefaults = routes.filter((row) => isRegionalDefaultPoint(row.lat, row.lon));
check(
  "no map point is a regional default",
  regionalDefaults.length === 0,
  regionalDefaults.length === 0
    ? "ok"
    : regionalDefaults.map((row) => row.slug).join(", "),
);

check(
  "a grade keeps its system",
  routes.every((row) => !row.grade || (row.grade.raw && row.grade.system)),
  "grade without system",
);
check(
  "no numeric value is stored as text",
  routes.every(
    (row) =>
      ["lengthM", "equippedLengthM", "elevationGainM", "highPointM", "durationMin", "approachMin"].every(
        (key) => row[key] === undefined || Number.isFinite(row[key]),
      ),
  ),
  "non-numeric measure",
);

/* Two rows with the same name 200 m apart are one route. */
const grid = new Map();
let duplicates = 0;
for (const row of routes) {
  const key = nameKey(row.name);
  if (!key) continue;
  const cell = `${key}|${row.country}|${Math.round(row.lat * 1000)}|${Math.round(row.lon * 1000)}`;
  if (grid.has(cell)) duplicates += 1;
  grid.set(cell, row.slug);
}
check("no same-name route twice in one 100 m cell", duplicates === 0, `${duplicates} duplicates`);

const verification = {
  verified: routes.filter((row) => row.verification === "verified").length,
  corroborated: routes.filter((row) => row.verification === "corroborated").length,
};
check(
  "verification counts match meta",
  verification.verified === meta.verification?.verified &&
    verification.corroborated === meta.verification?.corroborated,
  JSON.stringify(verification),
);
check(
  "country coverage sums to the published count",
  (meta.countryCoverage ?? []).reduce((total, row) => total + row.published, 0) === routes.length,
  `${(meta.countryCoverage ?? []).reduce((total, row) => total + row.published, 0)}/${routes.length}`,
);
check(
  "every published country is in the coverage table",
  new Set((meta.countryCoverage ?? []).map((row) => row.country)).size ===
    new Set(routes.map((row) => row.country)).size,
  "country missing from coverage",
);

let geometryBad = 0;
for (const row of routes) {
  const geometry = row.geometry;
  if (!geometry) continue;
  if (geometry.type === "Point") {
    if (!coordOk(geometry.coordinates[1], geometry.coordinates[0])) geometryBad += 1;
  } else if (geometry.type === "LineString") {
    if ((geometry.coordinates ?? []).length < 2) geometryBad += 1;
  } else if (geometry.type === "MultiLineString") {
    if (!(geometry.coordinates ?? []).length) geometryBad += 1;
    for (const part of geometry.coordinates ?? []) {
      if (part.length < 2) geometryBad += 1;
      for (const [lon, lat] of part) if (!coordOk(lat, lon)) geometryBad += 1;
    }
  } else {
    geometryBad += 1;
  }
}
check("every geometry is a point or a line", geometryBad === 0, `${geometryBad} bad`);

let catalogBytes = 0;
for (const name of readdirSync(join(root, "src/data/ferrata"))) {
  if (name.endsWith(".json")) catalogBytes += statSync(join(root, "src/data/ferrata", name)).size;
}
for (const name of readdirSync(join(root, SHARD_DIR))) {
  catalogBytes += statSync(join(root, SHARD_DIR, name)).size;
}
check("catalog stays under 20 MB", catalogBytes < 20_000_000, `${(catalogBytes / 1e6).toFixed(1)} MB`);
check(
  "largest shard stays under 4 MB",
  Math.max(...readdirSync(join(root, SHARD_DIR)).map((name) => statSync(join(root, SHARD_DIR, name)).size)) <
    4_000_000,
  "shards are small",
);

if (existsSync(join(root, LINKS))) {
  const links = read(LINKS);
  check(
    "every external link points at a published row",
    (links.links ?? []).every((row) => ids.has(row.route)),
    `${(links.links ?? []).length} links`,
  );
  check(
    "external links have a provider and a URL",
    (links.links ?? []).every((row) => row.provider && /^https?:\/\//.test(row.url ?? "")),
    "incomplete link",
  );
}

const failed = checks.filter((row) => !row.ok);
for (const row of checks) {
  console.log(`${row.ok ? "ok  " : "FAIL"}  ${row.name} (${row.detail})`);
}
if (failed.length) {
  console.error(`\nvalidate:ferrata: ${failed.length} failed`);
  process.exit(1);
}
console.log(`\nvalidate:ferrata: ${checks.length} checks passed`);
