#!/usr/bin/env node
/**
 * Sceptical, stratified live check for the activity catalogue.
 *
 * The full audit re-fetches every primary source. This sampler is the second
 * pair of eyes: it selects at least one record for every activity and every
 * continent that has records, fills to a target of 300, follows each stored
 * OSM element link, fetches the element's current tags from the OSM API, and
 * proves that the element still exists, still carries the claimed activity
 * tag, still has the same name, and is not a facility, business, placeholder
 * or non-operational feature.
 *
 * Usage:
 *   node scripts/verify-activity-sample.mjs
 *   node scripts/verify-activity-sample.mjs --target 400 --verbose
 *   node scripts/verify-activity-sample.mjs --per-activity 5   # legacy shape
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { facilityNameReason, malformedNameReason } from "./lib/activity-name-rules.mjs";
import { loadCountryBoundaries } from "./lib/country-cache.mjs";
import { cleanActivityName } from "./lib/poi-evidence.mjs";

const CACHE_DIR = "/tmp/terrane-activity-pois";

const ACTIVITIES = [
  "whitewater",
  "kayaking",
  "canoeing",
  "rafting",
  "stand-up-paddleboarding",
  "tubing",
  "surfing",
  "scuba-diving",
  "freediving",
  "snorkeling",
  "open-water-swimming",
  "canyoning",
  "hiking",
  "trekking",
  "backpacking",
  "scrambling",
  "mountaineering",
  "trail-running",
  "alpine-skiing",
  "backcountry-skiing",
  "snowboarding",
  "ski-touring",
  "cross-country-skiing",
  "snowshoeing",
  "horse-riding",
  "mountain-biking",
  "bikepacking",
  "cycling",
  "road-cycling",
  "gravel-cycling",
  "via-ferrata",
  "paragliding",
  "hang-gliding",
];
const OSM_TAG = {
  "via-ferrata": (tags) => tags.highway === "via_ferrata",
  whitewater: (tags) =>
    tags.waterway === "rapids" ||
    /^(?:[1-6](?:[+-])?|~|x|yes|true|rapids?|whitewater)$/i.test(
      String(tags.whitewater ?? "").trim(),
    ),
  kayaking: (tags) => tags.route === "canoe",
  canoeing: (tags) => tags.route === "canoe",
  rafting: (tags) => tags.sport === "rafting",
  "stand-up-paddleboarding": (tags) => tags.sport === "stand_up_paddling",
  canyoning: (tags) => tags.sport === "canyoning",
  freediving: (tags) => tags.sport === "freediving" || tags.sport === "free_diving",
  snorkeling: (tags) => tags.sport === "snorkeling" || tags.sport === "snorkelling",
  "open-water-swimming": (tags) => tags.leisure === "swimming_area",
  "trail-running": (tags) => tags.route === "running",
  scrambling: (tags) =>
    (tags.route === "foot" || tags.route === "hiking") &&
    tags.sac_scale === "alpine_hiking",
  mountaineering: (tags) =>
    (tags.route === "foot" || tags.route === "hiking") &&
    /^(?:demanding_alpine_hiking|difficult_alpine_hiking)$/.test(tags.sac_scale ?? ""),
  trekking: (tags) =>
    (tags.route === "foot" || tags.route === "hiking") && tags.network === "iwn",
  paragliding: (tags) =>
    tags.sport === "paragliding" ||
    (tags.sport === "free_flying" && tags["free_flying:site"] === "takeoff"),
  "hang-gliding": (tags) => tags.sport === "hang_gliding",
  "backcountry-skiing": (tags) => tags["piste:type"] === "backcountry",
  "road-cycling": (tags) =>
    tags.route === "bicycle" &&
    /^(?:asphalt|paved|concrete|concrete:lanes|concrete:plates|chipseal|sealed|cobblestone|sett)$/.test(tags.surface ?? ""),
  "gravel-cycling": (tags) =>
    tags.route === "bicycle" &&
    /^(?:gravel|fine_gravel|compacted|unpaved|dirt|earth|ground|grass|pebblestone)$/.test(tags.surface ?? ""),
  surfing: (tags) => tags.sport === "surfing",
  "scuba-diving": (tags) => tags.sport === "scuba_diving",
  hiking: (tags) => tags.route === "foot" || tags.route === "hiking",
  backpacking: (tags) => tags.route === "foot" || tags.route === "hiking",
  snowshoeing: (tags) => tags.route === "snowshoe",
  sledding: (tags) => tags["piste:type"] === "sled",
  "alpine-skiing": (tags) => tags["piste:type"] === "downhill",
  snowboarding: (tags) => tags["piste:type"] === "snow_park",
  "ski-touring": (tags) => tags["piste:type"] === "skitour" || tags.route === "ski",
  "cross-country-skiing": (tags) => tags["piste:type"] === "nordic",
  "horse-riding": (tags) => tags.route === "horse",
  "mountain-biking": (tags) => tags.route === "mtb",
  cycling: (tags) => tags.route === "bicycle",
  bikepacking: (tags) =>
    (tags.route === "bicycle" || tags.route === "mtb") &&
    /\bbikepacking\b/i.test(tags.name ?? ""),
  tubing: (tags) => tags.sport === "tubing",
};
const NON_OPERATIONAL = [
  "proposed",
  "construction",
  "abandoned",
  "disused",
  "razed",
  "demolished",
  "removed",
];
const COUNTRY_ALIASES = {
  "United States of America": "United States",
  "Russian Federation": "Russia",
  "Republic of Serbia": "Serbia",
  "United Republic of Tanzania": "Tanzania",
  "Democratic Republic of the Congo": "DR Congo",
  "Dem. Rep. Congo": "DR Congo",
  "Republic of the Congo": "Congo",
  "Côte d'Ivoire": "Ivory Coast",
  eSwatini: "Eswatini",
  Czechia: "Czechia",
  "Czech Republic": "Czechia",
  "People's Republic of China": "China",
  "Hong Kong S.A.R.": "China",
  "Puerto Rico": "United States",
  "Bosnia and Herzegovina": "Bosnia and Herzegovina",
  "North Macedonia": "North Macedonia",
};

const args = process.argv.slice(2);
const verbose = args.includes("--verbose");
const targetIndex = args.indexOf("--target");
const perActivityIndex = args.indexOf("--per-activity");
const requestedTarget = targetIndex >= 0 ? Number(args[targetIndex + 1]) : 300;
/* 300 is the normal sample. A single record is allowed so CI can exercise the
   live cold-cache path without hammering the OSM API on every push. */
