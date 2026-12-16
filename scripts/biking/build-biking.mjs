#!/usr/bin/env node
/**
 * Build the mountain-biking catalogue from the region worksheets.
 *
 * Input:
 *   - `data/biking/records/*.json` — one worksheet per region, one entry per
 *     whole trail, plus the riding areas that own them and the access evidence;
 *   - `data/biking/geometry/*.json` — one compact line per trail id, in the
 *     same region file name. The lines stay out of the worksheets so a record
 *     diff stays readable.
 *
 * The build:
 *
 *   1. merges the worksheets and refuses a duplicate trail id or slug;
 *   2. joins every trail to its line and recomputes the length from the line,
 *      so a length can never drift from the geometry we publish;
 *   3. sets the start point to the first point of the line — no separate point
 *      is ever typed in;
 *   4. resolves the status from the trail's own evidence, or from the verified
 *      riding-area record that owns it;
 *   5. withholds every trail that has no stated status, no source or no line.
 *      A withheld trail keeps its worksheet entry and is counted in `meta.json`;
 *      it is not published and has no page.
 *
 * No network call is made. The OpenStreetMap extract is read by
 * `scripts/biking/fetch-osm-trails.py`, which writes the worksheets; the build
 * only reads committed files.
 *
 * Usage:
 *   npm run biking:build
 */
import { readFileSync, readdirSync, writeFileSync, existsSync, mkdirSync, rmSync, statSync } from "node:fs";
import path from "node:path";
import process from "node:process";

const ROOT = process.cwd();
const RECORD_DIR = path.join(ROOT, "data", "biking", "records");
const GEOMETRY_DIR = path.join(ROOT, "data", "biking", "geometry");
const SOURCE_FILE = path.join(ROOT, "data", "biking", "sources.json");
const TRAILS_DIR = path.join(ROOT, "data", "biking", "trails");
const INDEX_FILE = path.join(TRAILS_DIR, "index.json");
const OLD_CATALOG_FILE = path.join(ROOT, "data", "biking", "trails.json");
const META_FILE = path.join(ROOT, "data", "biking", "meta.json");
const LEDGER_FILE = path.join(ROOT, "data", "biking", "crawl", "ledger.json");
/* A region file larger than this is too big to keep growing. The build records
   it in the ledger so the region is split before more trails are added. */
const MAX_REGION_FILE_BYTES = 8 * 1024 * 1024;

export const ACTIVITIES = ["mountain-biking", "gravel-cycling", "road-cycling"];
export const KINDS = ["trail", "riding-area", "bike-park"];
export const STATUSES = ["open", "closed", "seasonal", "unverified"];
export const ACCESS_KINDS = ["official", "map-only"];
const OSM_SOURCE_ID = "osm";

