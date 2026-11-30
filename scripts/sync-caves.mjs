/**
 * Refresh the worldwide cave entrance catalogue.
 *
 * Source: OpenStreetMap's natural=cave_entrance records, read from Cave World
 * Map's monthly static OSM extract (https://caveworldmap.com). That extract is
 * the only global open snapshot of cave entrances we found that keeps the OSM
 * element ids and the Wikipedia/Wikidata/website links. The upstream data is
 * ODbL 1.0; Terrane stores only the entrance facts, never a description of the
 * cave interior.
 *
 * Every mapped entrance is kept, named or unnamed. The dataset is not a claim
 * that every cave on Earth is mapped, and an entrance on OpenStreetMap is not a
 * statement that it is safe, open or legally accessible.
 *
 * Output:
 *   data/caves/<bucket>.json     compact cave records
 *   src/data/cavesMeta.ts        counts used before the data loads
 *
 * The snapshot is only written after a complete download and validation, so a
 * failed or partial response never erases the previous catalogue.
 */
import { createHash } from "node:crypto";
import { mkdir, readdir, writeFile } from "node:fs/promises";
import path from "node:path";
import process from "node:process";

const SOURCES = [
  "https://caveworldmap.com/data/points.core.geojson",
  "https://caveworldmap.com/data/points.rest.geojson",
  "https://caveworldmap.com/data/points.rest.1.geojson",
];
const BUCKET_COUNT = 32;
const OUT_DIR = "data/caves";
const META_FILE = "src/data/cavesMeta.ts";
const MIN_EXPECTED_CAVES = 60_000;
const MIN_EXPECTED_COUNTRIES = 150;

async function fetchSource(url) {
  let lastError;
  for (let attempt = 1; attempt <= 4; attempt += 1) {
    try {
      const response = await fetch(url, {
        headers: {
          "user-agent":
            "Terrane/0.1 (+https://terrane-record-qvlmth-preview.freebuff.site)",
          accept: "application/geo+json, application/json",
        },
        signal: AbortSignal.timeout(120_000),
      });
      if (!response.ok) {
        throw new Error(`${url} returned HTTP ${response.status}`);
      }
      const payload = await response.json();
      if (!Array.isArray(payload.features)) {
        throw new Error(`${url} is not a GeoJSON FeatureCollection`);
      }
      return payload.features;
    } catch (error) {
      lastError = error;
      const wait = attempt * 2_500;
      console.warn(
        `Cave source failed (attempt ${attempt}/4): ${error.message}. Retrying in ${wait / 1000}s.`,
      );
      await new Promise((resolve) => setTimeout(resolve, wait));
    }
  }
  throw lastError;
}

function roundCoordinate(value) {
  return typeof value === "number" && Number.isFinite(value)
    ? Math.round(value * 100_000) / 100_000
    : null;
}

function cleanText(value) {
  return typeof value === "string" ? value.trim() : "";
}

function httpUrl(value) {
  const raw = cleanText(value);
  return /^https?:\/\/\S+$/i.test(raw) ? raw : null;
}

function wikipediaTag(value) {
  const raw = cleanText(value);
  /* The OSM tag is "<language>:<article>". A bare article is treated as
     English, which is what the wiki link builder assumes. */
  return /^[a-z][a-z-]{0,11}:\S+$/i.test(raw) || /\S+/.test(raw)
    ? raw
    : null;
}

function wikidataTag(value) {
  const raw = cleanText(value).toUpperCase();
  return /^Q\d+$/.test(raw) ? raw : null;
}

function elevation(value) {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value !== "string") return null;
  const match = value.replace(/,/g, "").match(/-?\d+(?:\.\d+)?/);
  if (!match) return null;
  const metres = Number(match[0]);
  return Number.isFinite(metres) && metres > -500 && metres < 9000
    ? metres
    : null;
}

function altNames(value) {
  if (!Array.isArray(value)) return [];
  const names = [];
  for (const item of value) {
    const name = cleanText(item);
    if (name && !names.includes(name)) names.push(name);
    if (names.length >= 8) break;
  }
  return names;
}

