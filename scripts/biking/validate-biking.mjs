#!/usr/bin/env node
/**
 * Mountain-biking data gate.
 *
 * The biking catalogue is small and every record is a whole trail, so this gate
 * makes the shape mechanical:
 *
 *   - one trail is one record: no duplicate id, slug, or name within a region;
 *   - a trail must have a line of at least two points, and its published length
 *     must match that line within a sane tolerance;
 *   - the start point must be the first point of the line, so no coordinate is
 *     typed in or moved by hand;
 *   - every published record names its source, its source tier, its licence and
 *     the evidence for its access status;
 *   - a record must be a trail, a riding area or a bike park, and a trail may
 *     not be named after its region or its parent area — a whole park or a
 *     region is never passed off as a trail;
 *   - this piece publishes mountain biking only; gravel and road stay in the
 *     model but no such record may publish yet;
 *   - the counts in `meta.json` must describe the records that exist.
 *
 * The rules live in `validateBiking`, free of the filesystem, so the test suite
 * checks the same function the build and the gate run.
 *
 * Usage:
 *   npm run validate:biking
 */
import { readFileSync, readdirSync, existsSync } from "node:fs";
import path from "node:path";
import process from "node:process";

export const CATALOG_FILE = "data/biking/trails/index.json";
export const TRAILS_DIR = "data/biking/trails";
export const META_FILE = "data/biking/meta.json";
export const SOURCE_FILE = "data/biking/sources.json";
export const GEOMETRY_DIR = "data/biking/geometry";
export const LEDGER_FILE = "data/biking/crawl/ledger.json";

export const ACTIVITIES = ["mountain-biking", "gravel-cycling", "road-cycling"];
export const COLLECTED_ACTIVITIES = ["mountain-biking"];
export const KINDS = ["trail", "riding-area", "bike-park"];
export const STATUSES = ["open", "closed", "seasonal", "unverified"];
export const ACCESS_KINDS = ["official", "map-only"];
export const MIN_TRAIL_KM = 0.35;
export const MAX_TRAIL_KM = 60;

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const SOURCE_URL = /^https?:\/\/[^\s]+$/;

/** The fields the biking specification lists, as the app reads them. */
export const REQUIRED_FIELDS = [
  "name",
  "slug",
  "region",
  "country",
  "parentArea",
  "trailType",
  "lengthKm",
  "status",
  "accessNote",
  "summary",
];

function nameKey(value) {
  return String(value ?? "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function filled(value) {
  if (typeof value === "string") return value.trim().length > 0;
  if (Array.isArray(value)) return value.length > 0;
  return value !== null && value !== undefined;
}

function pointOk(point) {
  if (!Array.isArray(point) || point.length < 2) return false;
  const [lon, lat] = point;
  if (!Number.isFinite(lon) || !Number.isFinite(lat)) return false;
  if (lat < -90 || lat > 90 || lon < -180 || lon > 180) return false;
  return !(lat === 0 && lon === 0);
}

export function distanceKm(a, b) {
  const R = 6371.0088;
  const toRad = (value) => (value * Math.PI) / 180;
  const dLat = toRad(b[1] - a[1]);
  const dLon = toRad(b[0] - a[0]);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a[1])) * Math.cos(toRad(b[1])) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function lineLengthKm(line) {
  let total = 0;
  for (let index = 1; index < line.length; index += 1) {
    total += distanceKm(line[index - 1], line[index]);
  }
  return total;
}

/** The tolerance a published length has against its own line. */
export function lengthToleranceKm(lengthKm) {
  return Math.max(0.15, lengthKm * 0.15);
}

function compareCatalogueTrails(left, right) {
  const rank = (trail) => (trail.accessKind === "official" ? 0 : 1);
  return rank(left) - rank(right) || left.name.localeCompare(right.name);
}

/**
 * Read the index, then the region files it lists. The catalogue is assembled in
 * the old published order so the validator sees the same records as before.
 * Pass `regionIds` to load only the regions a caller needs.
 */
