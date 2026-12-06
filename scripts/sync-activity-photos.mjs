#!/usr/bin/env node
/**
 * Attach a Wikimedia Commons photograph to activity places.
 *
 * Activity records are sourced from OpenStreetMap, so the photograph is taken
 * only from an identity the source states: a `wikimedia_commons`/`image` tag,
 * a `wikidata` item, or an explicit Wikipedia article. Curated records use the
 * Wikipedia article in their own source list, accepted only when the article's
 * Wikidata item is within 25 km of the recorded place.
 *
 * No nearby, generic or parent image stands in. Places without a defensible
 * photograph stay absent from this index, and the page shows no photograph
 * rather than an illustration of the category.
 *
 * Usage:
 *   node scripts/sync-activity-photos.mjs
 */
import { readFile, readdir, writeFile } from "node:fs/promises";
import process from "node:process";
import {
  altFrom,
  haversineKm,
  licenceTable,
  resolveEntities,
  resolveImages,
  resolveTitles,
  THUMB_WIDTH,
  writePhotoShards,
} from "./lib/photo-source.mjs";

const CURATED_FILE = "data/activity-places.json";
const GENERATED_FILE = "data/activity-osm-places.json";
const CACHE_DIR = "/tmp/terrane-activity-pois";
const SNAPSHOT = "data/activity-photos.json";
const MODULE_DIR = "src/data/activityPhotos";
const SHARD_COUNT = 32;
const MAX_CURATED_DISTANCE_KM = 25;

const SETTLEMENT_TYPES = new Set([
  "Q515",
  "Q3957",
  "Q532",
  "Q486972",
  "Q15284",
  "Q56061",
  "Q28575",
  "Q7275",
  "Q6256",
  "Q1549591",
  "Q3266850",
]);

/** A building, business or transport structure is not the route or place. */
const BUILDING_TYPES = new Set([
  "Q41176", // building
  "Q3947", // house
  "Q27686", // hotel
  "Q216212", // motel
  "Q256020", // inn
  "Q11707", // restaurant
  "Q16970", // church
  "Q39614", // cemetery
  "Q3914", // school
  "Q213441", // shop
  "Q55488", // railway station
  "Q1248784", // airport
  "Q83620", // road
]);

const GENERIC_NAME_TOKENS = new Set([
  "and",
  "area",
  "beach",
  "bike",
  "bicycle",
  "canyon",
  "cave",
  "center",
  "centre",
  "city",
  "climb",
  "coast",
  "country",
  "east",
  "forest",
  "gorge",
  "hike",
  "hiking",
  "island",
  "lake",
  "mountain",
  "national",
  "north",
  "park",
  "path",
  "peak",
  "river",
  "road",
  "rock",
  "route",
  "south",
  "state",
  "trail",
  "valley",
  "water",
  "west",
  "wilderness",
]);

function distinctiveTokens(name) {
  return [
    ...new Set(
      name
        .replace(/\s*\([^)]*\)\s*$/g, "")
        .normalize("NFKD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, " ")
        .split(" ")
        .filter(
          (token) =>
            token.length >= 4 &&
            !GENERIC_NAME_TOKENS.has(token) &&
            !/^\d+$/.test(token),
        ),
    ),
  ];
}

/** A P18 image must name a distinctive part of the place, not just its town. */
function imageMatchesPlace(place, image) {
  const tokens = distinctiveTokens(place.name);
  if (!tokens.length) return false;
  const haystack = `${image.title} ${image.description}`
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
  return tokens.some((token) => haystack.includes(token));
}

function parseWikipedia(value) {
  if (typeof value !== "string" || !value.trim()) return null;
  const text = value.trim();
  if (/^https?:\/\//i.test(text)) {
    const match = /^https?:\/\/([a-z-]+)\.wikipedia\.org\/wiki\/(.+)$/i.exec(text);
    if (!match) return null;
    try {
      return {
        language: match[1].toLowerCase(),
        title: decodeURIComponent(match[2]).replace(/_/g, " "),
      };
    } catch {
      return null;
    }
  }
  const separator = text.indexOf(":");
  return separator > 0
    ? { language: text.slice(0, separator).toLowerCase(), title: text.slice(separator + 1) }
    : { language: "en", title: text };
}

