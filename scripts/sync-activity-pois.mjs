#!/usr/bin/env node
/**
 * Build the sourced, map-ready activity POI expansion.
 *
 * Sources:
 * - OpenStreetMap activity features and route relations, queried through
 *   Overpass. Every accepted record keeps its OSM element URL as its primary
 *   source, so the weekly activity audit can re-fetch and re-check the tag.
 * - Natural Earth 1:50m country and 1:10m admin-1 boundaries, used only to
 *   assign country and region labels. Natural Earth is public domain.
 *
 * The output is a separate file from data/activity-places.json. Hand-reviewed
 * records remain authoritative; generated records are skipped when their name
 * and country already exist in the curated file.
 *
 * Output:
 *   data/activity-osm-places.json
 *   data/activity-meta.json
 *   public/data/activity/<group>/<0-3>.json and map/<group>/<0-3>.json
 *   artifacts/activity-osm-report.json
 */
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { activitySummary } from "./lib/activity-copy.mjs";
import { facilityNameReason, malformedNameReason } from "./lib/activity-name-rules.mjs";
import {
  importSkiRuns,
  SKI_ACTIVITY_IDS,
  SKI_SOURCE_IDS,
} from "./lib/openski-runs.mjs";
import { slugify } from "./lib/slugify.mjs";
import { mkdirSync, readFileSync, renameSync, writeFileSync, existsSync } from "node:fs";
import path from "node:path";

const DATA_FILE = "data/activity-places.json";
const OUTPUT_FILE = "data/activity-osm-places.json";
const REPORT_FILE = path.join("artifacts", "activity-osm-report.json");
const CACHE_DIR = path.join("/tmp", "terrane-activity-pois");
const TODAY = new Date().toISOString().slice(0, 10);
const OVERPASS_ENDPOINTS = [
  "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
  "https://overpass-api.de/api/interpreter",
  "https://overpass.kumi.systems/api/interpreter",
];
const COUNTRY_BOUNDARIES =
  "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_50m_admin_0_countries.geojson";
const ADMIN1_BOUNDARIES =
  "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_10m_admin_1_states_provinces.geojson";

const ACTIVITY_ORDER = [
  "via-ferrata",
  "scrambling",
  "mountaineering",
  "canyoning",
  "paragliding",
  "hang-gliding",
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
  "trekking",
  "hiking",
  "backpacking",
  "trail-running",
  "alpine-skiing",
  "backcountry-skiing",
  "snowboarding",
  "ski-touring",
  "cross-country-skiing",
  "snowshoeing",
  "sledding",
  "horse-riding",
  "bikepacking",
  "road-cycling",
  "gravel-cycling",
  "cycling",
  "mountain-biking",
];

/* Every query names an activity the OSM element or relation itself encodes.
   A free-flying node counts only when it is a takeoff (not a landing field or
   a training slope), and a swimming area is open water rather than a pool. */
const SOURCES = [
  { id: "via-ferrata", activity: "via-ferrata", query: 'nwr["highway"="via_ferrata"]["name"];' },
  { id: "whitewater", activity: "whitewater", query: 'nwr["whitewater"]["name"];' },
  { id: "rapids", activity: "whitewater", query: 'nwr["waterway"="rapids"]["name"];' },
  { id: "surfing", activity: "surfing", query: 'nwr["sport"="surfing"]["name"];' },
  { id: "scuba-diving", activity: "scuba-diving", query: 'nwr["sport"="scuba_diving"]["name"];' },
  { id: "canoe", activity: "canoeing", query: 'relation["route"="canoe"]["name"];' },
  { id: "hiking", activity: "hiking", query: 'relation["route"="foot"]["network"~"^(iwn|nwn)$"]["name"];' },
  { id: "cycling", activity: "cycling", query: 'relation["route"="bicycle"]["network"~"^(icn|ncn)$"]["name"];' },
  { id: "cycling-gravel", activity: "gravel-cycling", query: 'relation["route"="bicycle"]["surface"~"^(gravel|fine_gravel|compacted|unpaved|dirt|ground|pebblestone)$"]["name"];' },
  { id: "mountain-biking", activity: "mountain-biking", query: 'relation["route"="mtb"]["network"~"^(iwn|nwn|icn|ncn|rcn|rwn)$"]["name"];' },
  { id: "snowshoeing", activity: "snowshoeing", query: 'relation["route"="snowshoe"]["name"];' },
  { id: "sledding", activity: "sledding", query: 'nwr["piste:type"="sled"]["name"];' },
  { id: "horse-riding", activity: "horse-riding", query: 'relation["route"="horse"]["name"];' },
  { id: "tubing", activity: "tubing", query: 'nwr["sport"="tubing"]["name"];' },

  /* Air: a free-flying takeoff is the launch site itself; landing fields and
     training slopes are deliberately excluded. */
  { id: "paragliding", activity: "paragliding", query: 'nwr["sport"="paragliding"]["name"];' },
  { id: "free-flying-takeoff", activity: "paragliding", query: 'node["sport"="free_flying"]["free_flying:site"="takeoff"]["name"];' },
  { id: "hang-gliding", activity: "hang-gliding", query: 'nwr["sport"="hang_gliding"]["name"];' },

  /* Water sports with a direct activity tag. */
  { id: "canyoning", activity: "canyoning", query: 'nwr["sport"="canyoning"]["name"];' },
  { id: "freediving", activity: "freediving", query: 'nwr["sport"~"^(freediving|free_diving)$"]["name"];' },
  { id: "snorkeling", activity: "snorkeling", query: 'nwr["sport"~"^(snorkeling|snorkelling)$"]["name"];' },
  { id: "open-water-swimming", activity: "open-water-swimming", query: 'nwr["leisure"="swimming_area"]["name"];' },

  /* Paddling: rafting and SUP have their own tags; canoe routes are no longer
     folded into kayaking now that both disciplines have data. */
  { id: "rafting", activity: "rafting", query: 'nwr["sport"="rafting"]["name"];' },
  { id: "sup", activity: "stand-up-paddleboarding", query: 'nwr["sport"="stand_up_paddling"]["name"];' },

  /* Mountains & Trails: running routes and the alpine grades of the Swiss
     hiking scale. T5 is scrambling; T6 is glacier-grade mountaineering. */
  { id: "trail-running", activity: "trail-running", query: 'relation["route"="running"]["name"];' },
  { id: "scrambling", activity: "scrambling", query: 'relation["route"~"^(foot|hiking)$"]["sac_scale"="alpine_hiking"]["name"];' },
  { id: "mountaineering", activity: "mountaineering", query: 'relation["route"~"^(foot|hiking)$"]["sac_scale"~"^(demanding_alpine_hiking|difficult_alpine_hiking)$"]["name"];' },

  /* Snow & Ice: an explicitly ungroomed backcountry line. */
  { id: "backcountry-skiing", activity: "backcountry-skiing", query: 'nwr["piste:type"="backcountry"]["name"];' },
];