export function loadCatalogue(root = process.cwd(), regionIds = null) {
  const indexPath = path.join(root, CATALOG_FILE);
  const index = JSON.parse(readFileSync(indexPath, "utf8"));
  const wanted = regionIds ? new Set(regionIds) : null;
  const rows = (index.regions ?? []).filter((row) => !wanted || wanted.has(row.regionId));
  const trails = [];
  const areas = [];
  const withheld = [];
  for (const row of rows) {
    const file = path.join(root, TRAILS_DIR, row.file);
    if (!existsSync(file)) throw new Error(`${TRAILS_DIR}/${row.file} is missing`);
    const shard = JSON.parse(readFileSync(file, "utf8"));
    if (shard.regionId !== row.regionId) {
      throw new Error(`${row.file} is for ${shard.regionId}, not ${row.regionId}`);
    }
    trails.push(...(shard.trails ?? []));
    areas.push(...(shard.areas ?? []));
    withheld.push(...(shard.withheld ?? []));
  }
  trails.sort(compareCatalogueTrails);
  areas.sort((left, right) => left.name.localeCompare(right.name));
  const catalog = {
    generated: index.generated,
    note: index.note,
    method: index.method,
    activities: index.activities,
    kinds: index.kinds,
    statuses: index.statuses,
    accessKinds: index.accessKinds,
    sources: index.sources,
    areas,
    trails,
    withheld,
  };
  return { index, catalog };
}

/**
 * Every rule, as a list of named checks. `detail` names the record to fix.
 * `geometry` maps a region id to the lines object of that region.
 */