function keyFor(feature, lat, lon, name) {
  const properties = feature.properties ?? {};
  const type = cleanText(properties.osmType).toLowerCase();
  const id = Number(properties.osmId);
  if (
    ["node", "way", "relation"].includes(type) &&
    Number.isSafeInteger(id) &&
    id > 0
  ) {
    return `${type[0]}${id}`;
  }
  /* Eight thousand "core" records in the extract carry no OSM element id.
     A position-and-name hash keeps them stable without inventing an id. */
  const hash = createHash("sha1")
    .update(`${name}|${lat.toFixed(6)}|${lon.toFixed(6)}`)
    .digest("hex")
    .slice(0, 12);
  return `h${hash}`;
}

function recordOf(feature) {
  const properties = feature.properties ?? {};
  const coordinates = feature.geometry?.coordinates;
  if (
    feature.geometry?.type !== "Point" ||
    !Array.isArray(coordinates) ||
    coordinates.length < 2
  ) {
    return null;
  }
  const lon = roundCoordinate(Number(coordinates[0]));
  const lat = roundCoordinate(Number(coordinates[1]));
  if (lat === null || lon === null) return null;
  if (lat < -90 || lat > 90 || lon < -180 || lon > 180) return null;

  const name = cleanText(properties.name);
  const country = cleanText(properties.country);
  if (!country) return null;

  const osmType = cleanText(properties.osmType).toLowerCase();
  const osmId = Number(properties.osmId);
  const exactOsm =
    ["node", "way", "relation"].includes(osmType) &&
    Number.isSafeInteger(osmId) &&
    osmId > 0;

  return {
    name,
    key: keyFor(feature, lat, lon, name),
    country,
    lat,
    lon,
    elevationM: elevation(properties.ele),
    description: cleanText(properties.description) || null,
    altNames: altNames(properties.altNames),
    website: httpUrl(properties.website),
    wikipedia: wikipediaTag(properties.wikipedia),
    wikidata: wikidataTag(properties.wikidata),
    osmType: exactOsm ? osmType : null,
    osmId: exactOsm ? osmId : null,
  };
}

/** Prefer the copy with an OSM id and keep every link either copy supplies. */
function mergeRecords(left, right) {
  const preferred = left.osmId !== null ? left : right.osmId !== null ? right : left;
  const other = preferred === left ? right : left;
  return {
    ...preferred,
    name: preferred.name || other.name,
    elevationM: preferred.elevationM ?? other.elevationM,
    description: preferred.description ?? other.description,
    altNames: [...new Set([...preferred.altNames, ...other.altNames])].slice(0, 8),
    website: preferred.website ?? other.website,
    wikipedia: preferred.wikipedia ?? other.wikipedia,
    wikidata: preferred.wikidata ?? other.wikidata,
    osmType: preferred.osmType ?? other.osmType,
    osmId: preferred.osmId ?? other.osmId,
  };
}

function bucketOf(key) {
  if (/^[nwr]\d+$/.test(key)) return Number(key.slice(1)) % BUCKET_COUNT;
  return Number.parseInt(key.slice(1, 9), 16) % BUCKET_COUNT;
}

function buildCaves(features) {
  const byKey = new Map();
  let skipped = 0;

  for (const feature of features) {
    const record = recordOf(feature);
    if (!record) {
      skipped += 1;
      continue;
    }
    const existing = byKey.get(record.key);
    byKey.set(record.key, existing ? mergeRecords(existing, record) : record);
  }

  /* A few "core" records repeat a full OSM record without carrying its id.
     Merge those by name and rounded position rather than publishing the same
     cave twice. Never mutate a Map while iterating it: build the place map
     from a snapshot, then index the merged records by their final key. */
  const byPlace = new Map();
  for (const record of [...byKey.values()]) {
    const place = `${record.name.toLowerCase()}|${record.lat.toFixed(5)}|${record.lon.toFixed(5)}`;
    const existing = byPlace.get(place);
    byPlace.set(
      place,
      existing ? mergeRecords(existing, record) : record,
    );
  }

  const mergedByKey = new Map();
  for (const record of byPlace.values()) {
    const existing = mergedByKey.get(record.key);
    mergedByKey.set(
      record.key,
      existing ? mergeRecords(existing, record) : record,
    );
  }

  return { caves: [...mergedByKey.values()], skipped };
}

