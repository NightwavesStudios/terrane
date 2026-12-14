#!/usr/bin/env node
/**
 * Climbing data gate.
 *
 * A climbing row is published only when it has an identity, a coordinate, a
 * country, discipline evidence and a source. These checks enforce that at every
 * build, so a truncated export cannot look like a small world.
 */
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { isLandManagerName, regionKeys } from "../lib/climbing-hierarchy.mjs";
import {
  falsePins,
  loadCoordinateAllowlist,
} from "../lib/climbing-coordinate-guard.mjs";

const root = process.cwd();
const read = (path) => JSON.parse(readFileSync(join(root, path), "utf8"));
const checks = [];
const check = (name, ok, detail) => checks.push({ name, ok: Boolean(ok), detail });

const CATALOG = "src/data/climbing/catalog.json";
const META = "src/data/climbing/meta.json";
const LINKS = "src/data/climbing/links.json";

if (!existsSync(join(root, CATALOG))) {
  console.error("validate:climbing: no catalog. Run `npm run climbing:build`.");
  process.exit(1);
}

const catalogFile = read(CATALOG);
const meta = read(META);
const areas = [];
let shardFiles = 0;
for (const name of readdirSync(join(root, "src/data/climbing/areas"))) {
  if (!name.endsWith(".json")) continue;
  shardFiles += 1;
  const shard = read(`src/data/climbing/areas/${name}`);
  areas.push(...Object.values(shard.items ?? {}));
}
/* The catalogue ships its own source registry in meta.json, so the gate runs
   on a clean checkout without a file from a working copy. */
const registry = new Set((meta.sources ?? []).map((row) => row.id));
const byId = new Map(areas.map((row) => [row.id, row]));
const segments = new Set(["bouldering", "single_pitch", "multi_pitch", "ice"]);
const disciplines = new Set([
  "bouldering",
  "sport",
  "trad",
  "top_rope",
  "multi_pitch",
  "ice",
  "mixed",
  "dry",
]);
const coordOk = (lat, lon) =>
  Number.isFinite(lat) && Number.isFinite(lon) && lat >= -90 && lat <= 90 && lon >= -180 && lon <= 180;

check("shards are present", shardFiles > 0, `${shardFiles} files`);
check("catalog index count matches", catalogFile.count === areas.length, `${catalogFile.count}/${areas.length}`);
check("catalog count matches meta", areas.length === meta.published, `${areas.length}/${meta.published}`);

const ids = new Set();
const slugs = new Set();
let duplicateId = 0;
let duplicateSlug = 0;
for (const row of areas) {
  if (ids.has(row.id)) duplicateId += 1;
  if (slugs.has(row.slug)) duplicateSlug += 1;
  ids.add(row.id);
  slugs.add(row.slug);
}
check("entity ids are unique", duplicateId === 0, `${duplicateId} duplicates`);
check("slugs are unique", duplicateSlug === 0, `${duplicateSlug} duplicates`);

check(
  "every row has a name",
  areas.every((row) => typeof row.name === "string" && row.name.trim().length >= 2),
  areas.filter((row) => !row.name || row.name.trim().length < 2).length + " bad",
);
check(
  "every row has valid coordinates",
  areas.every((row) => coordOk(row.lat, row.lon)),
  areas.filter((row) => !coordOk(row.lat, row.lon)).length + " bad",
);
check(
  "every row names a country",
  areas.every((row) => typeof row.country === "string" && row.country.length > 0),
  areas.filter((row) => !row.country).length + " bad",
);
check(
  "every row has climbing evidence",
  areas.every((row) => Array.isArray(row.disciplines) && row.disciplines.length > 0),
  areas.filter((row) => !row.disciplines?.length).length + " bad",
);
check(
  "every discipline is known",
  areas.every((row) => row.disciplines.every((name) => disciplines.has(name))),
  "unknown discipline",
);
check(
  "every segment is one of the four",
  areas.every((row) => row.segments.every((name) => segments.has(name))),
  "unknown segment",
);
check(
  "every row is verified or corroborated",
  areas.every((row) => row.verification === "verified" || row.verification === "corroborated"),
  areas.filter((row) => !["verified", "corroborated"].includes(row.verification)).length + " bad",
);
check(
  "every row names at least one source",
  areas.every((row) => Array.isArray(row.sources) && row.sources.length > 0),
  "no source",
);
check(
  "every source is in the registry",
  areas.every((row) => row.sources.every((source) => registry.has(source))),
  [...new Set(areas.flatMap((row) => row.sources).filter((source) => !registry.has(source)))].join(",") ||
    "ok",
);

