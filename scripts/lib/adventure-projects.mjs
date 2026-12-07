/**
 * Adventure Projects API adapters.
 *
 * The five sites expose the same lat/lon-oriented Data API shape. A key is
 * required for every site. This module never scrapes a site page: it builds
 * the documented API request, validates the documented JSON response, and
 * normalises only fields the response actually returned.
 *
 * The API has no bulk export. Collection therefore walks a configurable
 * lat/lon grid with the API's 200-mile maximum radius. A cell that returns the
 * full 500-record page is split into four smaller cells until it is no longer
 * saturated or the depth limit is reached. Every cell's request count and
 * saturation state is reported so coverage is auditable.
 */

export const ADVENTURE_PROJECTS_SOURCES = Object.freeze([
  {
    id: "mountain-project",
    label: "Mountain Project",
    shortLabel: "Mountain Project",
    domain: "www.mountainproject.com",
    endpoint: "https://www.mountainproject.com/data/get-routes-for-lat-lon",
    docsUrl: "https://www.mountainproject.com/data",
    env: "MOUNTAIN_PROJECT_API_KEY",
    activity: "climbing",
    collection: "routes",
    slugPrefix: "mp",
  },
  {
    id: "mtb-project",
    label: "MTB Project",
    shortLabel: "MTB Project",
    domain: "www.mtbproject.com",
    endpoint: "https://www.mtbproject.com/data/get-trails",
    docsUrl: "https://www.mtbproject.com/data",
    env: "MTB_PROJECT_API_KEY",
    activity: "mountain-biking",
    collection: "trails",
    slugPrefix: "mtb",
  },
  {
    id: "powder-project",
    label: "Powder Project",
    shortLabel: "Powder Project",
    domain: "www.powderproject.com",
    endpoint: "https://www.powderproject.com/data/get-trails",
    docsUrl: "https://www.powderproject.com/data",
    env: "POWDER_PROJECT_API_KEY",
    activity: "backcountry-skiing",
    collection: "trails",
    slugPrefix: "powder",
  },
  {
    id: "hiking-project",
    label: "Hiking Project",
    shortLabel: "Hiking Project",
    domain: "www.hikingproject.com",
    endpoint: "https://www.hikingproject.com/data/get-trails",
    docsUrl: "https://www.hikingproject.com/data",
    env: "HIKING_PROJECT_API_KEY",
    activity: "hiking",
    collection: "trails",
    slugPrefix: "hike",
  },
  {
    id: "trail-run-project",
    label: "Trail Run Project",
    shortLabel: "Trail Run Project",
    domain: "www.trailrunproject.com",
    endpoint: "https://www.trailrunproject.com/data/get-trails",
    docsUrl: "https://www.trailrunproject.com/data",
    env: "TRAIL_RUN_PROJECT_API_KEY",
    activity: "trail-running",
    collection: "trails",
    slugPrefix: "trailrun",
  },
]);

export const ADVENTURE_PROJECT_IDS = ADVENTURE_PROJECTS_SOURCES.map(
  (source) => source.id,
);

const COLLECTION_KEYS = {
  routes: "routes",
  trails: "trails",
};

const USER_AGENT =
  "TerraneAdventureProjectsCollector/1.0 (+https://github.com/NightwavesStudios/terrane)";

const API_HEADERS = Object.freeze({
  Accept: "application/json",
  "User-Agent": USER_AGENT,
});

const MAX_RADIUS_MILES = 200;
const MAX_RESULTS = 500;

export function sourceById(id) {
  return ADVENTURE_PROJECTS_SOURCES.find((source) => source.id === id);
}

