/**
 * Attach a sourced Wikimedia Commons photograph to climbing pages.
 *
 * OpenBeta publishes the climbing areas but no encyclopaedic identity for most
 * of them. The only defensible match is therefore an exact English Wikipedia
 * article title, accepted only when that article's Wikidata item sits within
 * 2 km of the area's mapped coordinate and is not a settlement. A crag named
 * after a town does not inherit the town's photograph.
 *
 * Areas with a whole-degree coordinate are regional defaults, not surveyed
 * crags, so they are never matched. No parent-area or nearby photograph stands
 * in: an area without its own illustrated article stays without a photo.
 *
 * Usage:
 *   node scripts/sync-climbing-photos.mjs
 *
 * The title lookup is cached in artifacts/ (gitignored) so an interrupted run
 * resumes instead of querying all forty-five thousand names again.
 */
import { readFile, readdir, writeFile } from "node:fs/promises";
import process from "node:process";
import {
  altFrom,
  chunk,
  COMMONS_API,
  haversineKm,
  licenceTable,
  resolveEntities,
  resolveImages,
  resolveTitles,
  sleep,
  THUMB_WIDTH,
  writePhotoShards,
} from "./lib/photo-source.mjs";

const DATA_DIR = "data/climbing-spots";
const SNAPSHOT = "data/climbing-photos.json";
const MODULE_DIR = "src/data/climbingPhotos";
const SHARD_COUNT = 32;
const CACHE_FILE = "artifacts/climbing-title-cache.json";
const VERIFICATION_FILE = "data/climbing-verification.json";
const MAX_DISTANCE_KM = 2;
const CACHE_SAVE_EVERY = 20;

/**
 * Settlement and administrative items describe a town, not the crag beside it.
 * A mountain, valley, park or protected area is a legitimate same-named place.
 */
const SETTLEMENT_TYPES = new Set([
  "Q515", // city
  "Q3957", // town
  "Q532", // village
  "Q486972", // human settlement
  "Q15284", // municipality
  "Q56061", // administrative territorial entity
  "Q28575", // county
  "Q7275", // state
  "Q6256", // country
  "Q1549591", // big city
  "Q3266850", // municipality of Mexico
]);

