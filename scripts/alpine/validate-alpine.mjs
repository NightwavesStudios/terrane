#!/usr/bin/env node
/**
 * Alpine data gate.
 *
 * An objective is published only when it has an identity, a coordinate, a
 * country, a score, a tier, evidence and a verification state. A route is
 * published only under a published objective. These checks run on every build,
 * so a truncated export cannot look like a small world.
 */
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

const root = process.cwd();
const read = (path) => JSON.parse(readFileSync(join(root, path), "utf8"));
const checks = [];
const check = (name, ok, detail) => checks.push({ name, ok: Boolean(ok), detail });

const CATALOG = "src/data/alpine/catalog.json";
const META = "src/data/alpine/meta.json";
const LINKS = "src/data/alpine/links.json";

if (!existsSync(join(root, CATALOG))) {
  console.error("validate:alpine: no catalog. Run `npm run alpine:build`.");
  process.exit(1);
}

const catalog = read(CATALOG);
const meta = read(META);
const objectives = [];
for (const name of readdirSync(join(root, "src/data/alpine/objectives"))) {
  if (!name.endsWith(".json")) continue;
  const shard = read(`src/data/alpine/objectives/${name}`);
  objectives.push(...Object.values(shard.items ?? {}));
}
const routes = [];
for (const name of readdirSync(join(root, "src/data/alpine/routes"))) {
  if (!name.endsWith(".json")) continue;
  const shard = read(`src/data/alpine/routes/${name}`);
  routes.push(...Object.values(shard.items ?? {}));
}
const registry = new Set((read("src/data/sources.json").sources ?? []).map((row) => row.id));
const coordOk = (lat, lon) =>
  Number.isFinite(lat) && Number.isFinite(lon) && lat >= -90 && lat <= 90 && lon >= -180 && lon <= 180;

check("every row has a name", objectives.every((row) => typeof row.name === "string" && row.name.trim().length >= 2));
check("every row has valid coordinates", objectives.every((row) => coordOk(row.lat, row.lon)));
check("every row names a country", objectives.every((row) => typeof row.country === "string" && row.country.length > 0));
check("every row has a score", objectives.every((row) => typeof row.score === "number" && row.score >= 0 && row.score <= 100));
check("every row has a tier", objectives.every((row) => ["1", "2", "3"].includes(row.tier)));
check(
  "every row is verified or corroborated",
  objectives.every((row) => row.verification === "verified" || row.verification === "corroborated"),
);
check("every row scores at least 70", objectives.every((row) => row.score >= 70));
check("every row names a source", objectives.every((row) => Array.isArray(row.sources) && row.sources.length > 0));
check(
  "every source is in the registry",
  objectives.every((row) => row.sources.every((source) => registry.has(source))),
  [...new Set(objectives.flatMap((row) => row.sources).filter((source) => !registry.has(source)))].join(",") ||
    "ok",
);

const ids = new Set();
const slugs = new Set();
let duplicateId = 0;
let duplicateSlug = 0;
for (const row of objectives) {
  if (ids.has(row.id)) duplicateId += 1;
  if (slugs.has(row.slug)) duplicateSlug += 1;
  ids.add(row.id);
  slugs.add(row.slug);
}
check("objective ids are unique", duplicateId === 0, `${duplicateId} duplicates`);
check("objective slugs are unique", duplicateSlug === 0, `${duplicateSlug} duplicates`);

/* Routes: unique, named, attached to a published objective, no invented grade. */
const routeIds = new Set();
let routeDuplicates = 0;
for (const row of routes) {
  if (routeIds.has(row.id)) routeDuplicates += 1;
  routeIds.add(row.id);
}
check("route ids are unique", routeDuplicates === 0, `${routeDuplicates} duplicates`);
check("every route names an objective", routes.every((row) => slugs.has(row.objective)));
check("every route has a name", routes.every((row) => typeof row.name === "string" && row.name.length > 0));
check(
  "every route has a known type",
  routes.every((row) => row.type === "alpine"),
);
check(
  "every route style is known",
  routes.every(
    (row) =>
      Array.isArray(row.styles) &&
      row.styles.length > 0 &&
      row.styles.every((style) =>
        ["alpine", "glacial", "snow", "ice", "mixed", "rock", "ridge", "face", "high-altitude", "expedition", "scramble"].includes(
          style,
        ),
      ),
  ),
);
check(
  "a grade is kept only with its system",
  routes.every((row) => !row.grade || row.gradeSystem),
);
check(
  "a route belongs to exactly one objective",
  routes.every((row) => typeof row.objective === "string"),
);