/* Hierarchy: one parent, real parent, no cycle, depth from the exported tree. */
let missingParent = 0;
let depthMismatch = 0;
for (const row of areas) {
  if (row.parent === null) {
    if (row.hierarchy !== "root" && row.hierarchy !== "unresolved") missingParent += 1;
    continue;
  }
  const parent = byId.get(row.parent);
  if (!parent) {
    missingParent += 1;
    continue;
  }
  if (parent.id === row.id) missingParent += 1;
  if (parent.depth !== row.depth - 1) depthMismatch += 1;
}
check("every parent resolves", missingParent === 0, `${missingParent} broken`);
check("depth follows the parent", depthMismatch === 0, `${depthMismatch} mismatched`);

let cycles = 0;
for (const row of areas) {
  const seen = new Set();
  let cursor = row.parent;
  while (cursor) {
    if (seen.has(cursor)) {
      cycles += 1;
      break;
    }
    seen.add(cursor);
    cursor = byId.get(cursor)?.parent ?? null;
  }
}
check("the hierarchy is acyclic", cycles === 0, `${cycles} cycles`);

/* Segment counts must equal the rows, not a remembered number. */
const segmentCounts = Object.fromEntries(
  [...segments].map((name) => [name, areas.filter((row) => row.segments.includes(name)).length]),
);
check(
  "segment counts match meta",
  Object.entries(segmentCounts).every(([name, count]) => meta.segments?.[name]?.published === count),
  JSON.stringify(segmentCounts),
);
const verificationCounts = {
  verified: areas.filter((row) => row.verification === "verified").length,
  corroborated: areas.filter((row) => row.verification === "corroborated").length,
};
check(
  "verification counts match meta",
  verificationCounts.verified === meta.verification?.verified &&
    verificationCounts.corroborated === meta.verification?.corroborated,
  JSON.stringify(verificationCounts),
);

let catalogBytes = 0;
for (const name of readdirSync(join(root, "src/data/climbing"))) {
  if (name.endsWith(".json")) catalogBytes += statSync(join(root, "src/data/climbing", name)).size;
}
for (const name of readdirSync(join(root, "src/data/climbing/areas"))) {
  catalogBytes += statSync(join(root, "src/data/climbing/areas", name)).size;
}
check("catalog stays under 60 MB", catalogBytes < 60_000_000, `${(catalogBytes / 1e6).toFixed(1)} MB`);
check(
  "largest file stays under 8 MB",
  Math.max(
    ...readdirSync(join(root, "src/data/climbing/areas")).map((name) =>
      statSync(join(root, "src/data/climbing/areas", name)).size,
    ),
  ) < 8_000_000,
  "shards are small",
);

/* One point per crag family: a published map point must not sit under a
   published climbing place. A point may have a region, state or country
   parent; that parent is not a climbing place. This is the guard for the
   folded catalogue, which is separate from the older `src/data` catalogue. */
