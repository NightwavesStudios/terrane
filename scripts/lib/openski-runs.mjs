/**
 * One-off importer for named ski runs from OpenSkiData.
 *
 * OpenSkiData publishes the runs behind OpenSkiMap as a CSV built from
 * OpenStreetMap. A CSV row is a candidate, never a published place: every
 * selected row is fetched again from the OSM API, and it is accepted only when
 * the element still exists, still carries the expected `piste:type`, still has
 * a usable name, and is not private, closed or a facility. The OSM element is
 * the audit source; the OpenSkiMap object page is the specialist reference.
 *
 * The importer is used by `sync-activity-pois.mjs` in extend mode
 * (`ACTIVITY_POI_SOURCES=ski`), so adding these categories does not re-fetch
 * the existing activity records.
 */
import { createHash } from "node:crypto";
import { createReadStream, createWriteStream, existsSync, mkdirSync } from "node:fs";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import path from "node:path";
import readline from "node:readline";
import { facilityNameReason, malformedNameReason } from "./activity-name-rules.mjs";
import {
  activityVerdict,
  cleanActivityName,
  genericActivityNameReason,
} from "./poi-evidence.mjs";

export const SKI_ACTIVITY_IDS = [
  "alpine-skiing",
  "snowboarding",
  "ski-touring",
  "cross-country-skiing",
];

/** Activity ids that this importer can add. */
export const SKI_SOURCE_IDS = new Set([
  "ski",
  "ski-alpine",
  "ski-snowboard",
  "ski-tour",
  "ski-nordic",
  ...SKI_ACTIVITY_IDS,
]);

const CSV_URL = "https://tiles.openskimap.org/csv/runs.csv";
const CACHE_DIR = path.join("/tmp", "terrane-openski");
const CSV_FILE = process.env.OPENSKI_RUNS_CSV || path.join(CACHE_DIR, "runs.csv");
const USER_AGENT = "Terrane/0.1 (ski run import; OpenSkiData and OpenStreetMap ODbL)";

/** Snow sports are purposely a quality slice, not all 232k runs. */
const DEFAULT_TARGETS = {
  snowboarding: 500,
  "ski-touring": 800,
  "cross-country-skiing": 1200,
  "alpine-skiing": 1500,
};

const TARGET_ENV = {
  snowboarding: "SKI_TARGET_SNOWBOARD",
  "ski-touring": "SKI_TARGET_TOURING",
  "cross-country-skiing": "SKI_TARGET_NORDIC",
  "alpine-skiing": "SKI_TARGET_ALPINE",
};

const CONFIGURED_TARGETS = Object.fromEntries(
  Object.entries(DEFAULT_TARGETS).map(([activity, fallback]) => {
    const value = Number(process.env[TARGET_ENV[activity]]);
    return [activity, Number.isFinite(value) && value > 0 ? Math.floor(value) : fallback];
  }),
);

const PRIMARY_ORDER = [
  "snowboarding",
  "ski-touring",
  "cross-country-skiing",
  "alpine-skiing",
];

const SOURCE_ID = {
  "alpine-skiing": "ski-downhill",
  snowboarding: "ski-snow-park",
  "ski-touring": "ski-tour",
  "cross-country-skiing": "ski-nordic",
};

const CLOSURE =
  /\b(closed|closure|private property|no access|keep out|verboten|gesperrt|fermé|chiuso)\b/i;
const NON_PLACE =
  /(^_|^\s*\[\s*(?:revisar|todo|check)|revisar|\b(?:proposed|projet|project|planned|planning|geplant|construction|under construction|en cours de construction|baustelle|temporary|closed|umleitung|omleiding|detour|deviation|alternate route)\b)/i;
const SKI_FACILITY =
  /\b(?:bergstation|talstation|station|lift|bahn|gondola|chairlift|chair lift|t-bar|magic carpet|parking|restaurant|hotel|h[uü]tte|skischule|ski school|rental|ticket office)\b/i;
const SKI_GENERIC =
  /^(?:(?:blue|red|black|green)\s+(?:run|piste|slope|trail)|beginner run|intermediate run|advanced run|expert run|family run|race run|training run|practice slope|ski area|ski resort|ski centre|ski center|ski station|nordic centre|nordic center|ski lift|drag lift|chair ?lift|gondola|t-bar|t bar)$/i;

function clean(value) {
  return typeof value === "string" ? value.replace(/\s+/g, " ").trim() : "";
}

function slugify(value) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80)
    .replace(/-+$/g, "");
}