function fileFromCommonsTag(value) {
  if (typeof value !== "string") return null;
  let text = value.trim();
  if (!text || /^Category:/i.test(text)) return null;
  if (/^File:/i.test(text)) return text.slice(5);
  if (/^https?:\/\//i.test(text)) {
    const match =
      /commons\.wikimedia\.org\/wiki\/File:([^?#]+)/i.exec(text) ??
      /commons\.wikimedia\.org\/wiki\/Special:FilePath\/([^?#]+)/i.exec(text);
    if (!match) return null;
    try {
      text = decodeURIComponent(match[1]).replace(/_/g, " ");
    } catch {
      return null;
    }
  }
  return /\.(?:jpe?g|png|gif|webp|tiff?)$/i.test(text) ? text : null;
}

function captionFor(place) {
  return place.region && place.region !== "Countrywide"
    ? `${place.name}, ${place.region}`
    : `${place.name}, ${place.country}`;
}

async function loadGeneratedTags() {
  const tagsByElement = new Map();
  let files = [];
  try {
    files = (await readdir(CACHE_DIR)).filter((name) => name.startsWith("osm-"));
  } catch {
    return tagsByElement;
  }
  for (const file of files) {
    try {
      const payload = JSON.parse(await readFile(`${CACHE_DIR}/${file}`, "utf8"));
      for (const element of payload.elements ?? []) {
        tagsByElement.set(`${element.type}/${element.id}`, element.tags ?? {});
      }
    } catch {
      // A partial cache is not a reason to invent tags; skip it.
    }
  }
  return tagsByElement;
}

async function main() {
  const curated = JSON.parse(await readFile(CURATED_FILE, "utf8"));
  const generated = JSON.parse(await readFile(GENERATED_FILE, "utf8"));
  const curatedPlaces = Array.isArray(curated.places) ? curated.places : [];
  const generatedPlaces = Array.isArray(generated.places) ? generated.places : [];
  const tagsByElement = await loadGeneratedTags();
  if (generatedPlaces.length && tagsByElement.size === 0) {
    throw new Error(
      `No OpenStreetMap tag cache found in ${CACHE_DIR}; run npm run sync:activity-pois first ` +
        "so the photo index is not rebuilt without its source tags.",
    );
  }

  const candidates = [];
  const titleCandidates = [];
  for (const place of generatedPlaces) {
    const tags = tagsByElement.get(`${place.osm?.type}/${place.osm?.id}`) ?? {};
    const file =
      fileFromCommonsTag(tags.wikimedia_commons) ??
      fileFromCommonsTag(tags.image);
    const qid = /^Q\d+$/.test(tags.wikidata ?? "") ? tags.wikidata : null;
    const wikipedia = parseWikipedia(tags.wikipedia);
    if (file) candidates.push({ place, file });
    else if (qid) candidates.push({ place, qid, direct: true });
    else if (wikipedia) titleCandidates.push({ place, ...wikipedia });
  }
  for (const place of curatedPlaces) {
    const source = (place.sources ?? []).find((entry) =>
      /wikipedia\.org\/wiki\//i.test(entry.url ?? ""),
    );
    const wikipedia = parseWikipedia(source?.url);
    if (wikipedia) titleCandidates.push({ place, ...wikipedia });
  }

  console.log(
    `Activity places: ${generatedPlaces.length + curatedPlaces.length}; ` +
      `${candidates.length} direct file/item candidates and ${titleCandidates.length} article candidates.`,
  );

  const titleMap = new Map();
  const englishTitles = titleCandidates
    .filter((entry) => entry.language === "en")
    .map((entry) => entry.title);
  if (englishTitles.length) {
    const resolved = await resolveTitles(englishTitles);
    for (const [title, hit] of resolved) titleMap.set(title, hit);
  }
  for (const entry of titleCandidates) {
    const hit = entry.language === "en" ? titleMap.get(entry.title) : null;
    if (!hit?.qid) continue;
    candidates.push({ place: entry.place, qid: hit.qid, article: hit.article });
  }

  const qids = candidates
    .map((entry) => entry.qid)
    .filter((value) => typeof value === "string");
  const entities = qids.length ? await resolveEntities(qids) : new Map();
  const files = candidates
    .map((entry) => entry.file)
    .filter(Boolean);
  for (const entity of entities.values()) {
    if (entity.images.length) files.push(entity.images[0]);
  }
  const images = files.length ? await resolveImages(files) : new Map();

  const rejected = {
    noIdentity: 0,
    noImage: 0,
    coordinate: 0,
    settlement: 0,
    image: 0,
  };
  const chosen = [];
  for (const entry of candidates) {
    const image = entry.file
      ? images.get(entry.file)
      : (() => {
          const entity = entities.get(entry.qid);
          const name = entity?.images?.[0];
          return name ? images.get(name) : null;
        })();
    if (!image || !image.width || !image.height) {
      rejected.image += 1;
      continue;
    }
    if (entry.qid) {
      const entity = entities.get(entry.qid);
      if (!entity || typeof entity.lat !== "number" || typeof entity.lon !== "number") {
        rejected.coordinate += 1;
        continue;
      }
      if (
        haversineKm(
          { lat: entry.place.lat, lon: entry.place.lon },
          { lat: entity.lat, lon: entity.lon },
        ) > MAX_CURATED_DISTANCE_KM
      ) {
        rejected.coordinate += 1;
        continue;
      }
      if (
        entity.types.some(
          (type) =>
            SETTLEMENT_TYPES.has(type) || BUILDING_TYPES.has(type),
        )
      ) {
        rejected.settlement += 1;
        continue;
      }
      /* Wikidata's P18 is sometimes a photograph of an unrelated subject on a
         route item. A route name or a distinctive place token must appear in
         the file's own title or description. */
      if (!imageMatchesPlace(entry.place, image)) {
        rejected.image += 1;
        continue;
      }
    }
    const caption = captionFor(entry.place);
    chosen.push({
      slug: entry.place.slug,
      name: entry.place.name,
      qid: entry.qid ?? null,
      title: image.title,
      thumbnailUrl: image.thumbnailUrl,
      width: image.width,
      height: image.height,
      caption,
      alt: altFrom(image.description, caption),
      credit: image.credit,
      licence: image.licence,
      licenceUrl: image.licenceUrl,
      filePage: image.filePage,
    });
  }

  const unique = [...new Map(chosen.map((photo) => [photo.slug, photo])).values()];
  unique.sort((left, right) => left.slug.localeCompare(right.slug));
  const licences = licenceTable(unique);

  await writeFile(
    SNAPSHOT,
    `${JSON.stringify(
      {
        generatedAt: new Date().toISOString().slice(0, 10),
        source: "Wikimedia Commons",
        resolution: {
          method:
            "explicit OSM wikimedia_commons/image/wikidata/wikipedia identity; curated records require an article item within 25 km",
          maxCuratedDistanceKm: MAX_CURATED_DISTANCE_KM,
        },
        counts: {
          curated: curatedPlaces.length,
          generated: generatedPlaces.length,
          withPhoto: unique.length,
          candidates: candidates.length,
          rejected,
        },
        licences,
        records: unique,
      },
      null,
      2,
    )}\n`,
    "utf8",
  );

  await writePhotoShards({
    moduleDir: MODULE_DIR,
    photos: unique,
    shardCount: SHARD_COUNT,
    metaName: "ACTIVITY_PHOTOS_META",
    bucketFunctionName: "activityPhotoBucket",
    loaderFunctionName: "activityPhotoFor",
    docComment:
      "Photographs for activity places whose source states the Commons file, " +
      "Wikidata item or Wikipedia article. Keyed by the place slug. A place " +
      "without a defensible image is absent; the UI uses a labelled category " +
      "illustration rather than a nearby or generic place photograph.",
    meta: {
      checkedAt: new Date().toISOString().slice(0, 10),
      source: "Wikimedia Commons",
      sourceUrl: "https://commons.wikimedia.org/",
      count: unique.length,
      thumbnailWidth: THUMB_WIDTH,
      bucketCount: SHARD_COUNT,
    },
  });

  console.log(`Photos: ${unique.length} of ${curatedPlaces.length + generatedPlaces.length} activity places.`);
  console.log(`Rejected: ${JSON.stringify(rejected)}`);
  console.log(`Wrote ${MODULE_DIR} and ${SNAPSHOT}.`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