export function keyForSource(source, env = process.env) {
  const value = env?.[source.env];
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

export function endpointUrl(
  source,
  { lat, lon, maxDistance = 10, maxResults = 1, key = null } = {},
) {
  const url = new URL(source.endpoint);
  if (Number.isFinite(lat)) url.searchParams.set("lat", String(lat));
  if (Number.isFinite(lon)) url.searchParams.set("lon", String(lon));
  url.searchParams.set("maxDistance", String(maxDistance));
  url.searchParams.set("maxResults", String(maxResults));
  if (key) url.searchParams.set("key", key);
  return url.toString();
}

/**
 * An API URL with the key removed, suitable for logs and committed reports.
 * The request itself still uses the exact URL.
 */
export function redactedUrl(url) {
  try {
    const parsed = new URL(url);
    if (parsed.searchParams.has("key")) parsed.searchParams.set("key", "REDACTED");
    return parsed.toString();
  } catch {
    return String(url);
  }
}

function responseBodyText(text) {
  /* Keep the exact response body for the evidence report, but never allow an
     unexpectedly huge error page to bloat the committed JSON. API responses
     are small; this is only a safety cap. */
  return typeof text === "string" ? text.slice(0, 12_000) : "";
}

function selectedHeaders(headers) {
  const wanted = [
    "content-type",
    "date",
    "server",
    "x-ap-request-id",
    "x-envoy-decorator-operation",
    "x-envoy-upstream-service-time",
  ];
  return Object.fromEntries(
    wanted
      .map((name) => [name, headers.get(name)])
      .filter(([, value]) => value !== null),
  );
}

export async function requestAdventureProjects(source, options = {}) {
  const {
    lat,
    lon,
    maxDistance = 10,
    maxResults = 1,
    key = null,
    timeoutMs = 25_000,
    fetchImpl = fetch,
  } = options;
  const url = endpointUrl(source, { lat, lon, maxDistance, maxResults, key });
  const started = Date.now();

  let response;
  try {
    response = await fetchImpl(url, {
      method: "GET",
      headers: API_HEADERS,
      redirect: "manual",
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (error) {
    return {
      source: source.id,
      label: source.label,
      request: {
        method: "GET",
        url: redactedUrl(url),
        headers: API_HEADERS,
      },
      response: null,
      error: error instanceof Error ? error.message : String(error),
      elapsedMs: Date.now() - started,
      access: "network-error",
      recordCount: 0,
    };
  }

  const text = await response.text();
  let payload = null;
  try {
    payload = JSON.parse(text);
  } catch {
    payload = null;
  }
  const bodyMessage =
    payload && typeof payload.message === "string" ? payload.message : null;
  const collection = COLLECTION_KEYS[source.collection] ?? source.collection;
  const records = Array.isArray(payload?.[collection])
    ? payload[collection]
    : Array.isArray(payload?.data)
      ? payload.data
      : null;
  const success = payload?.success;

  let access = "unexpected-response";
  if (response.ok && success !== 0 && records) access = "available";
  else if (response.status === 401 || response.status === 403) {
    access = bodyMessage && /invalid key/i.test(bodyMessage)
      ? "credential-required"
      : "forbidden";
  } else if (response.status === 404) access = "endpoint-retired";
  else if (response.status === 429) access = "rate-limited";

  return {
    source: source.id,
    label: source.label,
    request: {
      method: "GET",
      url: redactedUrl(url),
      headers: API_HEADERS,
    },
    response: {
      status: response.status,
      statusText: response.statusText,
      headers: selectedHeaders(response.headers),
      body: responseBodyText(text),
    },
    elapsedMs: Date.now() - started,
    access,
    recordCount: records?.length ?? 0,
  };
}

/**
 * Fetch one documented page. A keyed 200 with a malformed body is a failure,
 * not an empty result: the collector must never turn an API error into a
 * silent zero-record claim.
 */
export async function fetchAdventureProjectsPage(source, options = {}) {
  const result = await requestAdventureProjects(source, options);
  if (result.access !== "available") {
    const message =
      result.response?.body?.trim() ||
      result.error ||
      `${source.label} returned ${result.response?.status ?? "no response"}`;
    const error = new Error(`${source.label} API unavailable: ${message}`);
    error.code = result.access;
    error.result = result;
    throw error;
  }
  return { result, payload: JSON.parse(result.response.body) };
}

function numberOrNull(value) {
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function cleanText(value) {
  return typeof value === "string" ? value.replace(/\s+/g, " ").trim() : "";
}

function normalizedName(value) {
  return cleanText(value)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function haversineKm(left, right) {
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

export function activityFor(source, raw = {}) {
  const type = cleanText(raw.type).toLowerCase();
  if (source.id === "mountain-project") {
    if (/\bsport\b/.test(type)) return "sport-climbing";
    if (/\btrad\b/.test(type)) return "trad-climbing";
    if (/\bboulder/.test(type)) return "bouldering";
    if (/\balpine\b/.test(type)) return "alpine-climbing";
    if (/\bice\b/.test(type)) return "ice-climbing";
    if (/\bmixed\b/.test(type)) return "mixed-climbing";
    return null;
  }
  if (source.id === "hiking-project") return "hiking";
  if (source.id === "mtb-project") return "mountain-biking";
  if (source.id === "trail-run-project") return "trail-running";
  if (source.id === "powder-project") {
    if (/snowboard/.test(type)) return "snowboarding";
    if (/nordic|cross.?country/.test(type)) return "cross-country-skiing";
    if (/ski area|alpine/.test(type)) return "alpine-skiing";
    if (/tour/.test(type)) return "ski-touring";
    return "backcountry-skiing";
  }
  return null;
}

function allowedSourceUrl(source, value) {
  try {
    const url = new URL(value);
    if (url.protocol !== "https:") return null;
    const host = url.hostname.toLowerCase().replace(/^www\./, "");
    const allowed = source.domain.toLowerCase().replace(/^www\./, "");
    return host === allowed || host.endsWith(`.${allowed}`) ? url.toString() : null;
  } catch {
    return null;
  }
}

/**
 * Convert one API record into the activity-place shape. Missing or malformed
 * source data is rejected with a reason; no field is inferred or backfilled.
 */
export function normalizeAdventureProjectRecord(source, raw, { fetchedAt } = {}) {
  const sourceId = raw?.id === undefined || raw?.id === null
    ? ""
    : String(raw.id).trim();
  if (!sourceId) return { error: "missing_source_id" };
  const name = cleanText(raw?.name);
  if (!name) return { error: "missing_name" };
  const lat = numberOrNull(raw?.latitude ?? raw?.lat);
  const lon = numberOrNull(raw?.longitude ?? raw?.lon);
  if (
    lat === null ||
    lon === null ||
    lat < -90 ||
    lat > 90 ||
    lon < -180 ||
    lon > 180 ||
    (lat === 0 && lon === 0)
  ) {
    return { error: "missing_or_invalid_location" };
  }
  const activity = activityFor(source, raw);
  if (!activity) return { error: "unsupported_activity_type" };
  const sourceUrl = allowedSourceUrl(source, raw?.url);
  if (!sourceUrl) return { error: "missing_or_invalid_source_url" };

  const region = cleanText(raw.location) || "Unknown region";
  const country = cleanText(raw.country) || "Unknown";
  const summary =
    cleanText(raw.summary) ||
    `${source.label} source record for ${name}. The source does not provide a description in this response.`;
  const checkedAt =
    fetchedAt && /^\d{4}-\d{2}-\d{2}$/.test(fetchedAt.slice(0, 10))
      ? fetchedAt.slice(0, 10)
      : new Date().toISOString().slice(0, 10);

  return {
    record: {
      slug: `${source.slugPrefix}-${sourceId}`,
      name,
      activities: [activity],
      country,
      region,
      lat,
      lon,
      summary,
      access:
        "Check the exact source page for current access, closures, conditions and permissions before setting out. This is a source record, not a field check.",
      checkedAt,
      sources: [
        {
          label: source.label,
          url: sourceUrl,
          license: "Adventure Projects API source terms",
          kind: "reference",
        },
      ],
      external: { website: sourceUrl },
      adventureProjects: {
        source: source.id,
        sourceId,
        apiUrl: source.endpoint,
        fetchedAt: fetchedAt ?? new Date().toISOString(),
        rawType: cleanText(raw.type) || null,
        difficulty: cleanText(raw.difficulty) || cleanText(raw.rating) || null,
        length: numberOrNull(raw.length),
        ascent: numberOrNull(raw.ascent),
        descent: numberOrNull(raw.descent),
        high: numberOrNull(raw.high),
        low: numberOrNull(raw.low),
      },
    },
  };
}

export function dedupeAdventureProjectRecords(records, existingPlaces = []) {
  const bySourceUrl = new Map();
  const byName = new Map();
  for (const place of existingPlaces) {
    for (const source of place.sources ?? []) {
      if (source?.url) bySourceUrl.set(source.url, place);
    }
    for (const activity of place.activities ?? []) {
      const key = `${normalizedName(place.name)}|${activity}`;
      const list = byName.get(key) ?? [];
      list.push(place);
      byName.set(key, list);
    }
  }

  const accepted = [];
  const duplicates = [];
  const seen = new Set();
  for (const record of records) {
    if (seen.has(record.slug)) {
      duplicates.push({ slug: record.slug, duplicateOf: record.slug });
      continue;
    }
    seen.add(record.slug);

    const source = record.sources?.[0];
    const exact = source?.url ? bySourceUrl.get(source.url) : null;
    if (exact) {
      duplicates.push({ slug: record.slug, duplicateOf: exact.slug });
      continue;
    }

    const activity = record.activities?.[0];
    const named = byName.get(`${normalizedName(record.name)}|${activity}`) ?? [];
    const near = named.find((place) => {
      if (
        !Number.isFinite(place.lat) ||
        !Number.isFinite(place.lon) ||
        place.lat === 0 ||
        place.lon === 0
      ) {
        return false;
      }
      return haversineKm(record, place) <= 0.05;
    });
    if (near) {
      duplicates.push({ slug: record.slug, duplicateOf: near.slug });
      continue;
    }
    accepted.push(record);
  }
  return { accepted, duplicates };
}

/** A 4-degree grid with a 200-mile search radius overlaps at every latitude. */
export function coverageCells({
  minLat = -90,
  maxLat = 90,
  minLon = -180,
  maxLon = 180,
  step = 4,
} = {}) {
  if (!(step > 0)) throw new Error("Grid step must be positive.");
  const cells = [];
  const latHalf = step / 2;
  const lonHalf = step / 2;
  for (let lat = minLat + latHalf; lat < maxLat; lat += step) {
    for (let lon = minLon + lonHalf; lon < maxLon; lon += step) {
      cells.push({
        lat: Math.round(lat * 1e6) / 1e6,
        lon: Math.round(lon * 1e6) / 1e6,
        radiusMiles: MAX_RADIUS_MILES,
      });
    }
  }
  return cells;
}

function offsetMiles(cell, northMiles, eastMiles) {
  const lat = cell.lat + northMiles / 69;
  const cos = Math.max(0.15, Math.cos((cell.lat * Math.PI) / 180));
  const lon = cell.lon + eastMiles / (69 * cos);
  return {
    lat: Math.round(lat * 1e6) / 1e6,
    lon: Math.round((((lon + 540) % 360) - 180) * 1e6) / 1e6,
    radiusMiles: Math.max(25, cell.radiusMiles / 2),
  };
}

/**
 * Collect one source over a grid. A saturated page is split recursively so a
 * dense cell cannot silently stop at the API's 500-record page size.
 */
export async function collectAdventureProjectSource(source, {
  key,
  cells = coverageCells(),
  fetchPage = fetchAdventureProjectsPage,
  maxDepth = 4,
  maxRequests = 20_000,
  onProgress = null,
  delayMs = 0,
} = {}) {
  if (!key) {
    return {
      source: source.id,
      status: "credential-required",
      records: [],
      cells: 0,
      requests: 0,
      saturated: 0,
      errors: [],
    };
  }

  const records = [];
  const errors = [];
  const rejected = [];
  let requests = 0;
  let saturated = 0;

  const walk = async (cell, depth) => {
    if (requests >= maxRequests) {
      throw new Error(
        `${source.label} collection exceeded the ${maxRequests}-request safety limit.`,
      );
    }
    requests += 1;
    let page;
    try {
      page = await fetchPage(source, {
        lat: cell.lat,
        lon: cell.lon,
        maxDistance: Math.min(MAX_RADIUS_MILES, Math.round(cell.radiusMiles)),
        maxResults: MAX_RESULTS,
        key,
      });
    } catch (error) {
      errors.push({
        lat: cell.lat,
        lon: cell.lon,
        depth,
        message: error instanceof Error ? error.message : String(error),
      });
      return;
    }
    const raw = page.payload?.[source.collection] ?? [];
    for (const item of raw) {
      const normalized = normalizeAdventureProjectRecord(source, item, {
        fetchedAt: new Date().toISOString(),
      });
      if (normalized.record) records.push(normalized.record);
      else rejected.push({ sourceId: item?.id, reason: normalized.error });
    }
    if (onProgress) onProgress({ source: source.id, cell, depth, returned: raw.length });
    if (raw.length >= MAX_RESULTS) {
      if (depth >= maxDepth) {
        saturated += 1;
        errors.push({
          lat: cell.lat,
          lon: cell.lon,
          depth,
          reason: "saturated_at_max_depth",
          returned: raw.length,
        });
        return;
      }
      const north = offsetMiles(cell, cell.radiusMiles / 2, 0);
      const south = offsetMiles(cell, -cell.radiusMiles / 2, 0);
      const east = offsetMiles(cell, 0, cell.radiusMiles / 2);
      const west = offsetMiles(cell, 0, -cell.radiusMiles / 2);
      for (const child of [north, south, east, west]) {
        await walk(child, depth + 1);
        if (delayMs > 0) await new Promise((resolve) => setTimeout(resolve, delayMs));
      }
    }
  };

  for (const cell of cells) {
    await walk(cell, 0);
    if (delayMs > 0) await new Promise((resolve) => setTimeout(resolve, delayMs));
  }

  const dedupedById = new Map();
  for (const record of records) dedupedById.set(record.slug, record);

  return {
    source: source.id,
    status: errors.length ? "partial" : "available",
    records: [...dedupedById.values()],
    cells: cells.length,
    requests,
    saturated,
    errors,
    rejected,
  };
}

export { API_HEADERS, MAX_RADIUS_MILES, MAX_RESULTS, USER_AGENT };