function normalizedName(value) {
  return cleanActivityName(value)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function nameVariants(value) {
  const normalized = normalizedName(value);
  const withoutParenthetical = normalized.replace(/\s*\([^)]*\)\s*$/g, "").trim();
  return new Set([normalized, withoutParenthetical].filter(Boolean));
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

function parseCsvLine(line) {
  const fields = [];
  let current = "";
  let quoted = false;
  for (let index = 0; index < line.length; index += 1) {
    const character = line[index];
    if (quoted) {
      if (character === '"') {
        if (line[index + 1] === '"') {
          current += '"';
          index += 1;
        } else {
          quoted = false;
        }
      } else {
        current += character;
      }
    } else if (character === '"') {
      quoted = true;
    } else if (character === ",") {
      fields.push(current);
      current = "";
    } else {
      current += character;
    }
  }
  fields.push(current);
  return fields;
}

function firstPart(value) {
  return clean(String(value ?? "").split(/[,;]/)[0]);
}

function firstUrl(value) {
  const match = String(value ?? "").match(/https?:\/\/[^\s,]+/);
  return match ? match[0] : "";
}

function osmSource(value) {
  const match = String(value ?? "").match(
    /https?:\/\/www\.openstreetmap\.org\/(node|way|relation)\/(\d+)/,
  );
  return match
    ? {
        type: match[1],
        id: Number(match[2]),
        key: `${match[1]}/${match[2]}`,
        url: `https://www.openstreetmap.org/${match[1]}/${match[2]}`,
      }
    : null;
}

function validCoordinate(lat, lon) {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lon) &&
    lat >= -90 &&
    lat <= 90 &&
    lon >= -180 &&
    lon <= 180 &&
    !(lat === 0 && lon === 0)
  );
}

function splitUses(value) {
  return clean(value)
    .split(";")
    .map((entry) => entry.trim())
    .filter(Boolean);
}

function qualityOf(candidate) {
  return (
    (candidate.skiArea ? 500 : 0) +
    (candidate.website ? 250 : 0) +
    (candidate.wikidata ? 150 : 0) +
    Math.min(candidate.length, 6000) / 40 +
    Math.min(candidate.csvName.length, 30)
  );
}