/** The one name key the build and the gate share. */
export function nameKey(value) {
  return String(value ?? "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function readJson(file) {
  return JSON.parse(readFileSync(file, "utf8"));
}

function jsonFiles(directory) {
  return readdirSync(directory)
    .filter((name) => name.endsWith(".json"))
    .sort();
}

/** Great-circle distance in km, on the same Earth radius the collector uses. */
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

/** The length of one `[lon, lat]` line in km. */
export function lineLengthKm(line) {
  let total = 0;
  for (let index = 1; index < line.length; index += 1) {
    total += distanceKm(line[index - 1], line[index]);
  }
  return total;
}

/**
 * Every worksheet, keyed by region id, with its lines attached. Exported so a
 * test can build the catalogue from the committed files without the filesystem
 * side effects of `main`.
 */
export function loadWorksheets(root = ROOT) {
  const recordsDir = path.join(root, "data", "biking", "records");
  const geometryDir = path.join(root, "data", "biking", "geometry");
  const sheets = [];
  for (const file of jsonFiles(recordsDir)) {
    const sheet = readJson(path.join(recordsDir, file));
    const geometryFile = path.join(geometryDir, file);
    const geometry = existsSync(geometryFile) ? readJson(geometryFile) : { lines: {} };
    if (!sheet.regionId) throw new Error(`${file} has no regionId`);
    if (geometry.regionId && geometry.regionId !== sheet.regionId) {
      throw new Error(`${file}: the geometry file is for ${geometry.regionId}`);
    }
    sheets.push({ file, sheet, lines: geometry.lines ?? {} });
  }
  return sheets;
}

/**
 * Build the published catalogue and its counts from the worksheets. Pure: it
 * reads no file of its own and writes nothing, so the validator's test and the
 * build run the same code.
 */
export function buildCatalogue(sheets, sources) {
  const trails = [];
  const areas = [];
  const withheld = [];
  const seenIds = new Set();
  const seenSlugs = new Set();
  /* One trail, one point: a name may not appear twice at the same place, even
     when two region bboxes overlap. */
  const seenPoints = new Map();

  for (const { file, sheet, lines } of sheets) {
    const source = sheet.source;
    const sourceEntry = sources[source?.id];
    if (!sourceEntry) throw new Error(`${file}: source "${source?.id}" is not in sources.json`);
    const areaById = new Map((sheet.areas ?? []).map((area) => [area.id, area]));

    for (const trail of sheet.trails ?? []) {
      const key = `${trail.id}`;
      if (seenIds.has(key)) throw new Error(`${file}: duplicate trail id ${trail.id}`);
      /* A page lives at /cycling/<slug>, so the slug is unique across the whole
         catalogue. The same trail name in two regions keeps its own page by
         adding the region id to the later slug. */
      let slug = trail.slug;
      if (seenSlugs.has(slug)) slug = `${slug}-${sheet.regionId}`;
      if (seenSlugs.has(slug)) throw new Error(`${file}: duplicate slug ${trail.slug}`);
      seenIds.add(key);
      seenSlugs.add(slug);

      const line = lines[trail.id];
      const area = trail.parentAreaId ? areaById.get(trail.parentAreaId) : null;

      /* Access is either verified on a land-manager page, or map data only.
         A map-data-only record claims no status: its status is `unverified`,
         which is what the badge says. */
      /* A worksheet written before the crawl has no access kind. Its source
         decides: a land-manager page means official, OpenStreetMap alone means
         map data only. */
      const declaredSourceId = trail.accessSourceId ?? null;
      const declaredAccess = trail.accessKind ?? area?.accessKind ?? null;
      const accessKind =
        declaredAccess ??
        (declaredSourceId && declaredSourceId !== OSM_SOURCE_ID ? "official" : "map-only");
      const status =
        accessKind === "map-only" ? "unverified" : (trail.status ?? area?.status ?? null);
      const statusBasis = trail.statusBasis ?? area?.statusBasis ?? null;
      const accessSourceId = declaredSourceId ?? (accessKind === "map-only" ? OSM_SOURCE_ID : null);
      const accessEntry = accessSourceId ? sources[accessSourceId] : null;
      const accessSource = accessEntry
        ? {
            name: accessEntry.name,
            url: accessEntry.url,
            tier: accessEntry.tier,
            licence: accessEntry.licence,
            retrieved: accessEntry.retrieved,
          }
        : null;

      const problems = [];
      if (!Array.isArray(line) || line.length < 2) problems.push("no line");
      if (!ACCESS_KINDS.includes(accessKind)) problems.push("unknown access kind");
      if (!status) problems.push("no stated status");
      if (!statusBasis) problems.push("no status evidence");
      if (!accessSource?.url) problems.push("no access source");
      if (accessKind === "official" && accessSourceId === OSM_SOURCE_ID) {
        problems.push("official access without a land-manager page");
      }

      const start = Array.isArray(line) && line.length ? line[0] : null;
      const lengthKm = Array.isArray(line) && line.length >= 2 ? lineLengthKm(line) : null;
      if (start) {
        const pointKey = `${nameKey(trail.name)}|${start[1].toFixed(3)}|${start[0].toFixed(3)}`;
        const other = seenPoints.get(pointKey);
        if (other) problems.push(`duplicate name at the same point (also in ${other})`);
        else seenPoints.set(pointKey, sheet.regionId);
      }

      const trailSourceId = trail.sourceId ?? source.id;
      const trailSourceEntry = sources[trailSourceId];
      if (!trailSourceEntry) {
        throw new Error(`${file}: source "${trailSourceId}" is not in sources.json`);
      }
      const record = {
        ...trail,
        slug,
        kind: trail.kind ?? "trail",
        regionId: sheet.regionId,
        region: sheet.region,
        country: sheet.country,
        accessKind,
        status,
        statusBasis: statusBasis ?? null,
        accessSource: accessSource ?? null,
        lengthKm: lengthKm === null ? null : Number(lengthKm.toFixed(2)),
        start: start ? { lon: start[0], lat: start[1] } : null,
        geometryFile: `${sheet.regionId}.json`,
        sourceId: trailSourceId,
        accessSourceId,
        source: {
          name: trailSourceEntry.name,
          url: trailSourceEntry.url,
          tier: trailSourceEntry.tier,
          licence: trailSourceEntry.licence,
          retrieved: trailSourceEntry.retrieved ?? sheet.generated,
        },
        published: problems.length === 0,
      };
      if (problems.length) withheld.push({ id: trail.id, name: trail.name, region: sheet.region, reasons: problems });
      trails.push(record);
    }

    /* A rejected trail stays in the worksheet's audit list. It is counted as
       withheld, and it never reaches a page. */
    for (const row of sheet.rejected ?? []) {
      withheld.push({
        name: row.name,
        region: sheet.region,
        parentArea: row.parent ?? null,
        lengthKm: row.lengthKm ?? null,
        reasons: [row.reason ?? "not published"],
      });
    }

    for (const area of sheet.areas ?? []) {
      if (area.kind !== "riding-area" && area.kind !== "bike-park") {
        throw new Error(`${file}: area ${area.id} must be a riding area or a bike park`);
      }
      areas.push({
        ...area,
        accessKind: area.accessKind ?? "official",
        regionId: sheet.regionId,
        region: sheet.region,
        country: sheet.country,
        source: {
          name: area.source?.name ?? sourceEntry.name,
          url: area.source?.url ?? sourceEntry.url,
          tier: area.source?.tier ?? sourceEntry.tier,
          licence: area.source?.licence ?? sourceEntry.licence,
          retrieved: area.source?.retrieved ?? sheet.generated,
        },
      });
    }
  }

  /* Ranking: a trail with an official page first, then map-data-only trails,
     then the withheld records. Inside a rank the name decides. */
  const rank = (trail) =>
    !trail.published ? 2 : trail.accessKind === "official" ? 0 : 1;
  trails.sort((left, right) => rank(left) - rank(right) || left.name.localeCompare(right.name));
  areas.sort((left, right) => left.name.localeCompare(right.name));
  return { trails, areas, withheld };
}

function main() {
  const sources = readJson(SOURCE_FILE);
  const sheets = loadWorksheets();
  const { trails, areas, withheld } = buildCatalogue(sheets, sources);

  const published = trails.filter((trail) => trail.published);
  const out = {
    generated: sheets.reduce((day, { sheet }) => (sheet.generated > day ? sheet.generated : day), ""),
    note:
      "One record per whole trail. A trail split across map ways is joined into one line before it is counted. A riding area and a bike park are separate records; neither ever stands in for a trail.",
    method: sheets
      .map(({ sheet }) => `${sheet.region}: ${sheet.method ?? "see data/biking/records"}`)
      .join(" "),
    activities: ACTIVITIES,
    kinds: KINDS,
    statuses: STATUSES,
    accessKinds: ACCESS_KINDS,
    sources,
    areas,
    trails: published,
    withheld,
  };

  const regionRows = new Map();
  const statusCounts = Object.fromEntries(STATUSES.map((status) => [status, 0]));
  const accessCounts = Object.fromEntries(ACCESS_KINDS.map((kind) => [kind, 0]));
  const difficultyCounts = {};
  let totalKm = 0;
  for (const trail of published) {
    const row = regionRows.get(trail.regionId) ?? {
      regionId: trail.regionId,
      region: trail.region,
      country: trail.country,
      trails: 0,
    };
    row.trails += 1;
    regionRows.set(trail.regionId, row);
    statusCounts[trail.status] += 1;
    accessCounts[trail.accessKind] += 1;
    const label = trail.difficulty ? `${trail.difficulty.system} ${trail.difficulty.value}` : "Not published";
    difficultyCounts[label] = (difficultyCounts[label] ?? 0) + 1;
    totalKm += trail.lengthKm;
  }

  const meta = {
    generated: out.generated,
    published: published.length,
    records: trails.length,
    withheld: withheld.length,
    areas: areas.length,
    totalKm: Number(totalKm.toFixed(1)),
    status: statusCounts,
    access: accessCounts,
    difficulty: difficultyCounts,
    regions: [...regionRows.values()].sort(
      (left, right) => right.trails - left.trails || left.region.localeCompare(right.region),
    ),
  };

  const regionMeta = new Map();
  const regionOrder = new Map();
  let order = 0;
  for (const { sheet } of sheets) {
    if (regionMeta.has(sheet.region)) {
      throw new Error(`duplicate region name ${sheet.region}`);
    }
    regionMeta.set(sheet.region, {
      regionId: sheet.regionId,
      region: sheet.region,
      country: sheet.country,
    });
    regionOrder.set(sheet.regionId, order);
    order += 1;
  }
  const shardMap = new Map();
  const shardFor = (regionId, region, country) => {
    let shard = shardMap.get(regionId);
    if (!shard) {
      shard = { regionId, region, country, trails: [], areas: [], withheld: [] };
      shardMap.set(regionId, shard);
    } else if (shard.region !== region || shard.country !== country) {
      throw new Error(`${regionId}: region metadata does not match across records`);
    }
    return shard;
  };
  for (const trail of published) {
    shardFor(trail.regionId, trail.region, trail.country).trails.push(trail);
  }
  for (const area of areas) {
    shardFor(area.regionId, area.region, area.country).areas.push(area);
  }
  for (const item of withheld) {
    const metaForRegion = regionMeta.get(item.region);
    if (!metaForRegion) {
      throw new Error(`withheld record ${item.name ?? "?"} has unknown region ${item.region}`);
    }
    shardFor(metaForRegion.regionId, metaForRegion.region, metaForRegion.country).withheld.push(item);
  }
  const shardsByOrder = [...shardMap.values()].sort(
    (left, right) => (regionOrder.get(left.regionId) ?? 0) - (regionOrder.get(right.regionId) ?? 0),
  );
  const regionIndexRows = shardsByOrder.map((shard) => {
    const official = shard.trails.filter((trail) => trail.accessKind === "official").length;
    return {
      regionId: shard.regionId,
      region: shard.region,
      country: shard.country,
      file: `${shard.regionId}.json`,
      trails: shard.trails.length,
      official,
      mapOnly: shard.trails.length - official,
      areas: shard.areas.length,
      withheld: shard.withheld.length,
    };
  });
  const index = {
    generated: out.generated,
    note: out.note,
    method: out.method,
    activities: out.activities,
    kinds: out.kinds,
    statuses: out.statuses,
    accessKinds: out.accessKinds,
    sources: out.sources,
    counts: {
      published: published.length,
      official: accessCounts.official,
      mapOnly: accessCounts["map-only"],
      areas: areas.length,
      withheld: withheld.length,
      regions: regionIndexRows.length,
    },
    regions: regionIndexRows,
  };
  mkdirSync(TRAILS_DIR, { recursive: true });
  const keep = new Set(["index.json", ...shardsByOrder.map((shard) => `${shard.regionId}.json`)]);
  for (const name of readdirSync(TRAILS_DIR)) {
    if (name.endsWith(".json") && !keep.has(name)) {
      rmSync(path.join(TRAILS_DIR, name), { force: true });
    }
  }
  for (const shard of shardsByOrder) {
    writeFileSync(path.join(TRAILS_DIR, `${shard.regionId}.json`), `${JSON.stringify(shard, null, 1)}\n`);
  }
  writeFileSync(INDEX_FILE, `${JSON.stringify(index, null, 1)}\n`);
  rmSync(OLD_CATALOG_FILE, { force: true });
  writeFileSync(META_FILE, `${JSON.stringify(meta, null, 1)}\n`);
  /* Check the largest region file after the build. Over 8 MB, stop adding to
     that region and note it in the crawl ledger as needing a further split. */
  const oversized = shardsByOrder
    .map((shard) => ({
      regionId: shard.regionId,
      bytes: statSync(path.join(TRAILS_DIR, `${shard.regionId}.json`)).size,
    }))
    .filter((item) => item.bytes > MAX_REGION_FILE_BYTES);
  if (oversized.length && existsSync(LEDGER_FILE)) {
    const ledger = readJson(LEDGER_FILE);
    let changed = false;
    for (const item of oversized) {
      const entry = (ledger.done ?? []).find((row) => row.id === item.regionId);
      if (!entry) continue;
      entry.needsSplit = true;
      entry.splitFileBytes = item.bytes;
      const note = `region file is ${item.bytes} bytes, over the 8 MB limit: stop adding to this region and split it further`;
      entry.note = entry.note && !entry.note.includes(note) ? `${entry.note}; ${note}` : entry.note ?? note;
      changed = true;
      console.log(`biking: ${item.regionId} region file is ${item.bytes} bytes, over 8 MB — stop adding and split further`);
    }
    if (changed) writeFileSync(LEDGER_FILE, `${JSON.stringify(ledger, null, 1)}\n`);
  }
  console.log(
    `biking: ${published.length} published trails, ${withheld.length} withheld, ` +
      `${areas.length} riding areas, ${meta.totalKm} km`,
  );
  for (const region of meta.regions) {
    console.log(`biking: ${region.region} — ${region.trails} trails`);
  }
  const largest = shardsByOrder
    .map((shard) => ({
      regionId: shard.regionId,
      bytes: statSync(path.join(TRAILS_DIR, `${shard.regionId}.json`)).size,
    }))
    .sort((left, right) => right.bytes - left.bytes)[0];
  if (largest) {
    console.log(`biking: largest region file ${largest.regionId}.json — ${largest.bytes} bytes`);
  }
}

const isMain =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname);

if (isMain) {
  try {
    main();
  } catch (error) {
    console.error(`biking: build failed — ${error.message}`);
    process.exit(1);
  }
}