const PAVED_SURFACES = new Set([
  "asphalt",
  "paved",
  "concrete",
  "concrete:lanes",
  "concrete:plates",
  "chipseal",
  "sealed",
  "cobblestone",
  "sett",
]);
const GRAVEL_SURFACES = new Set([
  "gravel",
  "fine_gravel",
  "compacted",
  "unpaved",
  "dirt",
  "earth",
  "ground",
  "grass",
  "pebblestone",
]);

/** A signed cycle route is road or gravel only when its surface says so. */
function resolveActivity(source, tags) {
  if (source.id === "cycling") {
    const surface = clean(tags.surface).toLowerCase();
    if (PAVED_SURFACES.has(surface)) return "road-cycling";
    if (GRAVEL_SURFACES.has(surface)) return "gravel-cycling";
  }
  return source.activity;
}

/** Additional disciplines the same source feature genuinely supports. */
function activitiesFor(activity, tags, name = "") {
  const list = [activity];
  if (activity === "hiking") {
    list.push("backpacking");
    if (clean(tags.network) === "iwn") list.push("trekking");
  }
  if (activity === "road-cycling" || activity === "gravel-cycling") {
    list.push("cycling");
  }
  /* A route whose own name says it is a bikepacking route keeps its cycling
     evidence as a second membership but is classified primarily as
     bikepacking. The name is the source evidence; the tag alone does not
     distinguish a day route from a multi-day ride. */
  if (
    ["cycling", "mountain-biking", "road-cycling", "gravel-cycling"].includes(
      activity,
    ) &&
    /\bbikepacking\b/i.test(name)
  ) {
    list.unshift("bikepacking");
  }
  return [...new Set(list)];
}

const COUNTRY_ALIASES = {
  "United States of America": "United States",
  "Russian Federation": "Russia",
  "Republic of Serbia": "Serbia",
  "United Republic of Tanzania": "Tanzania",
  "Democratic Republic of the Congo": "DR Congo",
  "Republic of the Congo": "Congo",
  "Côte d'Ivoire": "Ivory Coast",
  "eSwatini": "Eswatini",
};

const GENERIC_NAME =
  /^(via ferrata|klettersteig|ferrata|rapids?|waterfall|falls|river|trail|route|cycle route|bike route|mountain bike route|snowshoe route|canoe route|sled run|sledding run|sled hill|sledding hill|sled area|sledding area|sledge area|toboggan run|toboggan hill|ski run|ski slope|ski trail|nordic trail|nordic piste|snow park|snowpark|terrain park|half ?pipe|boarder ?cross|downhill|downhill run|piste|slope|blue run|red run|black run|green run|connection)$/i;
const SURF_FACILITY = /(surf\s*(?:club|school|shop|camp|hub)|surfshop|windsurfclub|surf\s*(?:and\s*)?supply)/i;
const DIVE_FACILITY =
  /(?:dive|diving|scuba|tauch)\s*(?:centre|center|school|shop|club|resort)|tauchschule/i;
const RIDING_FACILITY =
  /(?:riding\s*(?:school|centre|center|stable|club)|equestrian\s*cent(?:er|re)|reitschule|reitstall|pferdehof)/i;
const LOW_SIGNAL_NAME =
  /^(?:\d+(?:[.,]\d+)?|\d+(?:st|nd|rd|th)|\d+(?:[-\s]\d+)*)$|^\d+(?:[.,]\d+)?\s*(?:m|metres?|meters?|ft|feet|foot|km|kms?|kilometres?|kilometers?)\b|^\d+(?:[.,]\d+)?\s*км\b|^\d+(?:-[а-яa-z]+)?\s*(?:порог|ступень|rapid|rapids|slenkstukas|porog)/i;
