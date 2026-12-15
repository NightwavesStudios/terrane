#!/usr/bin/env node
/**
 * Build the published surfing catalogue from the region worksheets.
 *
 * Input: `data/surfing/records/*.json`. One worksheet is one tested region; it
 * holds one record per named surf break and the OpenStreetMap element the break
 * came from. A tested region with no clean break keeps an empty worksheet, so
 * the audit says what the extract held. The workshop also names the source of every fact it adds beyond the
 * map point, so a break type, swell window or access note can never enter the
 * catalogue without a source behind it.
 *
 * This step:
 *   1. merges the worksheets and refuses a duplicate id, slug, OSM element or
 *      name-and-country pair;
 *   2. registers the OpenStreetMap element as the map-data source, and the
 *      region boundary relation as the region source;
 *   3. refuses a stated fact with no stated source, instead of guessing;
 *   4. writes `data/surfing/breaks.json` (the published records),
 *      `data/surfing/index.json` (the list fields) and
 *      `data/surfing/meta.json` (counts and licences).
 *
 * Usage:
 *   node scripts/surfing/build-surfing.mjs
 */
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import process from "node:process";

const ROOT = process.cwd();
const RECORD_DIR = path.join(ROOT, "data", "surfing", "records");
const OUT_FILE = path.join(ROOT, "data", "surfing", "breaks.json");
const INDEX_FILE = path.join(ROOT, "data", "surfing", "index.json");
const META_FILE = path.join(ROOT, "data", "surfing", "meta.json");
const SOURCES_FILE = path.join(ROOT, "data", "surfing", "sources.json");
const QUEUE_FILE = path.join(ROOT, "data", "surfing", "queue.json");

export const TODAY = "2026-12-15";
/* The day this fold ran. The freshness gate compares the catalogue's date with
   the raw worksheets, so the date must be the run day: a fixed date can never
   be newer than a worksheet written after it. */
export const GENERATED = new Date().toISOString().slice(0, 10);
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
const OSM_LICENCE = {
  licence: "ODbL 1.0",
  licenceUrl: "https://opendatacommons.org/licenses/odbl/1-0/",
  tier: "map-data",
  name: "OpenStreetMap",
};

function readJson(file) {
  return JSON.parse(readFileSync(file, "utf8"));
}

export function worksheetFiles() {
  if (!existsSync(RECORD_DIR)) return [];
  return readdirSync(RECORD_DIR)
    .filter((name) => name.endsWith(".json"))
    .sort();
}

export function loadWorksheets() {
  const breaks = [];
  const sheets = [];
  const seen = new Map();
  for (const file of worksheetFiles()) {
    const sheet = readJson(path.join(RECORD_DIR, file));
    sheets.push({ file, sheet });
    for (const entry of sheet.breaks ?? []) {
      const keys = [
        `id:${entry.id}`,
        `pair:${String(entry.name).toLowerCase()}|${String(entry.country).toLowerCase()}`,
      ];
      if (entry.osm?.type && entry.osm?.id !== undefined) {
        keys.push(`osm:${entry.osm.type}/${entry.osm.id}`);
      }
      for (const key of keys) {
        if (seen.has(key)) {
          throw new Error(`Duplicate ${key} in ${file} and ${seen.get(key)}`);
        }
        seen.set(key, file);
      }
      breaks.push({
        ...entry,
        sheet: sheet.region ?? file,
        osmSnapshot: sheet.osmSnapshot ?? null,
        sheetLicences: sheet.licences ?? [],
      });
    }
  }
  return { breaks, sheets };
}

function osmSource(entry, retrieved) {
  return {
    id: `osm-${entry.osm.type}-${entry.osm.id}`,
    name: OSM_LICENCE.name,
    url: `https://www.openstreetmap.org/${entry.osm.type}/${entry.osm.id}`,
    tier: OSM_LICENCE.tier,
    licence: OSM_LICENCE.licence,
    licenceUrl: OSM_LICENCE.licenceUrl,
    retrieved,
  };
}

function regionSource(entry) {
  const source = entry.regionSource;
  if (!source?.id || !source?.name || !source?.url) {
    throw new Error(`${entry.name}: region has no source`);
  }
  return { ...source, retrieved: source.retrieved ?? TODAY };
}

function statedSource(entry, statedBy) {
  return {
    id: statedBy.id,
    name: statedBy.name,
    url: statedBy.url,
    tier: statedBy.tier,
    licence: statedBy.licence,
    licenceUrl: statedBy.licenceUrl,
    retrieved: statedBy.retrieved ?? TODAY,
  };
}