/** OpenBeta keeps Markdown emphasis, list markers and ordering in some names. */
function displayName(value) {
  return (
    value
      .replace(/&amp;/g, "&")
      .replace(/&quot;/g, '"')
      .replace(/&#39;|&apos;/g, "'")
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/&nbsp;/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .replace(/^[-–—•*]+\s*|\s*[-–—•*]+$/g, "")
      .replace(/^\d+\.\s+/, "")
      .trim()
  );
}

async function loadCache() {
  try {
    return JSON.parse(await readFile(CACHE_FILE, "utf8"));
  } catch {
    return {};
  }
}

async function loadSpots() {
  const spots = [];
  const files = (await readdir(DATA_DIR))
    .filter((name) => name.endsWith(".json"))
    .sort();
  for (const file of files) {
    const rows = JSON.parse(await readFile(`${DATA_DIR}/${file}`, "utf8"));
    for (const row of rows) {
      const [name, key, country, region, lat, lon] = row;
      spots.push({ name: displayName(name), key, country, region, lat, lon });
    }
  }
  return spots;
}

function captionFor(spot) {
  const region = spot.region.split(" › ")[0];
  return region ? `${spot.name}, ${region}` : `${spot.name}, ${spot.country}`;
}

async function main() {
  let verification;
  try {
    verification = JSON.parse(await readFile(VERIFICATION_FILE, "utf8"));
  } catch {
    throw new Error(
      `${VERIFICATION_FILE} is missing; run npm run sync:climbing-verification first.`,
    );
  }
  const verifiedKeys = new Set(Object.keys(verification.records ?? {}));

  const spots = await loadSpots();
  const located = spots.filter(
    (spot) =>
      typeof spot.lat === "number" &&
      typeof spot.lon === "number" &&
      !(spot.lat === 0 && spot.lon === 0) &&
      !(Number.isInteger(spot.lat) && Number.isInteger(spot.lon)),
  );
  console.log(
    `Climbing spots: ${spots.length}; ${located.length} carry a mapped coordinate.`,
  );

  const cache = await loadCache();
  const names = [...new Set(located.map((spot) => spot.name))].filter(Boolean);
  const missing = names.filter((name) => !(name in cache));
  console.log(
    `Title cache: ${names.length - missing.length} known, ${missing.length} to query.`,
  );

  let batches = 0;
  for (const batch of chunk(missing, 50)) {
    try {
      const found = await resolveTitles(batch);
      for (const name of batch) cache[name] = found.get(name) ?? null;
    } catch (error) {
      // The API rate-limits anonymous lookups. Keep the cache and let the next
      // run resume rather than writing a snapshot from a partial title list.
      console.warn(`Title lookup stopped: ${error.message}. Re-run to resume.`);
      await writeFile(CACHE_FILE, JSON.stringify(cache), "utf8");
      return;
    }
    batches += 1;
    if (batches % CACHE_SAVE_EVERY === 0) {
      await writeFile(CACHE_FILE, JSON.stringify(cache), "utf8");
      console.log(
        `  cached ${names.length - missing.length + Math.min(batches * 50, missing.length)} names…`,
      );
    }
    await sleep(650);
  }
  await writeFile(CACHE_FILE, JSON.stringify(cache), "utf8");

  const candidates = located
    .map((spot) => ({ spot, hit: cache[spot.name] }))
    .filter((entry) => entry.hit?.qid);
  const qids = candidates.map((entry) => entry.hit.qid);
  console.log(
    `Exact article titles: ${new Set(qids).size} items for ${candidates.length} spots.`,
  );
  const entities = await resolveEntities(qids);

  const rejected = {
    noTitle: 0,
    coordinate: 0,
    settlement: 0,
    unverified: 0,
    noImage: 0,
    image: 0,
  };
  const chosen = [];
  for (const { spot, hit } of candidates) {
    const entity = entities.get(hit.qid);
    if (!entity || typeof entity.lat !== "number" || typeof entity.lon !== "number") {
      rejected.coordinate += 1;
      continue;
    }
    const distance = haversineKm(
      { lat: spot.lat, lon: spot.lon },
      { lat: entity.lat, lon: entity.lon },
    );
    if (distance > MAX_DISTANCE_KM) {
      rejected.coordinate += 1;
      continue;
    }
    if (entity.types.some((type) => SETTLEMENT_TYPES.has(type))) {
      rejected.settlement += 1;
      continue;
    }
    /* A photograph is shown only on a record that passed the catalogue's
       identity rules. A same-named town, lake or building is not enough. */
    if (!verifiedKeys.has(spot.key)) {
      rejected.unverified += 1;
      continue;
    }
    if (!entity.images.length) {
      rejected.noImage += 1;
      continue;
    }
    chosen.push({ spot, qid: hit.qid, entity, distance });
  }
  console.log(
    `Accepted by coordinate, type and verification: ${chosen.length} (rejected: ${JSON.stringify(rejected)}).`,
  );

  const imageNames = chosen.flatMap(({ entity }) => entity.images.slice(0, 3));
  console.log(`Fetching ${new Set(imageNames).size} Commons files…`);
  const images = await resolveImages(imageNames);

  const photos = [];
  for (const { spot, qid, entity } of chosen) {
    const image = entity.images
      .map((name) => images.get(name))
      .find((value) => value && value.width && value.height);
    if (!image) {
      rejected.image += 1;
      continue;
    }
    const caption = captionFor(spot);
    photos.push({
      slug: spot.key,
      key: spot.key,
      name: spot.name,
      qid,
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

  photos.sort((left, right) => left.slug.localeCompare(right.slug));
  const licences = licenceTable(photos);

  await writeFile(
    SNAPSHOT,
    `${JSON.stringify(
      {
        generatedAt: new Date().toISOString().slice(0, 10),
        source: "Wikimedia Commons",
        endpoint: COMMONS_API,
        resolution: {
          method:
            "verified records only; exact Wikipedia title, coordinate and type checked",
          maxDistanceKm: MAX_DISTANCE_KM,
          rejectedTypes: [...SETTLEMENT_TYPES],
        },
        counts: {
          spots: spots.length,
          mapped: located.length,
          exactTitle: candidates.length,
          withPhoto: photos.length,
          rejected,
        },
        licences,
        records: photos,
      },
      null,
      2,
    )}\n`,
    "utf8",
  );

  await writePhotoShards({
    moduleDir: MODULE_DIR,
    photos,
    shardCount: SHARD_COUNT,
    metaName: "CLIMBING_PHOTOS_META",
    bucketFunctionName: "climbingPhotoBucket",
    loaderFunctionName: "climbingSpotPhotoFor",
    docComment:
      "Photographs for verified climbing pages whose exact article title " +
      "matched a mapped coordinate within two kilometres. Keyed by the OpenBeta spot key.",
    meta: {
      checkedAt: new Date().toISOString().slice(0, 10),
      source: "Wikimedia Commons",
      sourceUrl: "https://commons.wikimedia.org/",
      count: photos.length,
      thumbnailWidth: THUMB_WIDTH,
      bucketCount: SHARD_COUNT,
    },
  });

  console.log(
    `Photos: ${photos.length} of ${spots.length} climbing spots.`,
  );
  console.log(`Rejected: ${JSON.stringify(rejected)}`);
  console.log(`Wrote ${MODULE_DIR} and ${SNAPSHOT}.`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