const target = Math.max(1, Number.isFinite(requestedTarget) ? requestedTarget : 300);
const perActivity = perActivityIndex >= 0
  ? Math.max(1, Number(args[perActivityIndex + 1]) || 2)
  : null;
const UA = "TerraneCuration/1.0 (activity stratified sample; contact: local)";

function normalize(value) {
  return String(value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function countryName(value) {
  return COUNTRY_ALIASES[value] || String(value ?? "").trim();
}

function decodeXml(value) {
  return value
    .replaceAll("&quot;", '"')
    .replaceAll("&apos;", "'")
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&amp;", "&");
}

function tagsForElement(xml, type, id) {
  const match = new RegExp(
    `<${type} id="${id}"[^>]*>([\\s\\S]*?)<\\/${type}>`,
  ).exec(xml);
  if (!match) return null;
  const tags = {};
  for (const tag of match[1].matchAll(/<tag k="([^"]+)" v="([^"]*)"\/>/g)) {
    tags[decodeXml(tag[1])] = decodeXml(tag[2]);
  }
  return tags;
}

function osmApiUrl(url) {
  const match =
    /^https:\/\/www\.openstreetmap\.org\/(node|way|relation)\/(\d+)$/.exec(
      url ?? "",
    );
  if (!match) return null;
  return {
    type: match[1],
    id: match[2],
    api: `https://api.openstreetmap.org/api/0.6/${match[1]}/${match[2]}`,
  };
}

async function fetchText(url, options = {}) {
  const response = await fetch(url, {
    redirect: "follow",
    headers: { "User-Agent": UA, Accept: options.accept ?? "*/*" },
    signal: AbortSignal.timeout(30000),
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.text();
}

async function loadContinents() {
  const geo = await loadCountryBoundaries({ cacheDir: CACHE_DIR, userAgent: UA });
  const map = new Map();
  for (const feature of geo.features ?? []) {
    const admin = feature.properties?.ADMIN || feature.properties?.name;
    const continent = feature.properties?.CONTINENT || "Other";
    if (admin) {
      map.set(countryName(admin), continent);
      map.set(String(admin), continent);
    }
  }
  return map;
}

function validateTags(place, tags, activity) {
  const issues = [];
  if (!OSM_TAG[activity]?.(tags)) {
    issues.push(`element does not carry ${activity} tags (${JSON.stringify(tags)})`);
  }
  if (
    normalize(cleanActivityName(tags.name)) !==
    normalize(cleanActivityName(place.name))
  ) {
    issues.push(`name mismatch (record “${place.name}”, OSM “${tags.name ?? "none"}”)`);
  }
  const malformed =
    malformedNameReason(place.name) || malformedNameReason(tags.name ?? "");
  if (malformed) issues.push(`malformed name: ${malformed}`);
  const facility =
    facilityNameReason(place.name) || facilityNameReason(tags.name ?? "");
  if (facility) issues.push(`facility name: ${facility}`);
  for (const key of NON_OPERATIONAL) {
    if (tags[key] && !/^(no|false)$/i.test(tags[key])) {
      issues.push(`non-operational tag ${key}=${tags[key]}`);
    }
  }
  if (tags.highway === "construction" || tags.route === "construction") {
    issues.push("construction route");
  }
  if (tags.building || tags.shop || tags.office) {
    issues.push("facility/indoor element");
  }
  if (
    /^(restaurant|cafe|bar|pub|fast_food|food_court|parking|school|college|university|hotel|motel|hostel|guest_house|hospital|clinic|pharmacy|bank|atm|fuel|car_rental|boat_rental|bicycle_rental)$/.test(
      tags.amenity ?? "",
    )
  ) {
    issues.push(`facility amenity=${tags.amenity}`);
  }
  if (
    /^(hotel|motel|hostel|guest_house|apartment|camp_site|caravan_site|resort|museum|zoo|theme_park|information)$/.test(
      tags.tourism ?? "",
    )
  ) {
    issues.push(`facility tourism=${tags.tourism}`);
  }
  if (/^(marina|slipway|water_park|sports_centre|horse_riding)$/.test(tags.leisure ?? "")) {
    issues.push(`facility leisure=${tags.leisure}`);
  }
  if (tags.man_made === "water_tower" || tags.waterway === "slipway") {
    issues.push(`facility ${tags.man_made ?? tags.waterway}`);
  }
  if (/^(no|private)$/i.test(String(tags.access ?? ""))) {
    issues.push(`access=${tags.access}`);
  }
  return issues;
}

function continentOf(country) {
  for (const part of String(country ?? "").split(/\s*\/\s*/)) {
    const continent = continents.get(countryName(part));
    if (continent) return continent;
  }
  return "Other";
}

const curated = JSON.parse(readFileSync("data/activity-places.json", "utf8"));
const generated = JSON.parse(readFileSync("data/activity-osm-places.json", "utf8"));
const places = [...(curated.places ?? []), ...(generated.places ?? [])];
const continents = await loadContinents();

const candidates = places
  .filter(
    (place) =>
      place.activities?.length &&
      place.sources?.[0]?.kind === "map" &&
      osmApiUrl(place.sources[0].url ?? ""),
  )
  .flatMap((place) =>
    place.activities.map((activity) => ({
      place,
      activity,
      continent: continentOf(place.country),
      parsed: osmApiUrl(place.sources[0].url),
    })),
  )
  .sort(
    (left, right) =>
      left.place.slug.localeCompare(right.place.slug) ||
      left.activity.localeCompare(right.activity),
  );

if (!candidates.length) {
  console.error("No OSM-primary activity records to sample.");
  process.exit(1);
}

/* Build one bucket per activity and continent. Every non-empty bucket gets at
   least one record, then two, then the remaining target is filled round-robin.
   This makes the sample cover small categories and thin regions instead of
   letting US horse routes dominate. */
const buckets = new Map();
for (const candidate of candidates) {
  const key = `${candidate.activity}|${candidate.continent}`;
  const list = buckets.get(key) ?? [];
  list.push(candidate);
  buckets.set(key, list);
}
const bucketList = [...buckets.entries()]
  .map(([key, list]) => ({ key, list }))
  .sort((left, right) => left.key.localeCompare(right.key));

const selected = [];
const selectedKeys = new Set();
const keyOf = (candidate) => `${candidate.place.slug}|${candidate.activity}`;
const perBucket = new Map();
const limitFor = (key) => {
  const bucket = bucketList.find((entry) => entry.key === key);
  return perActivity ?? (bucket?.list.length ?? 0);
};

function takeFromBucket(bucket, count) {
  let taken = 0;
  for (const candidate of bucket.list) {
    if (taken >= count) break;
    if (selectedKeys.has(keyOf(candidate))) continue;
    selected.push(candidate);
    selectedKeys.add(keyOf(candidate));
    taken += 1;
  }
  perBucket.set(bucket.key, (perBucket.get(bucket.key) ?? 0) + taken);
  return taken;
}

const minimumPerBucket = perActivity ?? 1;
for (const bucket of bucketList) {
  takeFromBucket(bucket, Math.min(minimumPerBucket, limitFor(bucket.key)));
}
if (perActivity === null) {
  let round = 2;
  while (selected.length < target && round <= 12) {
    let added = 0;
    for (const bucket of bucketList) {
      if (selected.length >= target) break;
      if ((perBucket.get(bucket.key) ?? 0) >= round) continue;
      added += takeFromBucket(bucket, 1);
    }
    if (!added) break;
    round += 1;
  }
}

/* Prefer countries that are not yet represented in the same activity, but keep
   the deterministic slug order inside each bucket. */
if (selected.length < target) {
  for (const candidate of candidates) {
    if (selected.length >= target) break;
    if (selectedKeys.has(keyOf(candidate))) continue;
    const already = selected.some(
      (entry) =>
        entry.activity === candidate.activity && entry.place.country === candidate.place.country,
    );
    if (already) continue;
    selected.push(candidate);
    selectedKeys.add(keyOf(candidate));
  }
}
if (selected.length < target) {
  for (const candidate of candidates) {
    if (selected.length >= target) break;
    if (selectedKeys.has(keyOf(candidate))) continue;
    selected.push(candidate);
    selectedKeys.add(keyOf(candidate));
  }
}

/* `--target` is an upper bound. The per-bucket pass fills coverage first, so a
   small target (the CI cold-cache check uses 1) does not fan out to every
   bucket and hammer the OSM API. `--per-activity` keeps its explicit shape. */
if (perActivity === null && selected.length > target) {
  selected.length = target;
}

selected.sort(
  (left, right) =>
    left.place.slug.localeCompare(right.place.slug) ||
    left.activity.localeCompare(right.activity),
);

const issues = [];
const verified = [];
for (const candidate of selected) {
  const { place, activity, continent, parsed } = candidate;
  let tags;
  try {
    tags = tagsForElement(
      await fetchText(parsed.api, { accept: "application/xml" }),
      parsed.type,
      parsed.id,
    );
  } catch (error) {
    issues.push(`${place.slug}: OSM source failed (${error.message})`);
    continue;
  }
  if (!tags) {
    issues.push(`${place.slug}: OSM element not found (${parsed.type}/${parsed.id})`);
    continue;
  }
  const tagIssues = validateTags(place, tags, activity);
  if (tagIssues.length) {
    for (const issue of tagIssues) issues.push(`${place.slug}: ${issue}`);
  } else {
    verified.push({ place, activity, continent, tags, api: parsed.api });
    if (verbose) {
      console.log(
        `PASS ${activity.padEnd(15)} ${continent.padEnd(14)} ${place.name} (${place.country}) ${parsed.type}/${parsed.id}`,
      );
    }
  }
  await new Promise((resolve) => setTimeout(resolve, 150));
}

const activityCoverage = Object.fromEntries(
  ACTIVITIES.map((activity) => [
    activity,
    {
      sampled: selected.filter((entry) => entry.activity === activity).length,
      passed: verified.filter((entry) => entry.activity === activity).length,
    },
  ]),
);
const continentCoverage = Object.fromEntries(
  [...new Set(selected.map((entry) => entry.continent))]
    .sort()
    .map((continent) => [
      continent,
      selected.filter((entry) => entry.continent === continent).length,
    ]),
);

console.log(
  `\nSampled ${selected.length} live OSM records across ${new Set(selected.map((entry) => entry.activity)).size} activities, ${new Set(selected.map((entry) => entry.place.country)).size} countries and ${new Set(selected.map((entry) => entry.continent)).size} continents; ${verified.length} passed and ${issues.length} issue(s) found.`,
);
console.log("Activities:", JSON.stringify(activityCoverage));
console.log("Continents:", JSON.stringify(continentCoverage));
if (issues.length) {
  for (const issue of issues) console.error(`FAIL ${issue}`);
  process.exitCode = 1;
}