async function readCandidates(targets) {
  if (!existsSync(CSV_FILE)) {
    const response = await fetch(CSV_URL, {
      headers: { "user-agent": USER_AGENT, accept: "text/csv" },
      signal: AbortSignal.timeout(280000),
    });
    if (!response.ok) throw new Error(`OpenSkiData runs.csv returned HTTP ${response.status}`);
    mkdirSync(path.dirname(CSV_FILE), { recursive: true });
    await pipeline(Readable.fromWeb(response.body), createWriteStream(CSV_FILE));
  }

  const lines = readline.createInterface({
    input: createReadStream(CSV_FILE),
    crlfDelay: Infinity,
  });
  let header = null;
  let total = 0;
  let malformed = 0;
  const byActivity = Object.fromEntries(SKI_ACTIVITY_IDS.map((id) => [id, []]));
  const seenOsm = new Map();

  for await (const line of lines) {
    if (!header) {
      header = parseCsvLine(line);
      continue;
    }
    total += 1;
    const row = parseCsvLine(line);
    if (row.length !== header.length) {
      malformed += 1;
      continue;
    }
    const csvName = clean(row[0]);
    const uses = splitUses(row[13]);
    const activities = uses.filter((use) =>
      ["downhill", "nordic", "skitour", "snow_park"].includes(use),
    );
    if (!csvName || activities.length === 0) continue;
    if (csvName.length < 3 || !/\p{L}{2}/u.test(csvName)) continue;
    if (genericActivityNameReason(csvName) || SKI_GENERIC.test(csvName)) continue;
    if (facilityNameReason(csvName)) continue;
    if (malformedNameReason(csvName)) continue;
    if (CLOSURE.test(csvName) || NON_PLACE.test(csvName) || SKI_FACILITY.test(csvName)) continue;
    const source = osmSource(row[30]);
    if (!source) continue;
    const lat = Number(row[27]);
    const lon = Number(row[28]);
    if (!validCoordinate(lat, lon)) continue;
    const country = firstPart(row[2]);
    if (!country) continue;
    const region = firstPart(row[3]) || firstPart(row[4]) || "Countrywide";
    const openskimap = firstUrl(row[24]);
    if (!openskimap) continue;
    const website = firstUrl(row[23]);
    const wikidata = clean(row[22]);
    const length = Number(row[14]) || 0;

    const candidate = {
      csvName,
      country,
      region,
      skiArea: firstPart(row[5]),
      website,
      wikidata,
      openskimap,
      length,
      uses,
      source,
      lat,
      lon,
    };
    candidate.quality = qualityOf(candidate);
    const existing = seenOsm.get(source.key);
    if (existing) {
      for (const activity of activities) {
        if (!existing.activities.includes(activity)) existing.activities.push(activity);
      }
      continue;
    }
    const record = {
      ...candidate,
      activities: activities.map((use) => ({
        downhill: "alpine-skiing",
        nordic: "cross-country-skiing",
        skitour: "ski-touring",
        snow_park: "snowboarding",
      })[use]),
    };
    seenOsm.set(source.key, record);
    for (const activity of record.activities) {
      if (byActivity[activity]) byActivity[activity].push(record);
    }
  }

  const pools = {};
  for (const activity of SKI_ACTIVITY_IDS) {
    const candidates = byActivity[activity];
    const byCountry = new Map();
    for (const candidate of candidates) {
      const list = byCountry.get(candidate.country) ?? [];
      list.push(candidate);
      byCountry.set(candidate.country, list);
    }
    for (const list of byCountry.values()) {
      list.sort((left, right) => right.quality - left.quality);
    }
    const countries = [...byCountry.keys()].sort();
    const limit = Math.max(60, targets[activity] * 3);
    const selected = [];
    let round = 0;
    while (selected.length < limit) {
      let progress = false;
      for (const country of countries) {
        const list = byCountry.get(country);
        if (round >= list.length) continue;
        selected.push(list[round]);
        progress = true;
        if (selected.length >= limit) break;
      }
      if (!progress) break;
      round += 1;
    }
    pools[activity] = selected;
  }

  return {
    pools,
    stats: {
      totalRows: total,
      malformedRows: malformed,
      uniqueSourceCandidates: seenOsm.size,
      candidatesByActivity: Object.fromEntries(
        SKI_ACTIVITY_IDS.map((id) => [id, byActivity[id].length]),
      ),
      poolByActivity: Object.fromEntries(
        SKI_ACTIVITY_IDS.map((id) => [id, pools[id].length]),
      ),
    },
  };
}

function decodeXml(value) {
  return value
    .replaceAll("&quot;", '"')
    .replaceAll("&apos;", "'")
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&amp;", "&");
}

function parseElements(xml) {
  const result = new Map();
  const pattern = /<(node|way|relation) id="(\d+)"[^>]*>([\s\S]*?)<\/\1>/g;
  let match;
  while ((match = pattern.exec(xml))) {
    const [, type, id, body] = match;
    const tags = {};
    for (const tag of body.matchAll(/<tag k="([^"]+)" v="([^"]*)"\/>/g)) {
      tags[decodeXml(tag[1])] = decodeXml(tag[2]);
    }
    result.set(`${type}/${id}`, tags);
  }
  return result;
}

async function fetchChunk(entries) {
  const url = new URL(`https://api.openstreetmap.org/api/0.6/${entries[0].type}s`);
  url.searchParams.set(`${entries[0].type}s`, entries.map((entry) => entry.id).join(","));
  let lastError;
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    try {
      const response = await fetch(url, {
        headers: { "user-agent": USER_AGENT, accept: "application/xml" },
        signal: AbortSignal.timeout(45000),
      });
      if (response.status === 429 || response.status >= 500) {
        throw new Error(`HTTP ${response.status}`);
      }
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return parseElements(await response.text());
    } catch (error) {
      lastError = error;
      await new Promise((resolve) => setTimeout(resolve, attempt * 2000));
    }
  }
  throw lastError;
}

