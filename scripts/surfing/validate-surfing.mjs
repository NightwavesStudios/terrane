#!/usr/bin/env node
/**
 * Surfing data gate.
 *
 * The surfing catalogue is small enough to check by hand, so the gate makes
 * the promises mechanical:
 *
 *   - one record per break: unique id, slug, OpenStreetMap element and
 *     name-and-country pair, and no second record of the same name at the same
 *     place;
 *   - a break is a point: a usable, in-range coordinate that is not 0,0;
 *   - every fact names the source that states it, and a map-data source may
 *     not stand behind a break type, swell window, tide, season, difficulty,
 *     hazard or access note;
 *   - every source carries a name, an https URL, an https licence link, a
 *     licence and a retrieval date;
 *   - the counts in `meta.json` and `index.json` describe the records that
 *     exist, and the licence registry covers every source used.
 *
 * The rules live in `validateSurfing`, free of the filesystem, so the test
 * suite checks the same function the gate runs.
 *
 * Usage:
 *   npm run validate:surfing
 */
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import process from "node:process";

export const CATALOG_FILE = "data/surfing/breaks.json";
export const INDEX_FILE = "data/surfing/index.json";
export const META_FILE = "data/surfing/meta.json";

export const BREAK_TYPES = [
  "reef",
  "point",
  "beach",
  "river-mouth",
  "slab",
  "artificial-reef",
];
export const SOURCE_TIERS = ["map-data", "reference", "authority", "operator"];
export const FACT_FIELDS = [
  "breakType",
  "bestSwell",
  "bestWind",
  "bestTide",
  "bestSeason",
  "difficulty",
  "hazards",
  "accessNote",
];
export const REQUIRED_FIELDS = [
  "id",
  "slug",
  "name",
  "country",
  "region",
  "coordinates",
  "source",
  "sources",
  "fieldSources",
];
const CULLED_NAME_PARTS = [
  "lodging",
  "windsurf",
  "kitesurf",
  "kite surfing",
  "kite-surf",
  "diving",
  "freedive",
  "freediving",
  "swimming",
  "surf school",
  "surf camp",
  "surfcamp",
  "escola de surf",
  "surf shop",
];

/* A word, not a fragment: "sup" must not match "Supertubos". */
const WATER_SPORT_NAME = /\b(kite|kitesurf|kitesurfing|windsurf|windsurfing|sup|paddle|paddling|kayak|kayaking)\b/;

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const SOURCE_URL = /^https:\/\/[^\s]+$/;