/** One record, with every field mapped to the source that states it. */
export function buildBreak(entry, retrieved) {
  if (!entry.official && !(entry.osm?.type && entry.osm?.id !== undefined)) {
    throw new Error(`${entry.name}: no OpenStreetMap node or official source`);
  }
  const primary = entry.official
    ? { ...entry.official, retrieved: entry.official.retrieved ?? retrieved }
    : osmSource(entry, retrieved);
  const sources = [primary];
  const fieldSources = {
    name: primary.id,
    country: primary.id,
    coordinates: primary.id,
  };

  let region;
  if (entry.regionSource?.id) {
    const fromBoundary = regionSource(entry);
    if (fromBoundary.id === primary.id) {
      region = primary;
    } else {
      if (sources.some((candidate) => candidate.id === fromBoundary.id)) {
        throw new Error(`${entry.name}: duplicate source id ${fromBoundary.id}`);
      }
      region = fromBoundary;
      sources.push(region);
    }
  } else if (entry.official) {
    region = primary;
  } else {
    throw new Error(`${entry.name}: region has no source`);
  }
  fieldSources.region = region.id;

  const stated = {};
  for (const field of FACT_FIELDS) {
    const value = entry[field];
    if (value === null || value === undefined) continue;
    if (Array.isArray(value) && value.length === 0) continue;
    stated[field] = value;
  }
  if (Object.keys(stated).length) {
    if (entry.official) {
      for (const field of Object.keys(stated)) {
        const sourceId = entry.fieldSources?.[field] ?? primary.id;
        const source = sources.find((candidate) => candidate.id === sourceId);
        if (!source) {
          throw new Error(`${entry.name}: ${field} names unknown source ${sourceId}`);
        }
        if (!SOURCE_TIERS.includes(source.tier) || source.tier === "map-data") {
          throw new Error(`${entry.name}: ${field} needs a source that states it`);
        }
        fieldSources[field] = source.id;
      }
    } else {
      if (!entry.statedBy) {
        throw new Error(
          `${entry.name}: states ${Object.keys(stated).join(", ")} with no stated source`,
        );
      }
      const source = statedSource(entry, entry.statedBy);
      if (sources.some((candidate) => candidate.id === source.id)) {
        throw new Error(`${entry.name}: duplicate source id ${source.id}`);
      }
      sources.push(source);
      const named = new Set(entry.statedBy.fields ?? []);
      for (const field of Object.keys(stated)) {
        if (!named.has(field)) {
          throw new Error(`${entry.name}: ${field} is not in the stated source field list`);
        }
        if (!SOURCE_TIERS.includes(source.tier) || source.tier === "map-data") {
          throw new Error(`${entry.name}: ${field} needs a source that states it`);
        }
        fieldSources[field] = source.id;
      }
    }
  }

  return {
    id: entry.id,
    slug: entry.slug,
    name: entry.name,
    country: entry.country,
    region: entry.region,
    breakType: stated.breakType ?? null,
    coordinates: {
      lat: entry.coordinates.lat,
      lon: entry.coordinates.lon,
      basis: entry.coordinates.basis ?? "mapped surf spot point (OpenStreetMap)",
    },
    bestSwell: stated.bestSwell ?? null,
    bestWind: stated.bestWind ?? null,
    bestTide: stated.bestTide ?? null,
    bestSeason: stated.bestSeason ?? null,
    difficulty: stated.difficulty ?? null,
    hazards: stated.hazards ?? [],
    accessNote: stated.accessNote ?? null,
    source: primary,
    sources,
    fieldSources,
    published: true,
  };
}