async function fetchOsmTags(entries) {
  const result = new Map();
  const byType = { node: [], way: [], relation: [] };
  for (const entry of entries) byType[entry.type].push(entry);
  const failures = [];
  for (const [type, list] of Object.entries(byType)) {
    const unique = [...new Map(list.map((entry) => [entry.key, entry])).values()];
    const chunks = [];
    for (let index = 0; index < unique.length; index += 400) {
      chunks.push(unique.slice(index, index + 400));
    }
    let cursor = 0;
    const workers = Array.from({ length: Math.min(3, chunks.length) }, async () => {
      while (cursor < chunks.length) {
        const chunk = chunks[cursor];
        cursor += 1;
        try {
          const tags = await fetchChunk(chunk);
          for (const entry of chunk) result.set(entry.key, tags.get(entry.key) ?? null);
        } catch (error) {
          failures.push({ type, error: error.message, count: chunk.length });
          for (const entry of chunk) result.set(entry.key, null);
        }
        await new Promise((resolve) => setTimeout(resolve, 150));
      }
    });
    await Promise.all(workers);
  }
  return { tags: result, failures };
}

function activitiesFromTags(tags) {
  const activities = [];
  const piste = clean(tags["piste:type"]).toLowerCase();
  if (piste === "snow_park") activities.push("snowboarding");
  if (piste === "skitour") activities.push("ski-touring");
  if (piste === "nordic") activities.push("cross-country-skiing");
  if (piste === "downhill") activities.push("alpine-skiing");
  if (clean(tags.route) === "ski" && !activities.includes("ski-touring")) {
    activities.push("ski-touring");
  }
  return activities.sort(
    (left, right) => PRIMARY_ORDER.indexOf(left) - PRIMARY_ORDER.indexOf(right),
  );
}

const FACILITY_TAGS = ["amenity", "building", "shop", "office", "craft", "harbour", "marina"];
const FACILITY_LEISURE = new Set([
  "marina",
  "slipway",
  "water_park",
  "sports_centre",
  "swimming_pool",
  "beach_resort",
  "horse_riding",
]);

function rejectedSkiTags(tags) {
  for (const key of FACILITY_TAGS) {
    if (tags[key]) return `facility tag ${key}=${tags[key]}`;
  }
  if (FACILITY_LEISURE.has(clean(tags.leisure))) {
    return `facility leisure=${tags.leisure}`;
  }
  if (/^(yes|true)$/i.test(clean(tags.indoor)) || clean(tags.location) === "indoor") {
    return "indoor ski facility";
  }
  return null;
}

function isClosed(tags) {
  if (/^(no|private)$/i.test(clean(tags.access))) return true;
  if (/^(yes|true)$/i.test(clean(tags.disused)) || /^(yes|true)$/i.test(clean(tags.abandoned))) {
    return true;
  }
  if (/^(closed|disused|abandoned|construction|proposed)$/i.test(clean(tags["piste:status"]))) {
    return true;
  }
  for (const key of ["proposed", "construction", "abandoned", "disused", "razed", "demolished"]) {
    if (tags[key] && !/^(no|false)$/i.test(clean(tags[key]))) return true;
  }
  return false;
}

function summaryFor(place) {
  const where =
    place.region && place.region !== "Countrywide"
      ? `${place.region}, ${place.country}`
      : place.country;
  const area = place.skiArea ? ` in the ${place.skiArea} ski area` : "";
  switch (place.activities[0]) {
    case "alpine-skiing":
      return `A named downhill ski run${area} in ${where}, mapped as a piste in OpenStreetMap and listed by OpenSkiMap.`;
    case "snowboarding":
      return `A named snow park${area} in ${where}, mapped as a snow park in OpenStreetMap and listed by OpenSkiMap.`;
    case "ski-touring":
      return `A named ski-touring route${area} in ${where}, mapped as a ski tour in OpenStreetMap and listed by OpenSkiMap.`;
    case "cross-country-skiing":
      return `A named cross-country ski trail${area} in ${where}, mapped as a Nordic piste in OpenStreetMap and listed by OpenSkiMap.`;
    default:
      return `A named ski run in ${where}, mapped in OpenStreetMap and listed by OpenSkiMap.`;
  }
}