if (existsSync(join(root, "data/climbing-spots"))) {
  const spotRows = [];
  for (const name of readdirSync(join(root, "data/climbing-spots"))) {
    if (/^\d+\.json$/.test(name)) {
      spotRows.push(...read(`data/climbing-spots/${name}`));
    }
  }
  const spots = spotRows.filter((row) => row[10] !== 0);
  const spotByKey = new Map(spots.map((row) => [String(row[1]), row]));
  const spotRegions = regionKeys(spots);
  let nestedPoints = 0;
  const nestedSamples = [];
  for (const row of spots) {
    if (row[17] !== 1) continue;
    const parent = row[7] ? spotByKey.get(String(row[7])) : null;
    /* A point may have a region parent. If that region sits above a crag,
       the point is still a valid crag below the land manager; the direct
       parent is what matters. */
    if (parent && !spotRegions.has(String(parent[1]))) {
      nestedPoints += 1;
      if (nestedSamples.length < 5) nestedSamples.push(row[0]);
    }
  }
  check(
    "no published map point sits under a climbing place",
    nestedPoints === 0,
    nestedPoints === 0
      ? `${spots.filter((row) => row[17] === 1).length} points`
      : `${nestedPoints} nested (${nestedSamples.join(", ")})`,
  );

  /* A land-manager row with children is administrative: a national park is
     not a crag, and neither is a forest, wilderness, preserve or state park
     that contains climbing areas. The point belongs to a climbing place below
     it. A land-manager row with no published child is a standalone crag named
     after the land unit, so it may keep its point. */
  const spotChildKeys = new Set(
    spots.map((row) => row[7]).filter(Boolean).map(String),
  );
  let landManagerPoints = 0;
  const landManagerSamples = [];
  for (const row of spots) {
    if (row[17] !== 1) continue;
    const bad =
      spotChildKeys.has(String(row[1])) && isLandManagerName(row[0]);
    if (bad) {
      landManagerPoints += 1;
      if (landManagerSamples.length < 5) landManagerSamples.push(row[0]);
    }
  }
  check(
    "no land-manager row with children holds a map point",
    landManagerPoints === 0,
    landManagerPoints === 0
      ? "land managers have no point"
      : `${landManagerPoints} points (${landManagerSamples.join(", ")})`,
  );

  /* A whole-degree point or a point with a zero decimal is a regional
     default, not a crag pin. A source-exact point may pass when the row is
     listed with its source URL and both numbers in the allowlist. */
  const regionalDefaultPins = falsePins(spots, loadCoordinateAllowlist(root));
  check(
    "no published map point uses a regional-default coordinate",
    regionalDefaultPins.length === 0,
    regionalDefaultPins.length === 0
      ? `${spots.filter((row) => row[17] === 1).length} points, all source points`
      : `${regionalDefaultPins.length} points (${regionalDefaultPins
          .slice(0, 5)
          .map((row) => `${row[0]} ${row[4]},${row[5]}`)
          .join("; ")})`,
  );

  /* Every figure in a committed generated file must equal the shards it
     describes. The UI imports the generated counts module, and the catalogue
     report is published, so a stale or hand-edited number fails the gate here
     instead of drifting on the live site. */
  const listedPoints = spots.filter((row) => row[17] === 1).length;
  const drawnPoints = spots.filter(
    (row) =>
      row[17] === 1 &&
      Number.isFinite(row[4]) &&
      Number.isFinite(row[5]) &&
      !(row[4] === 0 && row[5] === 0) &&
      !(Number.isInteger(row[4]) && Number.isInteger(row[5])),
  ).length;
  const countsPath = join(root, "src/data/climbingCatalogueCounts.ts");
  const countsText = existsSync(countsPath) ? readFileSync(countsPath, "utf8") : "";
  const figure = (name) => {
    const match = new RegExp(`^\\s*${name}: (\\d+),`, "m").exec(countsText);
    return match ? Number(match[1]) : null;
  };
  const catalogueReport = existsSync(
    join(root, "reports/climbing/app-catalogue.json"),
  )
    ? read("reports/climbing/app-catalogue.json")
    : null;
  const agree =
    figure("publishedRows") === spots.length &&
    figure("listed") === listedPoints &&
    figure("mapPoints") === drawnPoints &&
    (!catalogueReport ||
      (catalogueReport.auditedPublished === spots.length &&
        catalogueReport.listed === listedPoints &&
        catalogueReport.mapPoints === drawnPoints));
  check(
    "generated catalogue counts match the published rows",
    agree,
    agree
      ? `${drawnPoints} drawn, ${listedPoints} listed, ${spots.length} published`
      : countsText
        ? `file says ${figure("mapPoints")} drawn, ${figure("listed")} listed, ${figure("publishedRows")} published; shards say ${drawnPoints}, ${listedPoints}, ${spots.length}`
        : "src/data/climbingCatalogueCounts.ts is missing; run node scripts/climbing/check-spot-counts.mjs --write",
  );
}

if (existsSync(join(root, LINKS))) {
  const links = read(LINKS);
  check(
    "every external link points at a published row",
    (links.links ?? []).every((row) => byId.has(row.entity)),
    `${(links.links ?? []).length} links`,
  );
  check(
    "external links have a provider and URL",
    (links.links ?? []).every((row) => row.provider && row.url && row.externalId),
    "incomplete link",
  );
}

const failed = checks.filter((row) => !row.ok);
for (const row of checks) {
  console.log(`${row.ok ? "ok  " : "FAIL"}  ${row.name} (${row.detail})`);
}
if (failed.length) {
  console.error(`\nvalidate:climbing: ${failed.length} failed`);
  process.exit(1);
}
console.log(`\nvalidate:climbing: ${checks.length} checks passed`);