function regionList(countries) {
  const names = countries.map(([country]) => country);
  if (names.length <= 1) return names[0] ?? "";
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

function main() {
  const { breaks: entries, sheets } = loadWorksheets();
  const sourceRegistry = readJson(SOURCES_FILE);
  const ledger = readJson(QUEUE_FILE);

  /* The ledger and the worksheets must agree: a done region has a worksheet,
     and its published count is the count the worksheet holds. */
  const sheetPublished = new Map(
    sheets.map(({ sheet }) => [sheet.regionId ?? sheet.region, (sheet.breaks ?? []).length]),
  );
  for (const region of ledger.regions ?? []) {
    if (region.status === "done" && !sheetPublished.has(region.id)) {
      throw new Error(`queue: ${region.id} is done but has no worksheet`);
    }
    if (region.counts && sheetPublished.has(region.id) && region.counts.published !== sheetPublished.get(region.id)) {
      throw new Error(
        `queue: ${region.id} ledger says ${region.counts.published} published, worksheet has ${sheetPublished.get(region.id)}`,
      );
    }
  }
  const thinRegions = (ledger.regions ?? [])
    .filter((region) => region.thin === true)
    .map((region) => ({
      region: region.label,
      country: region.country,
      published: region.counts?.published ?? 0,
      reason: region.reason ?? "",
    }))
    .sort((left, right) => left.region.localeCompare(right.region));
  const queueStatus = (ledger.regions ?? []).reduce((counts, region) => {
    counts[region.status] = (counts[region.status] ?? 0) + 1;
    return counts;
  }, {});
  const built = [];
  for (const entry of entries) {
    const retrieved = entry.retrieved ?? TODAY;
    built.push(buildBreak(entry, retrieved));
  }
  built.sort((left, right) => left.name.localeCompare(right.name));

  /* A break name can repeat in two regions. The slug stays unique and stable:
     the first record keeps the plain slug, each later one gains its region. */
  const seenSlugs = new Map();
  const slugPart = (value) =>
    String(value)
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "");
  for (const entry of built) {
    const base = entry.slug;
    let slug = base;
    if (seenSlugs.has(slug)) {
      slug = `${base}-${slugPart(entry.region)}`;
      let attempt = 2;
      while (seenSlugs.has(slug)) {
        slug = `${base}-${slugPart(entry.region)}-${attempt}`;
        attempt += 1;
      }
      entry.slug = slug;
    }
    seenSlugs.set(slug, entry.id);
  }

  const published = built.filter((entry) => entry.published === true);
  const licences = new Map();
  for (const entry of entries) {
    for (const row of entry.sheetLicences) {
      if (!row?.name) continue;
      licences.set(row.name, row);
    }
  }
  const countries = new Map();
  const regions = new Map();
  const types = new Map();
  for (const entry of published) {
    countries.set(entry.country, (countries.get(entry.country) ?? 0) + 1);
    regions.set(entry.region, (regions.get(entry.region) ?? 0) + 1);
    const type = entry.breakType ?? "not-recorded";
    types.set(type, (types.get(type) ?? 0) + 1);
  }

  const breakTypes = [...types.entries()]
    .map(([id, total]) => ({ id, total }))
    .sort((left, right) => right.total - left.total || left.id.localeCompare(right.id));

  const testedRegions = sheets
    .map(({ sheet }) => ({
      region: sheet.region,
      regionId: sheet.regionId ?? sheet.region,
      country: sheet.country ?? (sheet.breaks ?? [])[0]?.country ?? null,
      osmUrl: sheet.osmUrl ?? null,
      osmSnapshot: sheet.osmSnapshot ?? null,
      osmNodes: sheet.audit?.osmNodes ?? (sheet.breaks ?? []).length,
      inRegion: sheet.audit?.inRegion ?? null,
      outsideRegion: sheet.audit?.outsideRegion ?? null,
      ways: sheet.audit?.ways ?? 0,
      relations: sheet.audit?.relations ?? 0,
      duplicates: sheet.audit?.duplicates ?? 0,
      published: (sheet.breaks ?? []).length,
      decision: (sheet.breaks ?? []).length ? "published" : "no clean breaks",
    }))
    .sort(
      (left, right) =>
        right.published - left.published || left.region.localeCompare(right.region),
    );
  const scope = regionList(
    [...countries.entries()].sort(
      (left, right) => right[1] - left[1] || left[0].localeCompare(right[0]),
    ),
  );

  const out = {
    generated: GENERATED,
    region: scope,
    regions: [...regions.keys()].sort(),
    note:
      "One record per named surf break, at one takeoff point. A fact is published only when its source states it. A break with only a name and a point from OpenStreetMap shows that and nothing more.",
    method:
      "OpenStreetMap `sport=surfing` elements from Geofabrik regional extracts. Surf schools, shops, clubs and camps are culled, and so is any element that also carries kitesurfing, diving, freediving or swimming. Ways and relations are not published: this catalogue is points. Regions are joined from official geoBoundaries boundary files.",
    sources: [...licences.values()].sort((left, right) => left.name.localeCompare(right.name)),
    breaks: built,
  };

  const index = {
    generated: GENERATED,
    region: scope,
    count: published.length,
    breaks: published.map((entry) => ({
      slug: entry.slug,
      name: entry.name,
      country: entry.country,
      region: entry.region,
      breakType: entry.breakType,
      lat: entry.coordinates.lat,
      lon: entry.coordinates.lon,
    })),
  };

  const meta = {
    generated: GENERATED,
    region: scope,
    published: published.length,
    records: built.length,
    breakTypes,
    regionCoverage: [...regions.entries()]
      .map(([region, total]) => ({ region, published: total }))
      .sort((left, right) => right.published - left.published || left.region.localeCompare(right.region)),
    countryCoverage: [...countries.entries()]
      .map(([country, total]) => ({ country, published: total }))
      .sort((left, right) => right.published - left.published || left.country.localeCompare(right.country)),
    osmSnapshots: sheets
      .map(({ sheet }) => ({ region: sheet.region, snapshot: sheet.osmSnapshot ?? null }))
      .sort((left, right) => left.region.localeCompare(right.region)),
    testedRegions,
    queue: {
      total: (ledger.regions ?? []).length,
      pending: queueStatus.pending ?? 0,
      done: queueStatus.done ?? 0,
      skipped: queueStatus.skipped ?? 0,
      error: queueStatus.error ?? 0,
      thin: thinRegions.length,
    },
    thinRegions,
    sources: out.sources,
    refusedSources: sourceRegistry.refusedSources,
  };

  writeFileSync(OUT_FILE, `${JSON.stringify(out, null, 1)}\n`);
  writeFileSync(INDEX_FILE, `${JSON.stringify(index, null, 1)}\n`);
  writeFileSync(META_FILE, `${JSON.stringify(meta, null, 1)}\n`);

  console.log(
    `surfing: ${built.length} records, ${published.length} published, ${regions.size} regions, ${testedRegions.length} tested`,
  );
}

const isMain =
  process.argv[1] &&
  path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname);

if (isMain) {
  try {
    main();
  } catch (error) {
    console.error(`build:surfing: ${error.message}`);
    process.exit(1);
  }
}