function accessFor(activity) {
  switch (activity) {
    case "alpine-skiing":
      return "Ski within your ability and check lift operation, snow cover, avalanche forecast, closures and access rules before travelling. A mapped piste is not a condition report or a safety rating.";
    case "snowboarding":
      return "Check that the park is open, which features are built, the helmet and park rules, and the current snow and avalanche conditions. A mapped park is not a feature list or a safety rating.";
    case "ski-touring":
      return "Ski touring requires avalanche training, equipment and route judgement. Check the snowpack, forecast, access, closures and the current route with a qualified guide; a mapped ski tour is not a route guide or a safety rating.";
    case "cross-country-skiing":
      return "Check trail fees, grooming, snow cover, access and closures with the trail operator or land manager. A mapped Nordic trail is not a grooming report or a safety rating.";
    default:
      return "Check access, snow conditions and closures before travelling. A mapped run is not an operator or a safety check.";
  }
}

function existingIndex(places) {
  const clusters = new Map();
  const urls = new Set();
  for (const place of places) {
    for (const source of place.sources ?? []) {
      if (/openstreetmap\.org\/(?:node|way|relation)\/\d+/.test(source.url ?? "")) {
        urls.add(source.url);
      }
    }
    for (const activity of place.activities ?? []) {
      const key = normalizedName(place.name);
      const list = clusters.get(key) ?? [];
      list.push({ activity, coordinate: [place.lon, place.lat] });
      clusters.set(key, list);
    }
  }
  return { clusters, urls };
}