export function validateBiking(catalog, meta, geometry = {}, ledger = null) {
  const checks = [];
  const check = (name, ok, detail = "") => checks.push({ name, ok: Boolean(ok), detail });

  const trails = Array.isArray(catalog?.trails) ? catalog.trails : [];
  const areas = Array.isArray(catalog?.areas) ? catalog.areas : [];
  const withheld = Array.isArray(catalog?.withheld) ? catalog.withheld : [];
  const sources = catalog?.sources ?? {};

  check("the catalogue has published trails", trails.length > 0, `${trails.length} trails`);
  check(
    "the catalogue declares its generation date",
    ISO_DATE.test(catalog?.generated ?? ""),
    catalog?.generated ?? "missing",
  );
  check(
    "the catalogue lists the activity model",
    ACTIVITIES.every((activity) => (catalog?.activities ?? []).includes(activity)),
    (catalog?.activities ?? []).join(", ") || "missing",
  );

  /* ── sources ───────────────────────────────────────────────────────────── */
  const badSource = Object.entries(sources).filter(
    ([, entry]) =>
      !entry ||
      !filled(entry.name) ||
      !SOURCE_URL.test(entry.url ?? "") ||
      !filled(entry.licence) ||
      !ISO_DATE.test(entry.retrieved ?? "") ||
      !Number.isInteger(entry.tier) ||
      entry.tier < 1 ||
      entry.tier > 5,
  );
  check(
    "every source has a name, URL, tier, licence and retrieval date",
    badSource.length === 0,
    badSource.map(([id]) => id).join(", ") || `${Object.keys(sources).length} sources`,
  );
  const notReusable = [...trails, ...areas].filter((record) => {
    const used = [record.sourceId, record.accessSourceId].filter(Boolean);
    return used.some((id) => !sources[id] || sources[id].reusable !== true);
  });
  check(
    "every record uses a source whose licence allows reuse",
    notReusable.length === 0,
    notReusable.map((record) => record.id).join(", ") || "ok",
  );

  /* ── identity and required fields ──────────────────────────────────────── */
  const ids = new Set();
  const trailSlugs = new Set();
  const areaSlugs = new Set();
  const pairs = new Map();
  const duplicateIds = [];
  const duplicateSlugs = [];
  const duplicates = [];
  const missingFields = [];
  for (const trail of [...trails, ...areas]) {
    if (ids.has(trail.id)) duplicateIds.push(trail.id);
    ids.add(trail.id);
    if (!filled(trail.id) || !filled(trail.slug)) missingFields.push(`${trail.name ?? "?"}: id`);
    if (!KINDS.includes(trail.kind)) missingFields.push(`${trail.id ?? "?"}: kind`);
    if (!Array.isArray(trail.activities) || !trail.activities.length) {
      missingFields.push(`${trail.id ?? "?"}: activities`);
    }
    for (const field of ["name", "region", "country"]) {
      if (!filled(trail[field])) missingFields.push(`${trail.id ?? "?"}: ${field}`);
    }
    for (const field of ["name", "url", "tier", "licence"]) {
      if (!filled(trail.source?.[field])) missingFields.push(`${trail.id ?? "?"}: source.${field}`);
    }
  }
  /* A trail and a riding area keep separate slug spaces: a trail page lives at
     /cycling/<slug>, and an area keeps its own id for a page of its own. */
  for (const trail of trails) {
    if (trailSlugs.has(trail.slug)) duplicateSlugs.push(trail.slug);
    trailSlugs.add(trail.slug);
    for (const field of REQUIRED_FIELDS) {
      if (!filled(trail[field])) missingFields.push(`${trail.id ?? "?"}: ${field}`);
    }
    const pair = `${nameKey(trail.name)}|${nameKey(trail.region)}`;
    if (pairs.has(pair)) duplicates.push(`${trail.name} (${trail.region})`);
    pairs.set(pair, trail.id);
  }
  for (const area of areas) {
    if (areaSlugs.has(area.slug)) duplicateSlugs.push(area.slug);
    areaSlugs.add(area.slug);
  }
  check("record ids are unique", duplicateIds.length === 0, duplicateIds.join(", ") || `${ids.size} ids`);
  check(
    "slugs are unique within each kind",
    duplicateSlugs.length === 0,
    duplicateSlugs.join(", ") || `${trailSlugs.size} trail slugs, ${areaSlugs.size} area slugs`,
  );
  check(
    "every record carries its required fields",
    missingFields.length === 0,
    missingFields.slice(0, 8).join(", ") || `${REQUIRED_FIELDS.length} fields`,
  );
  check(
    "no trail is recorded twice in one region",
    duplicates.length === 0,
    duplicates.join(", ") || `${trails.length} trails`,
  );

  /* ── activity scope ────────────────────────────────────────────────────── */
  const unknownActivity = [...trails, ...areas].filter(
    (record) =>
      !Array.isArray(record.activities) ||
      !record.activities.length ||
      record.activities.some((activity) => !ACTIVITIES.includes(activity)),
  );
  check(
    "every record names a known riding activity",
    unknownActivity.length === 0,
    unknownActivity.map((record) => record.id).join(", ") || ACTIVITIES.join(", "),
  );
  const outOfScope = [...trails, ...areas].filter((record) =>
    (record.activities ?? []).some((activity) => !COLLECTED_ACTIVITIES.includes(activity)),
  );
  check(
    "this piece publishes mountain biking only",
    outOfScope.length === 0,
    outOfScope.map((record) => record.id).join(", ") || COLLECTED_ACTIVITIES.join(", "),
  );

  /* ── kind and identity of a trail ──────────────────────────────────────── */
  const wrongKind = trails.filter((trail) => trail.kind !== "trail");
  check(
    "every published trail is a trail record",
    wrongKind.length === 0,
    wrongKind.map((trail) => `${trail.id} (${trail.kind})`).join(", ") || `${trails.length} trails`,
  );
  const wrongArea = areas.filter(
    (area) => area.kind !== "riding-area" && area.kind !== "bike-park",
  );
  check(
    "every area record is a riding area or a bike park",
    wrongArea.length === 0,
    wrongArea.map((area) => `${area.id} (${area.kind})`).join(", ") || `${areas.length} areas`,
  );
  const disguised = trails.filter(
    (trail) =>
      nameKey(trail.name) === nameKey(trail.region) ||
      nameKey(trail.name) === nameKey(trail.parentArea) ||
      nameKey(trail.name) === nameKey(trail.country),
  );
  check(
    "no region or whole area is passed off as a trail",
    disguised.length === 0,
    disguised.map((trail) => trail.id).join(", ") || "ok",
  );

  /* ── status and access evidence ────────────────────────────────────────── */
  const badStatus = trails.filter((trail) => !STATUSES.includes(trail.status));
  check(
    "every trail states a known status",
    badStatus.length === 0,
    badStatus.map((trail) => `${trail.id} (${trail.status})`).join(", ") || STATUSES.join(", "),
  );
  const noEvidence = trails.filter(
    (trail) =>
      !filled(trail.statusBasis) ||
      !SOURCE_URL.test(trail.accessSource?.url ?? "") ||
      !Number.isInteger(trail.accessSource?.tier),
  );
  check(
    "every trail states where its access status comes from",
    noEvidence.length === 0,
    noEvidence.map((trail) => trail.id).join(", ") || "ok",
  );

  /* ── access: an official page, or map data only ────────────────────────── */
  const osmUrl = sources.osm?.url ?? "";
  const badAccess = trails.filter((trail) => !ACCESS_KINDS.includes(trail.accessKind));
  check(
    "every trail names its access kind",
    badAccess.length === 0,
    badAccess.map((trail) => `${trail.id} (${trail.accessKind})`).join(", ") ||
      ACCESS_KINDS.join(", "),
  );
  const officialNoPage = trails.filter(
    (trail) =>
      trail.accessKind === "official" &&
      (!Number.isInteger(trail.accessSource?.tier) ||
        trail.accessSource.tier < 3 ||
        trail.accessSource?.url === osmUrl),
  );
  check(
    "a trail with official access cites a land-manager page",
    officialNoPage.length === 0,
    officialNoPage.map((trail) => trail.id).join(", ") || "ok",
  );
  const mapOnlyClaims = trails.filter(
    (trail) =>
      trail.accessKind === "map-only" &&
      (trail.status !== "unverified" || trail.accessSource?.url !== osmUrl),
  );
  check(
    "a map-data-only trail claims no status and cites OpenStreetMap",
    mapOnlyClaims.length === 0,
    mapOnlyClaims.map((trail) => `${trail.id} (${trail.status})`).join(", ") || "ok",
  );
  let seenMapOnly = false;
  const misranked = [];
  for (const trail of trails) {
    if (trail.accessKind === "map-only") seenMapOnly = true;
    else if (seenMapOnly) misranked.push(trail.id);
  }
  check(
    "a trail with official access ranks above map-data-only trails",
    misranked.length === 0,
    misranked.slice(0, 8).join(", ") || "official first",
  );

  /* ── line geometry and length ──────────────────────────────────────────── */
  const missingLine = [];
  const badPoints = [];
  const lengthMismatch = [];
  const movedStart = [];
  const shortLine = [];
  const longLine = [];
  for (const trail of trails) {
    const lines = geometry?.[trail.regionId]?.lines ?? {};
    const line = lines[trail.id];
    if (!Array.isArray(line) || line.length < 2) {
      missingLine.push(trail.id);
      continue;
    }
    if (line.some((point) => !pointOk(point))) badPoints.push(trail.id);
    const measured = lineLengthKm(line);
    if (!Number.isFinite(measured) || Math.abs(measured - trail.lengthKm) > lengthToleranceKm(measured)) {
      lengthMismatch.push(`${trail.id} (${trail.lengthKm}/${measured.toFixed(2)})`);
    }
    const start = trail.start;
    if (!start || !Number.isFinite(start.lat) || !Number.isFinite(start.lon)) {
      movedStart.push(`${trail.id}: no start`);
    } else if (distanceKm([start.lon, start.lat], line[0]) * 1000 > 30) {
      movedStart.push(trail.id);
    }
    if (measured < MIN_TRAIL_KM) shortLine.push(trail.id);
    if (measured > MAX_TRAIL_KM) longLine.push(`${trail.id} (${measured.toFixed(1)} km)`);
  }
  check(
    "every trail has a line of at least two points",
    missingLine.length === 0,
    missingLine.slice(0, 8).join(", ") || `${trails.length} lines`,
  );

  /* One trail, one point: the same name may not publish twice in the same
     place. This is the guard the worldwide crawl needs when bboxes overlap. */
  const starts = new Map();
  const duplicatePoints = [];
  for (const trail of trails) {
    if (!trail.start) continue;
    const key = `${nameKey(trail.name)}|${trail.start.lat.toFixed(3)}|${trail.start.lon.toFixed(3)}`;
    if (starts.has(key)) duplicatePoints.push(`${trail.name} (${trail.region})`);
    starts.set(key, trail.id);
  }
  check(
    "no trail publishes twice at the same point",
    duplicatePoints.length === 0,
    duplicatePoints.slice(0, 8).join(", ") || `${starts.size} distinct starts`,
  );
  check(
    "every line point is a real coordinate",
    badPoints.length === 0,
    badPoints.slice(0, 8).join(", ") || "ok",
  );
  check(
    "every published length matches its line",
    lengthMismatch.length === 0,
    lengthMismatch.slice(0, 8).join(", ") || "ok",
  );
  check(
    "every start point is the first point of its line",
    movedStart.length === 0,
    movedStart.slice(0, 8).join(", ") || "ok",
  );
  check(
    "every trail is long enough to be a trail",
    shortLine.length === 0,
    shortLine.slice(0, 8).join(", ") || `at least ${MIN_TRAIL_KM} km`,
  );
  check(
    "no trail is long enough to be a whole route or a park",
    longLine.length === 0,
    longLine.slice(0, 8).join(", ") || `at most ${MAX_TRAIL_KM} km`,
  );

  /* ── riding areas own their trails ─────────────────────────────────────── */
  const areaIds = new Set(areas.map((area) => area.id));
  const unknownArea = trails.filter(
    (trail) => trail.parentAreaId && !areaIds.has(trail.parentAreaId),
  );
  check(
    "every parent area id points at an area record",
    unknownArea.length === 0,
    unknownArea.map((trail) => trail.id).join(", ") || "ok",
  );

  /* ── withheld records ──────────────────────────────────────────────────── */
  const trailIds = new Set(trails.map((trail) => trail.id));
  const leaked = withheld.filter((record) => trailIds.has(record.id));
  check(
    "a withheld record is not published",
    leaked.length === 0,
    leaked.map((record) => record.id).join(", ") || `${withheld.length} withheld`,
  );

  /* ── counts ────────────────────────────────────────────────────────────── */
  const statusCounts = Object.fromEntries(STATUSES.map((status) => [status, 0]));
  const difficultyCounts = {};
  const regionCounts = new Map();
  let totalKm = 0;
  for (const trail of trails) {
    if (trail.status in statusCounts) statusCounts[trail.status] += 1;
    const label = trail.difficulty
      ? `${trail.difficulty.system} ${trail.difficulty.value}`
      : "Not published";
    difficultyCounts[label] = (difficultyCounts[label] ?? 0) + 1;
    regionCounts.set(trail.regionId, (regionCounts.get(trail.regionId) ?? 0) + 1);
    totalKm += trail.lengthKm;
  }
  check(
    "the published count is the number of trail records",
    meta?.published === trails.length,
    `${meta?.published}/${trails.length}`,
  );
  check(
    "the withheld count is the number of withheld records",
    meta?.withheld === withheld.length,
    `${meta?.withheld}/${withheld.length}`,
  );
  check(
    "the area count is the number of area records",
    meta?.areas === areas.length,
    `${meta?.areas}/${areas.length}`,
  );
  check(
    "the status counts match the records",
    STATUSES.every((status) => meta?.status?.[status] === statusCounts[status]),
    JSON.stringify(statusCounts),
  );
  check(
    "the difficulty counts match the records",
    Object.entries(difficultyCounts).every(([label, count]) => meta?.difficulty?.[label] === count) &&
      Object.keys(meta?.difficulty ?? {}).length === Object.keys(difficultyCounts).length,
    JSON.stringify(difficultyCounts),
  );
  check(
    "the total length matches the records",
    Math.abs((meta?.totalKm ?? -1) - totalKm) <= 0.1,
    `${meta?.totalKm}/${totalKm.toFixed(1)}`,
  );
  const accessCounts = Object.fromEntries(ACCESS_KINDS.map((kind) => [kind, 0]));
  for (const trail of trails) accessCounts[trail.accessKind] += 1;
  check(
    "the access counts match the records",
    ACCESS_KINDS.every((kind) => meta?.access?.[kind] === accessCounts[kind]),
    JSON.stringify(accessCounts),
  );
  check(
    "the region totals sum to the published count",
    (meta?.regions ?? []).reduce((total, row) => total + row.trails, 0) === trails.length &&
      (meta?.regions ?? []).every((row) => regionCounts.get(row.regionId) === row.trails),
    `${(meta?.regions ?? []).reduce((total, row) => total + row.trails, 0)}/${trails.length}`,
  );

  /* ── the crawl ledger ──────────────────────────────────────────────────── */
  if (ledger) {
    const done = Array.isArray(ledger.done) ? ledger.done : [];
    const failed = Array.isArray(ledger.failed) ? ledger.failed : [];
    const queued = Array.isArray(ledger.queued) ? ledger.queued : [];
    const seenRegions = new Set();
    const twice = [];
    for (const entry of [...done, ...failed, ...queued]) {
      if (seenRegions.has(entry.id)) twice.push(entry.id);
      seenRegions.add(entry.id);
    }
    check(
      "the crawl ledger records each region once",
      twice.length === 0,
      twice.slice(0, 8).join(", ") || `${seenRegions.size} regions`,
    );
    const sum = (key) => done.reduce((total, entry) => total + (entry[key] ?? 0), 0);
    const counts = ledger.counts ?? {};
    check(
      "the crawl ledger counts match its entries",
      counts.done === done.length &&
        counts.failed === failed.length &&
        counts.queued === queued.length &&
        counts.trails === sum("trails") &&
        counts.official === sum("official") &&
        counts.mapOnly === sum("mapOnly") &&
        counts.withheld === sum("withheld"),
      `${counts.done}/${done.length} done, ${counts.queued}/${queued.length} queued, ${counts.trails}/${sum("trails")} trails`,
    );
  }

  return {
    checks,
    published: trails.length,
    withheld: withheld.length,
    areas: areas.length,
    statusCounts,
  };
}

