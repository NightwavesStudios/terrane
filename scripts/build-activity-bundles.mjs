#!/usr/bin/env node
/**
 * Build the client-facing activity bundles.
 *
 * The canonical data stays in data/activity-places.json and
 * data/activity-osm-places.json for curation and the source audit. The client
 * must not import either 13 MB file: it gets one combined bundle per category
 * under public/data/activity, plus a small metadata file and a slug index.
 *
 * Run after changing either canonical file, or automatically at the end of
 * `npm run sync:activity-pois`.
 */
import {
  existsSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
  renameSync,
  rmSync,
} from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { ADVENTURE_PROJECTS_SOURCES } from "./lib/adventure-projects.mjs";
import { buildActivityLinks } from "./lib/activity-links.mjs";
import { activitySummary } from "./lib/activity-copy.mjs";
import {
  activityVerdict,
  cleanActivityName,
} from "./lib/poi-evidence.mjs";

const CURATED_FILE = "data/activity-places.json";
const GENERATED_FILE = "data/activity-osm-places.json";
const ADVENTURE_FILE = "data/activity-adventure-projects.json";
const OUTPUT_DIR = path.join("public", "data", "activity");
const META_FILE = path.join("data", "activity-meta.json");
/* The eight main categories are the map/toggle units. Existing activity ids
   are preserved in the records; only the category bundle they belong to
   changes. Whitewater stays a kayaking subtype, alpine skiing folds into
   skiing, and horse riding folds into horseback riding. */
const GROUP_IDS = [
  "climbing",
  "mountains-trails",
  "caving",
  "paddling",
  "water",
  "cycling-riding",
  "snow-ice",
  "air",
];
/* Second-level chunks: four stable slug-hash buckets per category. The
   category remains the L1 unit; opening one category fetches these in
   parallel, and a detail route fetches only the bucket its slug hashes to.
   Four is intentionally a small increase over one whole-category file. */
export const ACTIVITY_CHUNK_COUNT = 4;

/** Stable FNV-1a bucket. Mirrored in src/data/activityPlaces.ts. */
export function activityChunkForSlug(slug) {
  let hash = 2166136261;
  for (let index = 0; index < slug.length; index += 1) {
    hash ^= slug.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0) % ACTIVITY_CHUNK_COUNT;
}
const GROUP_OF = {
  kayaking: "paddling",
  canoeing: "paddling",
  whitewater: "paddling",
  rafting: "paddling",
  "stand-up-paddleboarding": "paddling",
  tubing: "paddling",
  surfing: "water",
  "scuba-diving": "water",
  canyoning: "water",
  freediving: "water",
  snorkeling: "water",
  "open-water-swimming": "water",
  hiking: "mountains-trails",
  trekking: "mountains-trails",
  backpacking: "mountains-trails",
  scrambling: "mountains-trails",
  mountaineering: "mountains-trails",
  "trail-running": "mountains-trails",
  "alpine-skiing": "snow-ice",
  "backcountry-skiing": "snow-ice",
  snowboarding: "snow-ice",
  "ski-touring": "snow-ice",
  "cross-country-skiing": "snow-ice",
  snowshoeing: "snow-ice",
  sledding: "snow-ice",
  "horse-riding": "cycling-riding",
  "mountain-biking": "cycling-riding",
  bikepacking: "cycling-riding",
  cycling: "cycling-riding",
  "road-cycling": "cycling-riding",
  "gravel-cycling": "cycling-riding",
  "via-ferrata": "climbing",
  paragliding: "air",
  "hang-gliding": "air",
};