export async function importSkiRuns({
  existingPlaces = [],
  curatedPlaces = [],
  usedSlugs = new Set(),
  checkedAt = new Date().toISOString().slice(0, 10),
  targets = CONFIGURED_TARGETS,
} = {}) {
  const { pools, stats } = await readCandidates(targets);
  const candidates = [...new Map(
    SKI_ACTIVITY_IDS.flatMap((activity) => pools[activity]).map((candidate) => [
      candidate.source.key,
      candidate,
    ]),
  ).values()];

  console.log(
    `OpenSkiData candidates: ${candidates.length} (${SKI_ACTIVITY_IDS.map((id) => `${id} ${pools[id].length}`).join(", ")}). Verifying OSM tags…`,
  );
  const { tags: osmTags, failures } = await fetchOsmTags(
    candidates.map((candidate) => candidate.source),
  );

  const skip = {
    missingOsm: 0,
    noName: 0,
    genericName: 0,
    facilityName: 0,
    malformedName: 0,
    noSkiActivity: 0,
    closed: 0,
    facility: 0,
  };
  const verified = [];
  for (const candidate of candidates) {
    const tags = osmTags.get(candidate.source.key);
    if (!tags) {
      skip.missingOsm += 1;
      continue;
    }
    const name = cleanActivityName(tags.name);
    if (!name) {
      skip.noName += 1;
      continue;
    }
    if (genericActivityNameReason(name) || SKI_GENERIC.test(name)) {
      skip.genericName += 1;
      continue;
    }
    if (facilityNameReason(name)) {
      skip.facilityName += 1;
      continue;
    }
    if (malformedNameReason(name) || SKI_FACILITY.test(name)) {
      skip.malformedName += 1;
      continue;
    }
    if (name.length < 3 || !/\p{L}{2}/u.test(name)) {
      skip.malformedName += 1;
      continue;
    }
    const activities = activitiesFromTags(tags);
    if (!activities.length) {
      skip.noSkiActivity += 1;
      continue;
    }
    if (rejectedSkiTags(tags)) {
      skip.facility += 1;
      continue;
    }
    if (isClosed(tags)) {
      skip.closed += 1;
      continue;
    }
    verified.push({
      ...candidate,
      name,
      activities,
      tags,
      primary: activities[0],
      sourceId: SOURCE_ID[activities[0]],
    });
  }

  const existing = existingIndex([...curatedPlaces, ...existingPlaces]);
  const selected = new Map();
  const selectedByActivity = Object.fromEntries(SKI_ACTIVITY_IDS.map((id) => [id, 0]));
  const nearClusters = new Map(existing.clusters);

  function canAdd(candidate) {
    if (existing.urls.has(candidate.source.url)) return false;
    /* One page per named place, even when a downhill piste and a snow park at
       the same venue carry the same name. Two records would be a duplicate
       identity for a reader. */
    const list = nearClusters.get(normalizedName(candidate.name)) ?? [];
    return !list.some(
      (other) => distanceKm([candidate.lon, candidate.lat], other.coordinate) <= 2,
    );
  }

  function add(candidate) {
    selected.set(candidate.source.key, candidate);
    for (const activity of candidate.activities) {
      selectedByActivity[activity] += 1;
      const key = normalizedName(candidate.name);
      const list = nearClusters.get(key) ?? [];
      list.push({ activity, coordinate: [candidate.lon, candidate.lat] });
      nearClusters.set(key, list);
    }
  }

  for (const activity of PRIMARY_ORDER) {
    if (selectedByActivity[activity] >= targets[activity]) continue;
    const pool = verified
      .filter((candidate) => candidate.activities.includes(activity))
      .sort((left, right) => {
        const primary =
          Number(right.primary === activity) - Number(left.primary === activity);
        return primary || right.quality - left.quality;
      });
    const byCountry = new Map();
    for (const candidate of pool) {
      const list = byCountry.get(candidate.country) ?? [];
      list.push(candidate);
      byCountry.set(candidate.country, list);
    }
    const countries = [...byCountry.keys()].sort();
    let round = 0;
    while (selectedByActivity[activity] < targets[activity]) {
      let progress = false;
      for (const country of countries) {
        if (selectedByActivity[activity] >= targets[activity]) break;
        const list = byCountry.get(country);
        const candidate = list?.[round];
        if (!candidate) continue;
        progress = true;
        if (selected.has(candidate.source.key) || !canAdd(candidate)) continue;
        add(candidate);
      }
      if (!progress) break;
      round += 1;
    }
  }

  const places = [];
  for (const candidate of [...selected.values()].sort(
    (left, right) => left.name.localeCompare(right.name) || left.country.localeCompare(right.country),
  )) {
    const primary = candidate.activities[0];
    let slug = slugify(candidate.name);
    if (!slug) {
      slug = `ski-run-${createHash("sha1").update(candidate.source.url).digest("hex").slice(0, 10)}`;
    }
    if (usedSlugs.has(slug)) slug = `${slug}-${slugify(candidate.country)}`;
    const base = slug;
    let suffix = 2;
    while (usedSlugs.has(slug)) {
      slug = `${base}-${suffix}`;
      suffix += 1;
    }
    const region = candidate.region || "Countrywide";
    const sources = [
      {
        label: "OpenStreetMap piste",
        url: candidate.source.url,
        license: "ODbL 1.0",
        kind: "map",
      },
      {
        label: "OpenSkiMap / OpenSkiData",
        url: candidate.openskimap,
        license: "ODbL 1.0",
        kind: "reference",
      },
    ];
    const external = {};
    if (candidate.website) external.website = candidate.website;
    if (candidate.wikidata) external.wikidata = candidate.wikidata;
    const place = {
      slug,
      name: candidate.name,
      activities: candidate.activities,
      country: candidate.country,
      region,
      lat: Math.round(candidate.lat * 100000) / 100000,
      lon: Math.round(candidate.lon * 100000) / 100000,
      summary: summaryFor({ ...candidate, region }),
      access: accessFor(primary),
      checkedAt,
      sources,
      ...(Object.keys(external).length ? { external } : {}),
      osm: {
        type: candidate.source.type,
        id: candidate.source.id,
        sourceId: candidate.sourceId,
        sourceElements: 1,
      },
    };
    const verdict = activityVerdict(place);
    if (verdict.status !== "published") {
      continue;
    }
    usedSlugs.add(slug);
    places.push(place);
  }

  return {
    places,
    stats: {
      ...stats,
      verified: verified.length,
      selected: places.length,
      byActivity: selectedByActivity,
      osmFetchFailures: failures,
      skipped: skip,
    },
  };
}