const NON_PLACE_NAME =
  /(^_|^\s*\[\s*(?:revisar|todo|check)|revisar|\b(?:proposed|projet|project|planned|planning|geplant|construction|under construction|en cours de construction|baustelle|temporary|closed|umleitung|omleiding|detour|deviation|alternate route)\b|ikke i bruk|ikke ibruk|stengt|avstengt|nicht in betrieb|au(?:ß|ss)er betrieb|ferm[eé] d[eé]finitivement|cerrado|fuera de servicio|buiten gebruik)/i;
/* A whole name that is only the feature class. A longer name that contains
   the word ("Badestelle Ahrensee") still identifies a place. */
const SWIM_GENERIC_NAME =
  /^(?:badestelle|badestrand|strandbad|badeplatz|badesee|lido|swimming area|swim area|swimming spot|swim spot|public beach|the beach|the lake|a pool|the pool|pool)$/i;
/* Pools, lidos and indoor baths are facilities, not open-water swimming. */
const SWIM_FACILITY_NAME =
  /\b(?:swimming pools?|pool|lido|aquatic cent(?:er|re)|freibad|schwimmbad|hallenbad|ujula|uimahalli|piscine|piscina|swimming (?:area|zone)|swim (?:area|zone))\b/i;
const RUN_GENERIC_NAME =
  /^(?:laufstrecke|laufrunde|laufparcours|löprunda|loprunda|finnenbahn|running route|running trail|run route|running loop|jogging route|jogging trail|cross country course|xc course)$|^[a-z]\s*(?:course|コース|코스)$/i;
const FLY_GENERIC_NAME =
  /^(?:startplatz|startplätze|décollage|decollage|aire de décollage|landeplatz|landing|takeoff|take-off|übungshang|ubungshang|launch|launch site|paragliding site|hang gliding site|take ?off site)$/i;
const ACCESS_POINT_NAME =
  /\b(einsetzstelle|ausstieg|einstieg|boat ramp|slipway|put-?in|take-?out|parking|access point)\b/i;
const FACILITY_TAGS = new Set([
  "amenity",
  "building",
  "shop",
  "office",
  "craft",
  "harbour",
  "marina",
]);
const FACILITY_TOURISM = new Set([
  "hotel",
  "motel",
  "hostel",
  "guest_house",
  "apartment",
  "camp_site",
  "caravan_site",
  "resort",
  "museum",
  "zoo",
  "theme_park",
  "information",
]);
const FACILITY_LEISURE = new Set([
  "marina",
  "slipway",
  "water_park",
  "sports_centre",
  "swimming_pool",
  "beach_resort",
  "horse_riding",
]);
const NON_OPERATIONAL = [
  "proposed",
  "construction",
  "abandoned",
  "disused",
  "razed",
  "demolished",
  "removed",
];

function normalizedName(value) {
  return clean(value)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/** Name variants used only for duplicate detection against curated records. */
function nameVariants(value) {
  const normalized = normalizedName(value);
  const withoutParenthetical = normalized
    .replace(/\s*\([^)]*\)\s*$/g, "")
    .trim();
  const withoutTrailingType = withoutParenthetical
    .replace(/\b(?:beach|trail|route|river|falls|park|creek|lake|mountain|peak)$/g, "")
    .trim();
  return new Set([normalized, withoutParenthetical, withoutTrailingType].filter(Boolean));
}

function rejectedTags(tags) {
  for (const key of FACILITY_TAGS) {
    if (tags[key]) return `facility tag ${key}=${tags[key]}`;
  }
  if (FACILITY_LEISURE.has(clean(tags.leisure))) return `facility leisure=${tags.leisure}`;
  if (FACILITY_TOURISM.has(clean(tags.tourism))) return `facility tourism=${tags.tourism}`;
  if (clean(tags.man_made) === "water_tower") return "water tower";
  if (clean(tags.waterway) === "slipway") return "slipway";
  for (const key of NON_OPERATIONAL) {
    if (tags[key] && !/^(no|false)$/i.test(clean(tags[key]))) {
      return `non-operational ${key}=${tags[key]}`;
    }
  }
  if (clean(tags.highway) === "construction" || clean(tags.route) === "construction") {
    return "construction route";
  }
  if (/^(proposed|construction|abandoned|disused)$/i.test(clean(tags.status))) {
    return `non-operational status=${tags.status}`;
  }
  return null;
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function cachePath(name) {
  return path.join(CACHE_DIR, name);
}

async function downloadJson(url, cacheName, timeoutMs = 180000) {
  mkdirSync(CACHE_DIR, { recursive: true });
  const cached = cachePath(cacheName);
  if (existsSync(cached)) {
    try {
      return JSON.parse(readFileSync(cached, "utf8"));
    } catch {
      // A truncated cache is refetched instead of aborting the whole run.
    }
  }
  let lastError;
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    try {
      const response = await fetch(url, {
        headers: {
          "user-agent": "Terrane/0.1 (activity POI coverage; OSM/Natural Earth)",
          accept: "application/json, application/geo+json",
        },
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const data = await response.json();
      writeFileSync(cached, JSON.stringify(data));
      return data;
    } catch (error) {
      lastError = error;
      console.warn(`Source failed (${attempt}/3): ${url} — ${error.message}`);
      await sleep(attempt * 3000);
    }
  }
  throw lastError;
}

async function overpass(sourceId, query) {
  const cached = cachePath(`osm-${sourceId}-${TODAY}.json`);
  if (existsSync(cached)) {
    try {
      const payload = JSON.parse(readFileSync(cached, "utf8"));
      if (Array.isArray(payload.elements)) return payload.elements;
    } catch {
      // Refetch a truncated element cache below.
    }
  }
  const data = `[out:json][timeout:120];${query} out center tags;`;
  let lastError;
  for (const endpoint of OVERPASS_ENDPOINTS) {
    for (let attempt = 1; attempt <= 3; attempt += 1) {
      try {
        const response = await fetch(endpoint, {
          method: "POST",
          headers: {
            "user-agent": "Terrane/0.1 (activity POI coverage; OpenStreetMap ODbL)",
            "content-type": "application/x-www-form-urlencoded",
            accept: "application/json",
          },
          body: new URLSearchParams({ data }),
          signal: AbortSignal.timeout(120000),
        });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const payload = await response.json();
        if (!Array.isArray(payload.elements)) throw new Error("missing elements");
        mkdirSync(CACHE_DIR, { recursive: true });
        writeFileSync(cached, JSON.stringify(payload));
        return payload.elements;
      } catch (error) {
        lastError = error;
        console.warn(`Overpass ${endpoint} failed (${attempt}/3): ${error.message}`);
        await sleep(attempt * 5000);
      }
    }
  }
  throw lastError;
}

function clean(value) {
  return typeof value === "string" ? value.replace(/\s+/g, " ").trim() : "";
}

function pointInRing(point, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if (
      (yi > point[1]) !== (yj > point[1]) &&
      point[0] < ((xj - xi) * (point[1] - yi)) / (yj - yi) + xi
    ) {
      inside = !inside;
    }
  }
  return inside;
}

function pointInPolygon(point, rings) {
  if (!rings.length || !pointInRing(point, rings[0])) return false;
  for (let i = 1; i < rings.length; i += 1) {
    if (pointInRing(point, rings[i])) return false;
  }
  return true;
}

function geometryContains(point, geometry) {
  if (geometry.type === "Polygon") return pointInPolygon(point, geometry.coordinates);
  if (geometry.type === "MultiPolygon") {
    return geometry.coordinates.some((rings) => pointInPolygon(point, rings));
  }
  return false;
}

function featureBox(feature) {
  if (Array.isArray(feature.bbox) && feature.bbox.length === 4) {
    const [minX, minY, maxX, maxY] = feature.bbox;
    return { minX, minY, maxX, maxY };
  }
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  const visit = (coords) => {
    if (typeof coords[0] === "number") {
      minX = Math.min(minX, coords[0]);
      maxX = Math.max(maxX, coords[0]);
      minY = Math.min(minY, coords[1]);
      maxY = Math.max(maxY, coords[1]);
      return;
    }
    for (const child of coords) visit(child);
  };
  visit(feature.geometry.coordinates);
  return { minX, minY, maxX, maxY };
}

function prepareBoundary(feature) {
  return {
    name: clean(feature.properties?.ADMIN || feature.properties?.admin || feature.properties?.NAME || feature.properties?.name),
    admin: clean(feature.properties?.admin),
    region: clean(feature.properties?.name || feature.properties?.NAME_1 || feature.properties?.NAME),
    box: featureBox(feature),
    geometry: feature.geometry,
  };
}

function findBoundary(point, boundaries) {
  for (const boundary of boundaries) {
    const { minX, minY, maxX, maxY } = boundary.box;
    if (point[0] < minX || point[0] > maxX || point[1] < minY || point[1] > maxY) continue;
    if (geometryContains(point, boundary.geometry)) return boundary;
  }
  return null;
}

function countryName(raw) {
  return COUNTRY_ALIASES[raw] || clean(raw);
}

function distanceKm(left, right) {
  const toRad = (value) => (value * Math.PI) / 180;
  const dLat = toRad(right[1] - left[1]);
  const dLon = toRad(right[0] - left[0]);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(left[1])) * Math.cos(toRad(right[1])) * Math.sin(dLon / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function coordinateOf(element) {
  if (element.type === "node" && Number.isFinite(element.lat) && Number.isFinite(element.lon)) {
    return [element.lon, element.lat];
  }
  const center = element.center;
  if (center && Number.isFinite(center.lat) && Number.isFinite(center.lon)) {
    return [center.lon, center.lat];
  }
  return null;
}

function sourceUrl(element) {
  return `https://www.openstreetmap.org/${element.type}/${element.id}`;
}

/**
 * Keep only the source tags that give a reader another real destination or a
 * licensed image. The element URL remains the audit source; it is not a POI
 * link and is never rendered as one.
 */
function externalFor(tags) {
  const pick = (value) => {
    const text = clean(value);
    return text && !/^(no|none|false)$/i.test(text) ? text : null;
  };
  const website = [
    pick(tags.website),
    pick(tags["contact:website"]),
    pick(tags.url),
  ].find((value) => value && /^https?:\/\//i.test(value));
  return Object.fromEntries(
    Object.entries({
      website: website ?? null,
      wikipedia: pick(tags.wikipedia),
      wikidata: pick(tags.wikidata),
      image: pick(tags.image),
      wikimedia_commons: pick(tags.wikimedia_commons),
    }).filter(([, value]) => value),
  );
}

function activityTags(activity, tags) {
  switch (activity) {
    case "via-ferrata":
      return tags.highway === "via_ferrata";
    case "whitewater": {
      const value = clean(tags.whitewater).toLowerCase();
      return (
        tags.waterway === "rapids" ||
        /^(?:[1-6](?:[+-])?|~|x|yes|true|rapids?|whitewater)$/.test(value)
      );
    }
    case "canoeing":
      return tags.route === "canoe";
    case "kayaking":
      return tags.route === "canoe";
    case "rafting":
      return tags.sport === "rafting";
    case "stand-up-paddleboarding":
      return tags.sport === "stand_up_paddling";
    case "canyoning":
      return tags.sport === "canyoning";
    case "freediving":
      return tags.sport === "freediving" || tags.sport === "free_diving";
    case "snorkeling":
      return tags.sport === "snorkeling" || tags.sport === "snorkelling";
    case "open-water-swimming":
      return tags.leisure === "swimming_area";
    case "trail-running":
      return tags.route === "running";
    case "scrambling":
      return (
        (tags.route === "foot" || tags.route === "hiking") &&
        clean(tags.sac_scale) === "alpine_hiking"
      );
    case "mountaineering":
      return (
        (tags.route === "foot" || tags.route === "hiking") &&
        /^(?:demanding_alpine_hiking|difficult_alpine_hiking)$/.test(
          clean(tags.sac_scale),
        )
      );
    case "paragliding":
      return (
        tags.sport === "paragliding" ||
        (tags.sport === "free_flying" && tags["free_flying:site"] === "takeoff")
      );
    case "hang-gliding":
      return tags.sport === "hang_gliding";
    case "backcountry-skiing":
      return clean(tags["piste:type"]) === "backcountry";
    case "road-cycling":
    case "gravel-cycling":
      return tags.route === "bicycle";
    case "surfing":
      return tags.sport === "surfing";
    case "scuba-diving":
      return tags.sport === "scuba_diving";
    case "hiking":
    case "backpacking":
      return tags.route === "foot" || tags.route === "hiking";
    case "alpine-skiing":
      return clean(tags["piste:type"]) === "downhill";
    case "snowboarding":
      return clean(tags["piste:type"]) === "snow_park";
    case "ski-touring":
      return clean(tags["piste:type"]) === "skitour" || tags.route === "ski";
    case "cross-country-skiing":
      return clean(tags["piste:type"]) === "nordic";
    case "snowshoeing":
      return tags.route === "snowshoe";
    case "sledding":
      return clean(tags["piste:type"]) === "sled";
    case "horse-riding":
      return tags.route === "horse";
    case "mountain-biking":
      return tags.route === "mtb";
    case "cycling":
      return tags.route === "bicycle";
    case "bikepacking":
      return (
        (tags.route === "bicycle" || tags.route === "mtb") &&
        /\bbikepacking\b/i.test(clean(tags.name))
      );
    case "tubing":
      return tags.sport === "tubing";
    default:
      return false;
  }
}

function activityAccess(activity) {
  switch (activity) {
    case "via-ferrata":
      return "Via-ferrata equipment and experience are required. Check access, closures, current conditions and the route grade with a current guide; a mapped line is not a safety check.";
    case "whitewater":
      return "Check water levels, grade, access and downstream conditions before launching. A mapped feature is not a route guide or a safety rating.";
    case "surfing":
      return "Check access, local rules, tides and current surf conditions. A mapped surf location is not a break guide or a safety rating.";
    case "scuba-diving":
      return "Dive within your certification and training. Check access, entry, depth, currents, hazards and local rules; a mapped dive site is not a dive plan or a safety rating.";
    case "canoeing":
      return "Check water levels, access, portages and current conditions. A mapped canoe route is not a route guide or an access guarantee.";
    case "kayaking":
      return "Check water levels, access, portages and current conditions. A mapped paddling route is not a route guide or an access guarantee.";
    case "rafting":
      return "Rafting is a guided or crewed activity: check whether the operator is running, the grade and flow, access and current conditions. A mapped river feature is not a booking or a safety rating.";
    case "stand-up-paddleboarding":
      return "Check access, wind, currents, water levels and local rules before launching. A mapped launch spot is not a route guide or a safety rating.";
    case "canyoning":
      return "Canyoning needs ropework, navigation and water judgement. Check access, closures, flow, weather, anchors and current conditions with a qualified guide; a mapped canyon is not a route guide or a safety rating.";
    case "freediving":
      return "Freedive with a trained buddy and within your limits. Check access, depth, currents, boat traffic, hazards and local rules; a mapped site is not a dive plan or a safety rating.";
    case "snorkeling":
      return "Check access, currents, boat traffic, visibility and local rules before entering the water. A mapped site is not a safety rating.";
    case "open-water-swimming":
      return "Check access, water quality, depth, currents, boat traffic and whether the site is officially open for swimming. A mapped swimming area is not a lifeguard, water-quality or safety check.";
    case "trail-running":
      return "Check access, closures, surface, distance and current conditions. A mapped running route is not a route guide or a safety rating.";
    case "bikepacking":
      return "Bikepacking means carrying overnight gear over a multi-day route. Check surface, water, resupply, camping rules and closures; a mapped route is not a route guide or an access guarantee.";
    case "scrambling":
      return "Alpine hiking needs surefootedness and route judgement, and some sections may need hands. Check access, closures, weather and current conditions; the source grade is not a safety rating.";
    case "mountaineering":
      return "This is glacier-grade alpine terrain. Mountaineering needs training, equipment, ropework and local judgement. Check the route, glacier conditions, weather and access with a qualified guide; a mapped line is not a route guide or a safety rating.";
    case "paragliding":
      return "Paragliding requires a licence, equipment and site briefing. Check access, launch and landing conditions, wind, airspace and local club rules; a mapped takeoff is not a flying-site briefing or a safety rating.";
    case "hang-gliding":
      return "Hang gliding requires training, equipment and a site briefing. Check access, launch conditions, wind, airspace and local club rules; a mapped takeoff is not a flying-site briefing or a safety rating.";
    case "backcountry-skiing":
      return "Backcountry skiing needs avalanche training and equipment. Check the snowpack, forecast, access, closures and current conditions with a qualified guide; a mapped line is not a route guide or a safety rating.";
    case "road-cycling":
      return "Check route access, traffic, surface, closures and current conditions. A mapped cycle route is not a turn-by-turn guide.";
    case "gravel-cycling":
      return "Check surface, access, closures and current conditions. A mapped gravel route is not a turn-by-turn guide or a difficulty grade.";
    case "hiking":
      return "Check trail access, closures and current conditions with the land manager or a current guide. A mapped route is not a route guide.";
    case "backpacking":
      return "Check permits, campsites, water, access and current conditions before an overnight trip. A mapped route is not a route guide.";
    case "alpine-skiing":
      return "Ski within your ability and check lift operation, snow cover, avalanche forecast, closures and access rules. A mapped piste is not a condition report or a safety rating.";
    case "snowboarding":
      return "Check that the park is open, which features are built, the helmet and park rules, and the current snow and avalanche conditions. A mapped park is not a feature list or a safety rating.";
    case "ski-touring":
      return "Ski touring requires avalanche training, equipment and route judgement. Check the snowpack, forecast, access, closures and the current route with a qualified guide; a mapped ski tour is not a route guide or a safety rating.";
    case "cross-country-skiing":
      return "Check trail fees, grooming, snow cover, access and closures with the trail operator or land manager. A mapped Nordic trail is not a grooming report or a safety rating.";
    case "snowshoeing":
      return "Check snow cover, avalanche exposure, access and current conditions. A mapped route is not a winter safety rating.";
    case "sledding":
      return "Check snow cover, access, local rules and whether the run is open. A mapped run is not an operator check.";
    case "horse-riding":
      return "Check bridleway access, gates, permits, ground conditions and local rules. A mapped route is not a riding guide or an access guarantee.";
    case "mountain-biking":
      return "Check trail access, closures, trail difficulty and current conditions. A mapped MTB route is not a grade or safety rating.";
    case "cycling":
      return "Check route access, surface, closures and current conditions. A mapped cycle route is not a turn-by-turn guide.";
    case "tubing":
      return "Check flow, access, local rules and whether the stretch is currently open for tubing. A mapped feature is not an operator or a safety check.";
    default:
      return "Check access and current conditions before travelling. A mapped place is not a booking or an access guarantee.";
  }
}

async function main() {
  const curated = JSON.parse(readFileSync(DATA_FILE, "utf8"));
  const curatedPlaces = Array.isArray(curated.places) ? curated.places : [];
  const curatedNames = new Set(
    curatedPlaces.flatMap((place) =>
      [...nameVariants(place.name)].map(
        (name) => `${name}|${normalizedName(place.country)}`,
      ),
    ),
  );
  const curatedSources = new Set(
    curatedPlaces.flatMap((place) => (place.sources ?? []).map((source) => source.url)),
  );

  console.log("Loading Natural Earth boundaries…");
  const [countryGeo, admin1Geo] = await Promise.all([
    downloadJson(COUNTRY_BOUNDARIES, `countries-${TODAY}.geojson`),
    downloadJson(ADMIN1_BOUNDARIES, `admin1-${TODAY}.geojson`),
  ]);
  const countries = countryGeo.features.map(prepareBoundary).filter((entry) => entry.name);
  const admin1All = admin1Geo.features.map(prepareBoundary).filter((entry) => entry.region);
  const admin1ByCountry = new Map();
  for (const admin of admin1All) {
    const list = admin1ByCountry.get(admin.admin) ?? [];
    list.push(admin);
    admin1ByCountry.set(admin.admin, list);
  }

  const raw = [];
  const sourceStats = {};
  let skippedExisting = 0;
  const requested = new Set(
    (process.env.ACTIVITY_POI_SOURCES ?? "")
      .split(",")
      .map((id) => id.trim())
      .filter(Boolean),
  );
  const knownSourceIds = new Set([
    ...SOURCES.map((source) => source.id),
    ...SKI_SOURCE_IDS,
  ]);
  const unknownSources = [...requested].filter((id) => !knownSourceIds.has(id));
  if (unknownSources.length) {
    throw new Error(
      `Unknown ACTIVITY_POI_SOURCES: ${unknownSources.join(", ")}. ` +
        `Known ids: ${[...knownSourceIds].sort().join(", ")}.`,
    );
  }

  /* A narrowed run fetches only the requested sources and appends them to the
     published generated file, so adding a category never re-fetches the rest. */
  const hasOutput = existsSync(OUTPUT_FILE);
  const existing = hasOutput ? JSON.parse(readFileSync(OUTPUT_FILE, "utf8")) : null;
  const existingPlaces = Array.isArray(existing?.places) ? existing.places : [];
  const extending = requested.size > 0 && hasOutput;
  const previousPlaces = extending ? existingPlaces : [];
  const skiRequested = [...requested].some((id) => SKI_SOURCE_IDS.has(id));
  const previousNames = new Set(
    previousPlaces.flatMap((place) =>
      [...nameVariants(place.name)].map(
        (name) => `${name}|${normalizedName(place.country)}`,
      ),
    ),
  );
  const failedSources = [];
  for (const source of SOURCES) {
    if (requested.size && !requested.has(source.id)) continue;
    console.log(`Harvesting ${source.id}…`);
    let elements;
    try {
      elements = await overpass(source.id, source.query);
    } catch (error) {
      /* Keep fetching the remaining sources so their responses are cached for
         the retry, but never write a partial catalogue. */
      console.warn(`Source ${source.id} failed: ${error.message}`);
      failedSources.push(source.id);
      sourceStats[source.id] = { elements: 0, accepted: 0, failed: true };
      continue;
    }
    sourceStats[source.id] = { elements: elements.length, accepted: 0 };
    let accepted = 0;
    for (const element of elements) {
      const tags = element.tags ?? {};
      const activity = resolveActivity(source, tags);
      const name = clean(tags.name || tags["name:en"]);
      const coordinate = coordinateOf(element);
      if (!name || !coordinate || (coordinate[0] === 0 && coordinate[1] === 0)) continue;
      if (name.length < 3 || !/\p{L}{2}/u.test(name)) continue;
      if (malformedNameReason(name)) continue;
      if (GENERIC_NAME.test(name) || facilityNameReason(name)) continue;
      if (NON_PLACE_NAME.test(name) || LOW_SIGNAL_NAME.test(name)) continue;
      if (activity === "whitewater" && ACCESS_POINT_NAME.test(name)) continue;
      if (activity === "surfing" && SURF_FACILITY.test(name)) continue;
      if (activity === "scuba-diving" && DIVE_FACILITY.test(name)) continue;
      if (activity === "horse-riding" && RIDING_FACILITY.test(name)) continue;
      if (activity === "scuba-diving" && (tags.tourism || tags.leisure)) continue;
      if (activity === "scuba-diving" && ACCESS_POINT_NAME.test(name)) continue;
      if (activity === "open-water-swimming" && SWIM_GENERIC_NAME.test(name)) continue;
      if (activity === "open-water-swimming" && SWIM_FACILITY_NAME.test(name)) continue;
      if (activity === "trail-running" && RUN_GENERIC_NAME.test(name)) continue;
      if (
        (activity === "paragliding" || activity === "hang-gliding") &&
        FLY_GENERIC_NAME.test(name)
      ) {
        continue;
      }
      if (
        activity === "trail-running" &&
        (clean(tags.leisure) === "track" || clean(tags.sport) === "athletics")
      ) {
        continue;
      }
      if (["sports_centre", "water_park", "fitness_centre"].includes(clean(tags.leisure))) continue;
      if (rejectedTags(tags)) continue;
      if (!activityTags(activity, tags)) continue;
      if (/^(no|private)$/i.test(clean(tags.access))) continue;
      if (/^(yes|true)$/i.test(clean(tags.disused)) || /^(yes|true)$/i.test(clean(tags.abandoned))) continue;
      const url = sourceUrl(element);
      if (curatedSources.has(url)) {
        skippedExisting += 1;
        continue;
      }
      const countryBoundary = findBoundary(coordinate, countries);
      if (!countryBoundary) continue;
      const country = countryName(countryBoundary.name);
      const normalizedCountry = normalizedName(country);
      if (
        [...nameVariants(name)].some((variant) =>
          curatedNames.has(`${variant}|${normalizedCountry}`),
        )
      ) {
        skippedExisting += 1;
        continue;
      }
      const adminInCountry = admin1ByCountry.get(countryBoundary.name) ?? [];
      const regionBoundary = findBoundary(coordinate, adminInCountry);
      const region = regionBoundary?.region || "Countrywide";
      raw.push({
        name,
        country,
        region,
        activity,
        coordinate,
        tags,
        element,
        url,
        sourceId: source.id,
      });
      accepted += 1;
    }
    sourceStats[source.id].accepted = accepted;
    await sleep(800);
  }

  if (failedSources.length) {
    throw new Error(`Incomplete Overpass snapshot; failed: ${failedSources.join(", ")}`);
  }

  /* One destination per normalized name and country. Different OSM elements
     with the same name in one country are frequently unrelated features: a
     ski run called "Black Run", a river rapid called "Rhein", or two separate
     cycle segments. Never union their activities or replace their source.
     Multiple activity tags are accepted only when they come from the same OSM
     element (or the same route relation), which keeps the primary URL honest. */
  const merged = new Map();
  let skippedDuplicateElements = 0;
  for (const entry of raw) {
    const key = `${normalizedName(entry.name)}|${normalizedName(entry.country)}`;
    const current = merged.get(key);
    if (!current) {
      merged.set(key, {
        ...entry,
        activities: activitiesFor(entry.activity, entry.tags, entry.name),
        sourceElements: [entry.url],
      });
      continue;
    }
    if (current.url !== entry.url) {
      skippedDuplicateElements += 1;
      continue;
    }
    for (const activity of activitiesFor(entry.activity, entry.tags, entry.name)) {
      if (!current.activities.includes(activity)) current.activities.push(activity);
    }
    if (
      ACTIVITY_ORDER.indexOf(entry.activity) < ACTIVITY_ORDER.indexOf(current.activity)
    ) {
      current.activity = entry.activity;
      current.element = entry.element;
      current.tags = entry.tags;
      current.region = entry.region;
      current.coordinate = entry.coordinate;
    }
  }

  /* The same named feature is often mapped as several ways or relation
     sections within a few hundred metres, and two neighbouring countries can
     yield the same name on either side of a border. One destination per
     normalized name, activity and 2 km cluster keeps the catalogue readable
     without merging genuinely different numbered trails (which are usually
     farther apart or have distinct names). */
  /* A full rebuild keeps the OpenSkiData runs from the previous snapshot. A
     generated place at the same name and point would be the same destination
     with a different activity, but its source element does not carry that
     activity, so it is dropped rather than merged across source elements. */
  const preservedSki =
    !extending && !skiRequested
      ? existingPlaces.filter((place) =>
          SKI_ACTIVITY_IDS.includes(place.activities?.[0]),
        )
      : [];
  const preservedSkiByName = new Map();
  for (const place of preservedSki) {
    const key = normalizedName(place.name);
    const list = preservedSkiByName.get(key) ?? [];
    list.push(place);
    preservedSkiByName.set(key, list);
  }

  const uniqueEntries = [];
  const nearNameClusters = new Map();
  let skippedNearDuplicates = 0;
  for (const place of previousPlaces) {
    for (const activity of place.activities ?? []) {
      const key = normalizedName(place.name);
      const cluster = nearNameClusters.get(key) ?? [];
      cluster.push({ activity, coordinate: [place.lon, place.lat] });
      nearNameClusters.set(key, cluster);
    }
  }
  for (const entry of [...merged.values()].sort((a, b) => a.name.localeCompare(b.name) || a.country.localeCompare(b.country))) {
    if (
      previousNames.has(
        `${normalizedName(entry.name)}|${normalizedName(entry.country)}`,
      )
    ) {
      skippedExisting += 1;
      continue;
    }
    const conflictingSki = (
      preservedSkiByName.get(normalizedName(entry.name)) ?? []
    ).some(
      (place) =>
        distanceKm(entry.coordinate, [place.lon, place.lat]) <= 1,
    );
    if (conflictingSki) {
      skippedExisting += 1;
      continue;
    }
    const key = normalizedName(entry.name);
    const cluster = nearNameClusters.get(key) ?? [];
    if (
      cluster.some(
        (other) =>
          other.activity === entry.activity &&
          distanceKm(entry.coordinate, other.coordinate) <= 2,
      )
    ) {
      skippedNearDuplicates += 1;
      continue;
    }
    cluster.push(entry);
    nearNameClusters.set(key, cluster);
    uniqueEntries.push(entry);
  }

  const usedSlugs = new Set([
    ...curatedPlaces.map((place) => place.slug),
    ...previousPlaces.map((place) => place.slug),
    ...preservedSki.map((place) => place.slug),
  ]);
  const places = [];
  for (const entry of uniqueEntries) {
    entry.activities.sort((a, b) => ACTIVITY_ORDER.indexOf(a) - ACTIVITY_ORDER.indexOf(b));
    const primary = entry.activities[0];
    let slug = slugify(entry.name) || `activity-${createHash("sha1").update(entry.url).digest("hex").slice(0, 10)}`;
    if (usedSlugs.has(slug)) {
      slug = `${slug}-${slugify(entry.country)}`;
    }
    let suffix = 2;
    const base = slug;
    while (usedSlugs.has(slug)) {
      slug = `${base}-${suffix}`;
      suffix += 1;
    }
    usedSlugs.add(slug);
    const external = externalFor(entry.tags);
    places.push({
      slug,
      name: entry.name,
      activities: entry.activities,
      country: entry.country,
      region: entry.region,
      lat: Math.round(entry.coordinate[1] * 100000) / 100000,
      lon: Math.round(entry.coordinate[0] * 100000) / 100000,
      summary: activitySummary(primary, entry.region, entry.country),
      access: activityAccess(primary),
      checkedAt: TODAY,
      sources: [{
        label: "OpenStreetMap",
        url: entry.url,
        license: "ODbL 1.0",
        kind: "map",
      }],
      ...(Object.keys(external).length ? { external } : {}),
      osm: {
        type: entry.element.type,
        id: entry.element.id,
        sourceId: entry.sourceId,
        sourceElements: entry.sourceElements.length,
      },
    });
  }

  const fetchedPlaces = places.length;
  let skiStats = null;
  if (skiRequested) {
    console.log("Importing verified ski runs from OpenSkiData…");
    const ski = await importSkiRuns({
      existingPlaces,
      curatedPlaces,
      usedSlugs,
      checkedAt: TODAY,
    });
    places.push(...ski.places);
    skiStats = ski.stats;
  } else if (!extending) {
    /* A full rebuild still has to preserve the local OpenSkiData slice, which
       is not an Overpass source and therefore was not re-fetched. */
    places.push(...preservedSki);
  }
  if (extending) places.push(...previousPlaces);
  const output = {
    version: 1,
    checkedAt: TODAY,
    generator: "scripts/sync-activity-pois.mjs",
    attribution:
      "OpenStreetMap contributors (ODbL 1.0); OpenSkiData/OpenSkiMap (ODbL 1.0); country and region labels use Natural Earth (public domain).",
    places,
  };
  const report = {
    version: 1,
    generatedAt: new Date().toISOString(),
    curatedPlaces: curatedPlaces.length,
    generatedPlaces: fetchedPlaces,
    skiPlaces: skiStats?.selected ?? 0,
    skis: skiStats,
    previousPlaces: previousPlaces.length,
    totalGeneratedPlaces: places.length,
    sources: sourceStats,
    byActivity: Object.fromEntries(
      ACTIVITY_ORDER.map((id) => [id, places.filter((place) => place.activities.includes(id)).length]),
    ),
    byPrimaryActivity: Object.fromEntries(
      ACTIVITY_ORDER.map((id) => [id, places.filter((place) => place.activities[0] === id).length]),
    ),
    countries: new Set(
      places.flatMap((place) =>
        String(place.country)
          .split(/\s*\/\s*/)
          .map((name) => name.trim())
          .filter(Boolean),
      ),
    ).size,
    mergedElements: raw.length,
    skippedDuplicateElements,
    skippedNearDuplicates,
    skippedExisting,
  };
  mkdirSync(CACHE_DIR, { recursive: true });
  mkdirSync(path.dirname(OUTPUT_FILE), { recursive: true });
  mkdirSync(path.dirname(REPORT_FILE), { recursive: true });
  const tmp = `${OUTPUT_FILE}.tmp`;
  writeFileSync(tmp, `${JSON.stringify(output, null, 2)}\n`);
  renameSync(tmp, OUTPUT_FILE);
  writeFileSync(REPORT_FILE, `${JSON.stringify(report, null, 2)}\n`);
  console.log(`Wrote ${places.length} generated activity places to ${OUTPUT_FILE}.`);
  console.log(`Countries: ${report.countries}; raw elements: ${raw.length}; ${Object.entries(report.byActivity).map(([id, count]) => `${id} ${count}`).join(", ")}.`);
  console.log(`Report: ${REPORT_FILE}`);
  /* Rebuild the on-demand category bundles with the curated records as well. */
  execFileSync(process.execPath, ["scripts/build-activity-bundles.mjs"], {
    stdio: "inherit",
  });
}

try {
  await main();
} catch (error) {
  console.error(`Activity POI sync failed: ${error.message}`);
  process.exitCode = 1;
}