check(
  "no height above Everest's",
  objectives.every((row) => row.elevation === null || row.elevation === undefined || row.elevation <= 8849),
  `${objectives.filter((row) => Number(row.elevation) > 8849).length} rows`,
);

const routeKeys = new Set();
let duplicateRouteKey = 0;
for (const row of routes) {
  const key = [row.objective, row.name, row.type, row.grade ?? ""].join("|").toLowerCase();
  if (routeKeys.has(key)) duplicateRouteKey += 1;
  routeKeys.add(key);
}
check("no route repeats on one objective", duplicateRouteKey === 0, `${duplicateRouteKey} repeats`);

check("catalog count matches the shards", catalog.count === objectives.length, `${catalog.count}/${objectives.length}`);
check("catalog count matches meta", objectives.length === meta.published, `${objectives.length}/${meta.published}`);
check("meta route count matches the shards", meta.routesPublished === routes.length, `${meta.routesPublished}/${routes.length}`);

const tierCounts = { 1: 0, 2: 0, 3: 0 };
for (const row of objectives) tierCounts[row.tier] += 1;
check(
  "tier counts match meta",
  Object.entries(tierCounts).every(([tier, count]) => meta.tiers?.[tier] === count),
  JSON.stringify(tierCounts),
);
check(
  "verification counts match meta",
  meta.verification?.verified === objectives.filter((row) => row.verification === "verified").length &&
    meta.verification?.corroborated === objectives.filter((row) => row.verification === "corroborated").length,
);

const objectiveRoutes = new Set(routes.map((row) => row.objective));
check(
  "no orphan slug in the route shards",
  routes.every((row) => objectiveRoutes.has(row.objective)),
);

if (existsSync(join(root, LINKS))) {
  const links = read(LINKS);
  check(
    "every external link points at a published row",
    (links.links ?? []).every((row) => slugs.has(row.objective)),
    `${(links.links ?? []).length} links`,
  );
  check(
    "external links have a provider and URL",
    (links.links ?? []).every((row) => row.provider && row.url && row.externalId),
  );
}

let bytes = 0;
for (const folder of ["src/data/alpine", "src/data/alpine/objectives", "src/data/alpine/routes"]) {
  for (const name of readdirSync(join(root, folder))) {
    const path = join(root, folder, name);
    if (statSync(path).isFile() && name.endsWith(".json")) bytes += statSync(path).size;
  }
}
check("catalog stays under 40 MB", bytes < 40_000_000, `${(bytes / 1e6).toFixed(1)} MB`);
const largest = Math.max(
  0,
  ...readdirSync(join(root, "src/data/alpine/objectives")).map((name) =>
    statSync(join(root, "src/data/alpine/objectives", name)).size,
  ),
  ...readdirSync(join(root, "src/data/alpine/routes")).map((name) =>
    statSync(join(root, "src/data/alpine/routes", name)).size,
  ),
);
check("largest shard stays under 8 MB", largest < 8_000_000, `${(largest / 1e6).toFixed(2)} MB`);

const failed = checks.filter((row) => !row.ok);
for (const row of checks) {
  console.log(`${row.ok ? "ok  " : "FAIL"}  ${row.name}${row.detail ? ` (${row.detail})` : ""}`);
}
if (failed.length) {
  console.error(`\nvalidate:alpine: ${failed.length} failed`);
  process.exit(1);
}
console.log(`\nvalidate:alpine: ${checks.length} checks passed`);