function loadGeometry(root) {
  const directory = path.join(root, GEOMETRY_DIR);
  const geometry = {};
  if (!existsSync(directory)) return geometry;
  for (const name of readdirSync(directory).filter((file) => file.endsWith(".json"))) {
    const file = JSON.parse(readFileSync(path.join(directory, name), "utf8"));
    const regionId = file.regionId ?? path.basename(name, ".json");
    geometry[regionId] = file;
  }
  return geometry;
}

function main() {
  const root = process.cwd();
  for (const file of [CATALOG_FILE, META_FILE, SOURCE_FILE]) {
    if (!existsSync(path.join(root, file))) {
      console.error(`validate:biking: ${file} is missing. Run \`npm run biking:build\`.`);
      process.exit(1);
    }
  }
  const { catalog } = loadCatalogue(root);
  const meta = JSON.parse(readFileSync(path.join(root, META_FILE), "utf8"));
  const declared = JSON.parse(readFileSync(path.join(root, SOURCE_FILE), "utf8"));
  const ledgerFile = path.join(root, LEDGER_FILE);
  const ledger = existsSync(ledgerFile) ? JSON.parse(readFileSync(ledgerFile, "utf8")) : null;
  const { checks, published, withheld, areas, statusCounts } = validateBiking(
    catalog,
    meta,
    loadGeometry(root),
    ledger,
  );
  if (ledger) {
    const missingSheet = (ledger.done ?? [])
      .filter((entry) => (entry.trails ?? 0) > 0)
      .filter(
        (entry) => !existsSync(path.join(root, "data", "biking", "records", `${entry.id}.json`)),
      )
      .map((entry) => entry.id);
    checks.push({
      name: "every finished crawl region has its worksheet",
      ok: missingSheet.length === 0,
      detail: missingSheet.slice(0, 8).join(", ") || `${(ledger.done ?? []).length} regions`,
    });
  }

  const registry = catalog.sources ?? {};
  const drifted = Object.keys(registry).filter(
    (id) => !declared[id] || declared[id].licence !== registry[id].licence,
  );
  checks.push({
    name: "the catalogue source registry matches data/biking/sources.json",
    ok: drifted.length === 0,
    detail: drifted.join(", ") || `${Object.keys(registry).length} sources`,
  });

  for (const row of checks) {
    console.log(`${row.ok ? "ok  " : "FAIL"}  ${row.name} (${row.detail})`);
  }
  const failed = checks.filter((row) => !row.ok);
  if (failed.length) {
    console.error(`\nvalidate:biking: ${failed.length} failed`);
    process.exit(1);
  }
  console.log(
    `\nvalidate:biking: ${checks.length} checks passed. ` +
      `${published} trails, ${areas} riding areas, ${withheld} withheld, ` +
      `${statusCounts.open} open, ${statusCounts.seasonal} seasonal, ${statusCounts.closed} closed.`,
  );
}

const isMain =
  process.argv[1] &&
  path.resolve(process.argv[1]) === path.resolve(new globalThis.URL(import.meta.url).pathname);

if (isMain) main();