function nameKey(value) {
  return String(value ?? "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

function filled(value) {
  if (typeof value === "string") return value.trim().length > 0;
  if (Array.isArray(value)) return value.length > 0;
  return value !== null && value !== undefined;
}

function coordOk(coordinates) {
  if (!coordinates || typeof coordinates !== "object") return false;
  const { lat, lon } = coordinates;
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return false;
  if (lat < -90 || lat > 90 || lon < -180 || lon > 180) return false;
  return !(lat === 0 && lon === 0);
}

function sourceProblems(source, label) {
  const problems = [];
  if (!source || typeof source !== "object") return [`${label}: missing`];
  if (!filled(source.id)) problems.push(`${label}: id`);
  if (!filled(source.name)) problems.push(`${label}: name`);
  if (!SOURCE_URL.test(source.url ?? "")) problems.push(`${label}: url`);
  if (!SOURCE_TIERS.includes(source.tier)) problems.push(`${label}: tier`);
  if (!filled(source.licence)) problems.push(`${label}: licence`);
  if (!SOURCE_URL.test(source.licenceUrl ?? "")) problems.push(`${label}: licenceUrl`);
  if (!ISO_DATE.test(source.retrieved ?? "")) problems.push(`${label}: retrieved`);
  return problems;
}

export function validateSurfing(catalog, index, meta) {
  const checks = [];
  const check = (name, ok, detail = "") =>
    checks.push({ name, ok: Boolean(ok), detail });

  const breaks = Array.isArray(catalog?.breaks) ? catalog.breaks : [];

  check("the catalogue has records", breaks.length > 0, `${breaks.length} records`);
  check(
    "the catalogue declares its generation date",
    ISO_DATE.test(catalog?.generated ?? ""),
    catalog?.generated ?? "missing",
  );
  check(
    "the catalogue names the regions it covers",
    filled(catalog?.region) && Array.isArray(catalog?.regions) && catalog.regions.length > 0,
    catalog?.region ?? "missing",
  );
  check(
    "every tested region is in the audit, and only a tested region is published",
    Array.isArray(meta?.testedRegions) &&
      meta.testedRegions.length > 0 &&
      meta.testedRegions.every(
        (row) =>
          filled(row.region) &&
          Number.isInteger(row.osmNodes) &&
          Number.isInteger(row.published) &&
          ["published", "no clean breaks"].includes(row.decision),
      ) &&
      new Set(breaks.map((entry) => entry.country)).size > 0,
    `${meta?.testedRegions?.length ?? 0} tested regions`,
  );
  const testedCountries = new Set(
    (meta?.testedRegions ?? [])
      .filter((row) => row.published > 0)
      .map((row) => row.country),
  );
  const untested = [
    ...new Set(
      breaks
        .map((entry) => entry.country)
        .filter((country) => !testedCountries.has(country)),
    ),
  ];
  check(
    "every published country comes from a tested region that published",
    untested.length === 0,
    untested.join(", ") || `${testedCountries.size} countries`,
  );
  const queue = meta?.queue ?? {};
  check(
    "the queue ledger adds up",
    Number.isInteger(queue.total) &&
      queue.total > 0 &&
      queue.total ===
        (queue.pending ?? -1) +
          (queue.done ?? 0) +
          (queue.skipped ?? 0) +
          (queue.error ?? 0),
    `${queue.done ?? 0} done, ${queue.pending ?? 0} pending, ${queue.skipped ?? 0} skipped, ${queue.total ?? 0} total`,
  );
  const thin = Array.isArray(meta?.thinRegions) ? meta.thinRegions : [];
  check(
    "every thin region says why it is thin",
    thin.every(
      (row) =>
        filled(row.region) &&
        Number.isInteger(row.published) &&
        row.published < 3 &&
        filled(row.reason),
    ) && (meta?.queue?.thin ?? -1) === thin.length,
    `${thin.length} thin regions`,
  );
  check(
    "the refused sources stay named and explained",
    ["Stormrider", "SurfMap API", "Sofar Ocean Spotter archive", "Storm Glass"].every(
      (name) =>
        (meta?.refusedSources ?? []).some(
          (row) => row.name === name && filled(row.licence) && filled(row.why),
        ),
    ),
    `${(meta?.refusedSources ?? []).length} refused sources`,
  );

  /* ── identity and required fields ─────────────────────────────────────── */
  const ids = new Set();
  const slugs = new Set();
  const osmIds = new Set();
  const duplicate = [];
  const missing = [];
  for (const entry of breaks) {
    if (ids.has(entry.id)) duplicate.push(`id ${entry.id}`);
    if (slugs.has(entry.slug)) duplicate.push(`slug ${entry.slug}`);
    const osmId = entry.source?.url ?? "";
    if (osmIds.has(osmId)) duplicate.push(`source ${osmId}`);
    ids.add(entry.id);
    slugs.add(entry.slug);
    osmIds.add(osmId);
    if (!filled(entry.slug)) missing.push(`${entry.name ?? "?"}: slug`);
    for (const field of REQUIRED_FIELDS) {
      if (!filled(entry[field])) missing.push(`${entry.id ?? "?"}: ${field}`);
    }
    if (entry.published !== true) missing.push(`${entry.id ?? "?"}: published`);
    if (!coordOk(entry.coordinates)) missing.push(`${entry.id ?? "?"}: coordinates`);
  }
  check("record ids are unique", duplicate.length === 0, duplicate.slice(0, 8).join(", ") || `${ids.size} ids`);
  check("slugs are unique", slugs.size === breaks.length, `${slugs.size}/${breaks.length}`);
  check(
    "every record carries its required fields and a point",
    missing.length === 0,
    missing.slice(0, 8).join(", ") || `${REQUIRED_FIELDS.length} fields`,
  );

  /* ── a break is a point ───────────────────────────────────────────────── */
  const badCoordinate = breaks.filter(
    (entry) =>
      !coordOk(entry.coordinates) ||
      !filled(entry.coordinates?.basis) ||
      entry.coordinates?.type === "area",
  );
  check(
    "every break is one point with a stated basis",
    badCoordinate.length === 0,
    badCoordinate.map((entry) => entry.id).join(", ") || "points only",
  );

  /* ── sources ──────────────────────────────────────────────────────────── */
  const sourceIssues = [];
  for (const entry of breaks) {
    for (const source of entry.sources ?? []) {
      sourceIssues.push(...sourceProblems(source, `${entry.id}/${source.id ?? "?"}`));
    }
    if (!Array.isArray(entry.sources) || !entry.sources.length) {
      sourceIssues.push(`${entry.id}: sources`);
    }
    if (entry.source?.id && !(entry.sources ?? []).some((source) => source.id === entry.source.id)) {
      sourceIssues.push(`${entry.id}: primary source is not in the source list`);
    }
  }
  check(
    "every source has a name, URL, licence, licence link and date",
    sourceIssues.length === 0,
    sourceIssues.slice(0, 8).join(", ") || "ok",
  );

  const licenceIssues = [];
  const registry = Array.isArray(meta?.sources) ? meta.sources : [];
  for (const entry of breaks) {
    for (const source of entry.sources ?? []) {
      const match = registry.find((row) => row.name === source.name);
      if (!match) {
        licenceIssues.push(`${entry.id}: ${source.name} is not in the licence list`);
        continue;
      }
      if (match.licence !== source.licence || match.licenceUrl !== source.licenceUrl) {
        licenceIssues.push(`${entry.id}: ${source.name} licence differs from the registry`);
      }
    }
  }
  check(
    "every source licence is registered with its obligation",
    licenceIssues.length === 0 && registry.every((row) => filled(row.attribution) && filled(row.obligation)),
    licenceIssues.slice(0, 8).join(", ") || `${registry.length} licences`,
  );

  /* ── facts name their source ──────────────────────────────────────────── */
  const factIssues = [];
  for (const entry of breaks) {
    for (const field of FACT_FIELDS) {
      const value = entry[field];
      const stated =
        field === "hazards" ? Array.isArray(value) && value.length > 0 : filled(value);
      if (!stated) continue;
      const sourceId = entry.fieldSources?.[field];
      const source = (entry.sources ?? []).find((row) => row.id === sourceId);
      if (!source) {
        factIssues.push(`${entry.id}: ${field} names no source`);
        continue;
      }
      if (source.tier === "map-data") {
        factIssues.push(`${entry.id}: ${field} is claimed from map data`);
      }
    }
    if (entry.breakType !== null && !BREAK_TYPES.includes(entry.breakType)) {
      factIssues.push(`${entry.id}: break type ${entry.breakType}`);
    }
    if (entry.breakType && !entry.fieldSources?.breakType) {
      factIssues.push(`${entry.id}: break type names no source`);
    }
    for (const field of ["name", "country", "region", "coordinates"]) {
      if (!entry.fieldSources?.[field]) factIssues.push(`${entry.id}: ${field} names no source`);
    }
    for (const [field, sourceId] of Object.entries(entry.fieldSources ?? {})) {
      if (!(entry.sources ?? []).some((source) => source.id === sourceId)) {
        factIssues.push(`${entry.id}: ${field} -> ${sourceId} is not a source`);
      }
    }
  }
  check(
    "every fact is stated by a named source",
    factIssues.length === 0,
    factIssues.slice(0, 8).join(", ") || "ok",
  );

  /* ── no other water sport ─────────────────────────────────────────────── */
  const culled = breaks.filter((entry) => {
    const text = `${entry.name} ${entry.slug}`.toLowerCase();
    return (
      CULLED_NAME_PARTS.some((part) => text.includes(part)) ||
      WATER_SPORT_NAME.test(text)
    );
  });
  check(
    "no break is a surf school, shop or another water sport",
    culled.length === 0,
    culled.map((entry) => entry.name).join(", ") || "ok",
  );

  /* ── one break, one record ────────────────────────────────────────────── */
  const pairs = new Map();
  const near = [];
  for (const entry of breaks) {
    const pair = `${nameKey(entry.name)}|${nameKey(entry.country)}`;
    if (pairs.has(pair)) near.push(`${entry.name} (${entry.country}) twice`);
    pairs.set(pair, entry.id);
  }
  for (let i = 0; i < breaks.length; i += 1) {
    for (let j = i + 1; j < breaks.length; j += 1) {
      const a = breaks[i];
      const b = breaks[j];
      if (nameKey(a.country) !== nameKey(b.country)) continue;
      const metres =
        Math.hypot(a.coordinates.lat - b.coordinates.lat, a.coordinates.lon - b.coordinates.lon) *
        111320;
      if (metres > 300) continue;
      if (nameKey(a.name) === nameKey(b.name)) {
        near.push(`${a.name} and ${b.name} at one place`);
      }
    }
  }
  check("no break is recorded twice", near.length === 0, near.slice(0, 6).join(", ") || `${breaks.length} breaks`);

  /* ── counts ───────────────────────────────────────────────────────────── */
  check(
    "the published count is the number of records",
    meta?.published === breaks.length,
    `${meta?.published}/${breaks.length}`,
  );
  const regionTotal = (meta?.regionCoverage ?? []).reduce(
    (total, row) => total + row.published,
    0,
  );
  check(
    "the region totals sum to the published count",
    regionTotal === breaks.length,
    `${regionTotal}/${breaks.length}`,
  );
  const metaRegions = new Set((meta?.regionCoverage ?? []).map((row) => row.region));
  const missingRegion = breaks.filter((entry) => !metaRegions.has(entry.region));
  check(
    "every published region is in the coverage table",
    missingRegion.length === 0,
    [...new Set(missingRegion.map((entry) => entry.region))].join(", ") || "ok",
  );
  const testedTotal = (meta?.testedRegions ?? []).reduce(
    (total, row) => total + row.published,
    0,
  );
  check(
    "the tested-region tally matches the published count",
    testedTotal === breaks.length,
    `${testedTotal}/${breaks.length}`,
  );
  const typeTotal = (meta?.breakTypes ?? []).reduce((total, row) => total + row.total, 0);
  check(
    "the break-type totals sum to the published count",
    typeTotal === breaks.length,
    `${typeTotal}/${breaks.length}`,
  );

  /* ── index ────────────────────────────────────────────────────────────── */
  const indexRows = Array.isArray(index?.breaks) ? index.breaks : [];
  const bySlug = new Map(breaks.map((entry) => [entry.slug, entry]));
  const indexIssues = [];
  if (index?.count !== breaks.length) {
    indexIssues.push(`count ${index?.count}/${breaks.length}`);
  }
  if (indexRows.length !== breaks.length) {
    indexIssues.push(`${indexRows.length} rows`);
  }
  for (const row of indexRows) {
    const entry = bySlug.get(row.slug);
    if (!entry) {
      indexIssues.push(`${row.slug} is not published`);
      continue;
    }
    if (row.name !== entry.name || row.region !== entry.region) {
      indexIssues.push(`${row.slug} disagrees with the record`);
    }
    if (row.lat !== entry.coordinates.lat || row.lon !== entry.coordinates.lon) {
      indexIssues.push(`${row.slug} has a different point`);
    }
  }
  check(
    "the index lists every published break once",
    indexIssues.length === 0,
    indexIssues.slice(0, 6).join(", ") || `${indexRows.length} rows`,
  );

  return { checks, published: breaks.length, records: breaks.length };
}

function main() {
  const root = process.cwd();
  for (const file of [CATALOG_FILE, INDEX_FILE, META_FILE]) {
    if (!existsSync(path.join(root, file))) {
      console.error(`validate:surfing: ${file} is missing. Run \`node scripts/surfing/build-surfing.mjs\`.`);
      process.exit(1);
    }
  }
  const catalog = JSON.parse(readFileSync(path.join(root, CATALOG_FILE), "utf8"));
  const index = JSON.parse(readFileSync(path.join(root, INDEX_FILE), "utf8"));
  const meta = JSON.parse(readFileSync(path.join(root, META_FILE), "utf8"));
  const { checks, published } = validateSurfing(catalog, index, meta);

  for (const row of checks) {
    console.log(`${row.ok ? "ok  " : "FAIL"}  ${row.name} (${row.detail})`);
  }
  const failed = checks.filter((row) => !row.ok);
  if (failed.length) {
    console.error(`\nvalidate:surfing: ${failed.length} failed`);
    process.exit(1);
  }
  console.log(
    `\nvalidate:surfing: ${checks.length} checks passed. ${published} surf breaks published.`,
  );
}

const isMain =
  process.argv[1] &&
  path.resolve(process.argv[1]) ===
    path.resolve(new globalThis.URL(import.meta.url).pathname);

if (isMain) main();