export function buildActivityBundles({ doabilityGate = null } = {}) {
  const curated = JSON.parse(readFileSync(CURATED_FILE, "utf8"));
  const generated = JSON.parse(readFileSync(GENERATED_FILE, "utf8"));
  const adventure = existsSync(ADVENTURE_FILE)
    ? JSON.parse(readFileSync(ADVENTURE_FILE, "utf8"))
    : { places: [] };
  const curatedPlaces = Array.isArray(curated.places) ? curated.places : [];
  const generatedPlaces = Array.isArray(generated.places) ? generated.places : [];
  const adventurePlaces = Array.isArray(adventure.places)
    ? adventure.places
    : [];
  /* Curated records win identity collisions, then the named Adventure
     Projects records, then the generated OpenStreetMap layer. */
  const sourcePlaces = [...curatedPlaces, ...adventurePlaces, ...generatedPlaces];

  function groupFor(place) {
    const primary = place.activities?.[0];
    return GROUP_OF[primary] ?? "mountains-trails";
  }

  const LOCATION_QUALIFIER =
    /\b(?:river|lake|see|reservoir|creek|falls|beach|bay|harbor|harbour|island|valley|gorge|canyon|park|forest|mountain|peak|range|glacier|fjord|sound|strait|peninsula|coast)\b/i;

  function normalizeIdentity(value) {
    return String(value ?? "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/['’]/g, "")
      .replace(/[^\p{L}\p{N}]+/gu, " ")
      .trim();
  }

  function nameParts(value) {
    const raw = String(value ?? "").replace(/\s+/g, " ").trim();
    const match = raw.match(/^(.*?)\s*\(([^)]*)\)\s*$/);
    return {
      base: normalizeIdentity(match ? match[1] : raw),
      qualifier: match ? normalizeIdentity(match[2]) : "",
    };
  }

  function distanceKm(left, right) {
    const radians = (value) => (value * Math.PI) / 180;
    const dLat = radians(right.lat - left.lat);
    const dLon = radians(right.lon - left.lon);
    const a =
      Math.sin(dLat / 2) ** 2 +
      Math.cos(radians(left.lat)) *
        Math.cos(radians(right.lat)) *
        Math.sin(dLon / 2) ** 2;
    return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }

  /** Same identity, not merely a nearby feature with a shared activity. */
  function isAliasDuplicate(left, right) {
    if (normalizeIdentity(left.country) !== normalizeIdentity(right.country)) {
      return false;
    }
    const shared = (left.activities ?? []).some((activity) =>
      (right.activities ?? []).includes(activity),
    );
    if (!shared) return false;
    const distance = distanceKm(left, right);
    if (distance > 2) return false;
    if (normalizeIdentity(left.name) === normalizeIdentity(right.name)) {
      return true;
    }
    const a = nameParts(left.name);
    const b = nameParts(right.name);
    if (!a.base || a.base !== b.base) return false;
    if (Boolean(a.qualifier) === Boolean(b.qualifier)) return false;
    const qualified = a.qualifier ? a : b;
    return LOCATION_QUALIFIER.test(qualified.qualifier);
  }

  /* The published set is regenerated from evidence, never hand-edited. A
     quarantined record is dropped before it can reach a bundle, index or
     search payload; its verdict stays in the catalogue report. */
  const evaluated = sourcePlaces.map((place) => {
    place.name = cleanActivityName(place.name);
    return { place, verdict: activityVerdict(place) };
  });
  let published = evaluated.filter(
    (entry) => entry.verdict.status === "published",
  );
  const quarantined = evaluated.filter(
    (entry) => entry.verdict.status === "quarantined",
  );

  /* One identity, one record. Curated records come first in `published`, so
     they win an alias collision; a generated duplicate is retained only in
     the audit quarantine list, never in a bundle, index or search payload. */
  const canonical = [];
  const identityIndex = new Map();
  for (const entry of published) {
    const place = entry.place;
    const country = normalizeIdentity(place.country);
    const name = normalizeIdentity(place.name);
    const base = nameParts(place.name).base;
    const keys = new Set();
    for (const activity of place.activities ?? []) {
      keys.add(`${country}|${name}|${activity}`);
      if (base) keys.add(`${country}|${base}|${activity}`);
    }
    const duplicate = [...keys]
      .flatMap((key) => identityIndex.get(key) ?? [])
      .find((candidate) => isAliasDuplicate(candidate.place, place));
    if (duplicate) {
      quarantined.push({
        place,
        verdict: {
          status: "quarantined",
          reason: `duplicate_identity:${duplicate.place.slug}`,
          evidence: null,
        },
      });
    } else {
      canonical.push(entry);
      for (const key of keys) {
        const list = identityIndex.get(key) ?? [];
        list.push(entry);
        identityIndex.set(key, list);
      }
    }
  }
  published = canonical;
  const gateSet =
    doabilityGate instanceof Set ? doabilityGate : null;
  const prunedByDoability = gateSet
    ? published.filter(({ place }) => !gateSet.has(place.slug))
    : [];
  if (gateSet) {
    published = published.filter(({ place }) => gateSet.has(place.slug));
  }
  const allPlaces = published.map((entry) => entry.place);
  const curatedSlugs = new Set(curatedPlaces.map((place) => place.slug));
  const checkedAt = [curated.checkedAt, generated.checkedAt, adventure.checkedAt]
    .filter((value) => typeof value === "string" && value)
    .sort()
    .at(-1);

  for (const { place, verdict } of published) {
    if (place.editorial === true) {
      /* The source record carries explicit human-written copy. Do not
         overwrite it, and keep the page's editorial badge honest. */
      place.editorial = true;
    } else {
      /* Imported and template-generated rows get a factual place orientation,
         not the old mapping sentence. The page labels it as a source note. */
      delete place.editorial;
      place.summary = activitySummary(
        place.activities?.[0],
        place.region,
        place.country,
      );
    }
    place.verification = {
      /* "Verified" is reserved for independent evidence: a named reference,
         encyclopaedia, specialist or official source. An OpenStreetMap tag,
         route or structure proves the activity is mapped, not that an
         independent reviewer confirmed the place, so it is source-tagged. */
      status: ["reference_source", "official_source"].includes(
        verdict.evidence.method,
      )
        ? "independent"
        : "source-tagged",
      method: verdict.evidence.method,
      reason: verdict.reason,
      source: verdict.evidence.sourceLabel,
      sourceUrl: verdict.evidence.sourceUrl,
      checkedAt,
    };
    place.links = buildActivityLinks(place);
  }

  const groups = Object.fromEntries(GROUP_IDS.map((id) => [id, []]));
  const index = {};
  for (const place of allPlaces) {
    const group = groupFor(place);
    groups[group].push(place);
    index[place.slug] = group;
  }

  mkdirSync(OUTPUT_DIR, { recursive: true });

  for (const [group, places] of Object.entries(groups)) {
    // Curated first, then name: the category page uses the same order, and the
    // payload stays deterministic between syncs.
    places.sort((left, right) => {
      const curatedOrder =
        Number(curatedSlugs.has(right.slug)) -
        Number(curatedSlugs.has(left.slug));
      return curatedOrder || left.name.localeCompare(right.name);
    });

    const groupDir = path.join(OUTPUT_DIR, group);
    const mapDir = path.join(OUTPUT_DIR, "map", group);
    rmSync(groupDir, { recursive: true, force: true });
    rmSync(mapDir, { recursive: true, force: true });
    rmSync(path.join(OUTPUT_DIR, `${group}.json`), { force: true });
    mkdirSync(groupDir, { recursive: true });
    mkdirSync(mapDir, { recursive: true });

    const chunks = Array.from({ length: ACTIVITY_CHUNK_COUNT }, () => []);
    const mapChunks = Array.from({ length: ACTIVITY_CHUNK_COUNT }, () => []);
    for (const place of places) {
      const chunk = activityChunkForSlug(place.slug);
      chunks[chunk].push(place);
      /* The globe needs identity, position and activity, not sources, access
         notes or links. This compact L2 payload keeps Explore out of the full
         detail bundles. */
      mapChunks[chunk].push({
        s: place.slug,
        n: place.name,
        c: place.country,
        r: place.region,
        a: place.activities ?? [],
        lat: place.lat,
        lon: place.lon,
      });
    }

    for (let chunk = 0; chunk < ACTIVITY_CHUNK_COUNT; chunk += 1) {
      writeFileSync(
        path.join(groupDir, `${chunk}.json`),
        JSON.stringify({ version: 2, checkedAt, places: chunks[chunk] }),
      );
      writeFileSync(
        path.join(mapDir, `${chunk}.json`),
        JSON.stringify({ version: 2, checkedAt, places: mapChunks[chunk] }),
      );
    }
}

const indexTarget = path.join(OUTPUT_DIR, "index.json");
const indexTmp = `${indexTarget}.tmp`;
writeFileSync(indexTmp, JSON.stringify({ version: 1, groups: index }));
renameSync(indexTmp, indexTarget);

/* A compact cross-category index powers Discover. One record is a few dozen
   bytes; the detail bundles stay the authority and are still loaded lazily. */
  const search = allPlaces
    .map((place) => ({
      s: place.slug,
      n: place.name,
      c: place.country,
      r: place.region,
      g: groupFor(place),
      a: place.activities ?? [],
      lat: place.lat,
      lon: place.lon,
      k: curatedSlugs.has(place.slug) ? 1 : 0,
    }))
    .sort((left, right) => right.k - left.k || left.n.localeCompare(right.n));
  const searchTarget = path.join(OUTPUT_DIR, "search.json");
  const searchTmp = `${searchTarget}.tmp`;
  writeFileSync(searchTmp, JSON.stringify({ version: 1, places: search }));
  renameSync(searchTmp, searchTarget);

  const activities = Object.fromEntries(
    Object.keys(GROUP_OF).map((activity) => [activity, 0]),
  );
  const primaryActivities = Object.fromEntries(
    Object.keys(GROUP_OF).map((activity) => [activity, 0]),
  );
  const groupCounts = Object.fromEntries(
    GROUP_IDS.map((id) => [id, groups[id].length]),
  );
  const groupActivityCounts = Object.fromEntries(
    GROUP_IDS.map((id) => [
      id,
      Object.fromEntries(Object.keys(GROUP_OF).map((activity) => [activity, 0])),
    ]),
  );
  const curatedSlugsByGroup = Object.fromEntries(
    GROUP_IDS.map((id) => [id, []]),
  );
  for (const place of curatedPlaces) {
    if (index[place.slug]) {
      curatedSlugsByGroup[groupFor(place)].push(place.slug);
    }
  }
  for (const place of allPlaces) {
    const group = groupFor(place);
    for (const activity of place.activities ?? []) {
      if (activity in activities) activities[activity] += 1;
      if (activity in groupActivityCounts[group]) {
        groupActivityCounts[group][activity] += 1;
      }
    }
    if (place.activities?.[0] in primaryActivities) {
      primaryActivities[place.activities[0]] += 1;
    }
  }

  const adventureProjectCounts = Object.fromEntries(
    ADVENTURE_PROJECTS_SOURCES.map((source) => [source.id, 0]),
  );
  for (const place of allPlaces) {
    const sourceId = place.adventureProjects?.source;
    if (sourceId in adventureProjectCounts) adventureProjectCounts[sourceId] += 1;
  }

  const meta = {
    version: 1,
    checkedAt,
    count: allPlaces.length,
    curatedCount: allPlaces.filter((place) => curatedSlugs.has(place.slug)).length,
    generatedCount: allPlaces.filter((place) => !curatedSlugs.has(place.slug))
      .length,
    quarantinedCount: quarantined.length,
    doabilityPrunedCount: prunedByDoability.length,
    countries: new Set(
      allPlaces.flatMap((place) =>
        String(place.country)
          .split(/\s*\/\s*/)
          .map((name) => name.trim())
          .filter(Boolean),
      ),
    ).size,
    activityCount: Object.keys(activities).length,
    groupCounts,
    groupActivityCounts,
    activityCounts: activities,
    primaryActivityCounts: primaryActivities,
    curatedSlugsByGroup,
    adventureProjectCounts,
  };
  const metaTmp = `${META_FILE}.tmp`;
  writeFileSync(metaTmp, `${JSON.stringify(meta, null, 2)}\n`);
  renameSync(metaTmp, META_FILE);

  console.log(
    `Wrote ${GROUP_IDS.length} activity categories (${allPlaces.length} places) in ${ACTIVITY_CHUNK_COUNT} L2 chunks each, plus compact map chunks, to ${OUTPUT_DIR}.`,
  );
  for (const id of GROUP_IDS) {
    console.log(`  ${id}: ${groupCounts[id].toLocaleString("en-US")}`);
  }
  if (quarantined.length) {
    console.log(
      `  Quarantined ${quarantined.length.toLocaleString("en-US")} activity record(s):`,
    );
    for (const { place, verdict } of quarantined) {
      console.log(`    ${place.slug}: ${verdict.reason}`);
    }
  }

  return {
    allPlaces,
    curatedPlaces,
    generatedPlaces,
    published,
    quarantined,
    prunedByDoability,
    meta,
    checkedAt,
  };
}

const isMain =
  process.argv[1] &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;
if (isMain) buildActivityBundles();