function writeMeta(meta) {
  return `/**
 * Generated by scripts/sync-caves.mjs. Do not edit by hand.
 *
 * Source: OpenStreetMap contributors, ODbL 1.0, read from Cave World Map's
 * monthly static extract. Every record keeps only the entrance name, country,
 * coordinates, OSM element id and the links the source publishes.
 */
export const CAVES_META = {
  generatedAt: ${JSON.stringify(meta.generatedAt)},
  count: ${meta.count},
  named: ${meta.named},
  countries: ${meta.countries},
  withOsmId: ${meta.withOsmId},
  withLinks: ${meta.withLinks},
  bucketCount: ${BUCKET_COUNT},
  source: "OpenStreetMap via Cave World Map",
  sourceUrl: "https://caveworldmap.com",
  license: "ODbL 1.0",
  licenseUrl: "https://www.openstreetmap.org/copyright",
} as const;
`;
}

async function main() {
  const featureSets = [];
  for (const url of SOURCES) {
    const features = await fetchSource(url);
    console.log(`${url}: ${features.length} features`);
    featureSets.push(features);
  }

  const all = featureSets.flat();
  const { caves, skipped } = buildCaves(all);

  const countries = new Set(caves.map((cave) => cave.country));
  const named = caves.filter((cave) => cave.name).length;
  const withOsmId = caves.filter((cave) => cave.osmId !== null).length;
  const withLinks = caves.filter(
    (cave) =>
      cave.osmId !== null || cave.website || cave.wikipedia || cave.wikidata,
  ).length;

  if (caves.length < MIN_EXPECTED_CAVES) {
    throw new Error(
      `Only ${caves.length} cave entrances were found; refusing to replace the catalogue (minimum ${MIN_EXPECTED_CAVES}).`,
    );
  }
  if (countries.size < MIN_EXPECTED_COUNTRIES) {
    throw new Error(
      `Only ${countries.size} countries were found; refusing to replace the catalogue (minimum ${MIN_EXPECTED_COUNTRIES}).`,
    );
  }
  if (named < 40_000) {
    throw new Error(
      `Only ${named} cave entrances are named; refusing to replace the catalogue.`,
    );
  }
  if (withOsmId < 50_000) {
    throw new Error(
      `Only ${withOsmId} cave entrances carry an OSM id; refusing to replace the catalogue.`,
    );
  }

  const keys = new Set();
  const slugs = new Set();
  for (const cave of caves) {
    if (keys.has(cave.key)) throw new Error(`${cave.key}: duplicate key`);
    keys.add(cave.key);
    const slug = `${cave.name || "cave"}-${cave.key}`;
    if (slugs.has(slug)) throw new Error(`${slug}: duplicate slug`);
    slugs.add(slug);
  }

  const buckets = Array.from({ length: BUCKET_COUNT }, () => []);
  for (const cave of caves) {
    buckets[bucketOf(cave.key)].push([
      cave.name,
      cave.key,
      cave.country,
      cave.lat,
      cave.lon,
      cave.elevationM,
      cave.description,
      cave.altNames,
      cave.website,
      cave.wikipedia,
      cave.wikidata,
      cave.osmType,
      cave.osmId,
    ]);
  }

  await mkdir(OUT_DIR, { recursive: true });
  for (let index = 0; index < buckets.length; index += 1) {
    const body =
      "[\n" +
      buckets[index].map((row) => JSON.stringify(row)).join(",\n") +
      (buckets[index].length ? "\n" : "") +
      "]\n";
    await writeFile(path.join(OUT_DIR, `${index}.json`), body, "utf8");
  }

  const generatedAt = new Date().toISOString().slice(0, 10);
  await writeFile(
    META_FILE,
    writeMeta({
      generatedAt,
      count: caves.length,
      named,
      countries: countries.size,
      withOsmId,
      withLinks,
    }),
    "utf8",
  );

  console.log(
    `Wrote ${caves.length} cave entrances across ${BUCKET_COUNT} buckets (${countries.size} countries, ${named} named, ${withOsmId} with OSM ids, ${withLinks} with a source link).`,
  );
  console.log(
    `Skipped ${skipped} malformed features. Generated ${generatedAt}.`,
  );
  console.log(
    `Existing shards: ${(await readdir(OUT_DIR)).filter((file) => file.endsWith(".json")).length}.`,
  );
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
