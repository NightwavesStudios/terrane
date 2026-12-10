/**
 * Build the global summit layer from Wikidata.
 *
 * The published catalogue used to be only complete publisher rosters, most of
 * them British or north-eastern US hills. This pass adds the mountains an open
 * source actually indexes worldwide: every Wikidata mountain with a recorded
 * prominence of at least 300 m and a usable coordinate, elevation and country.
 * It publishes nothing that the source does not state.
 *
 * The standard-route bucket (hike / scramble / mountaineering) is not a guess.
 * Wikidata links most mountains to an English Wikipedia article, whose mountain
 * infobox records `easiest_route`; that phrase is kept on the record and shown
 * with its source link. A blank or unrecognised phrase stays unknown.
 *
 * Usage:
 *   node scripts/sync-world-summits.mjs
 *   node scripts/sync-world-summits.mjs --input /path/to/saved-sparql.json
 *   node scripts/sync-world-summits.mjs --routes-cache /tmp/routes.json
 *   node scripts/sync-world-summits.mjs --skip-wikipedia
 *
 * The query runs in three prominence bands because one query over every
 * qualifying mountain exceeds the Wikidata Query Service's 60-second limit.
 * The bands are disjoint and cover 300 m and above.
 */
import { readFile, writeFile } from "node:fs/promises";
import process from "node:process";
import { createServer } from "vite";

const MIN_PROMINENCE_M = 300;
const MAX_ELEVATION_M = 9000;
const MIN_ELEVATION_M = 1;
const WIKIPEDIA_BATCH = 50;
const WIKIPEDIA_DELAY_MS = 3_000;
const WIKIPEDIA_ENDPOINT = "https://en.wikipedia.org/w/api.php";
const DATA_FILE = "data/world-summits.json";
const MODULE_FILE = "src/data/worldSummits.ts";
const REPORT_FILE = "data/world-summits-report.json";

const ENDPOINT = "https://query.wikidata.org/sparql";
const PROMINENCE_BANDS = [
  { minM: 1000, maxM: null },
  { minM: 500, maxM: 1000 },
  { minM: 300, maxM: 500 },
];

/** Statement units are kept, so a value recorded in feet converts to metres. */
function bandQuery({ minM, maxM }) {
  const minFt = (minM / 0.3048).toFixed(2);
  const maxMetres = maxM === null ? "" : ` && ?promAmount < ${maxM}`;
  const maxFeet =
    maxM === null ? "" : ` && ?promAmount < ${(maxM / 0.3048).toFixed(2)}`;
  return `SELECT ?item ?itemLabel ?coord ?elevAmount ?elevUnit ?promAmount ?promUnit ?countryLabel ?cc ?rangeLabel ?article WHERE {
  ?item wdt:P31/wdt:P279* wd:Q8502 ; wdt:P625 ?coord .
  ?item p:P2660 ?ps . ?ps psv:P2660 ?pv .
  ?pv wikibase:quantityAmount ?promAmount ; wikibase:quantityUnit ?promUnit .
  FILTER((?promUnit = wd:Q11573 && ?promAmount >= ${minM}${maxMetres}) || (?promUnit = wd:Q3710 && ?promAmount >= ${minFt}${maxFeet}))
  OPTIONAL {
    ?item p:P2044 ?es . ?es psv:P2044 ?ev .
    ?ev wikibase:quantityAmount ?elevAmount ; wikibase:quantityUnit ?elevUnit .
    FILTER(?elevUnit IN (wd:Q11573, wd:Q3710))
  }
  OPTIONAL {
    ?item wdt:P17 ?ci . ?ci rdfs:label ?countryLabel .
    FILTER(LANG(?countryLabel) = "en")
    OPTIONAL { ?ci wdt:P297 ?cc }
  }
  OPTIONAL {
    ?item wdt:P4552 ?ri . ?ri rdfs:label ?rangeLabel .
    FILTER(LANG(?rangeLabel) = "en")
  }
  OPTIONAL { ?article schema:about ?item ; schema:isPartOf <https://en.wikipedia.org/> }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "en". }
}
LIMIT 20000`;
}

async function fetchBands() {
  const rows = [];
  for (let index = 0; index < PROMINENCE_BANDS.length; index += 1) {
    if (index > 0) {
      // WDQS asks for at most one request a minute while it is under load.
      await new Promise((resolve) => setTimeout(resolve, 65_000));
    }
    const band = PROMINENCE_BANDS[index];
    console.log(
      `Fetching ${band.minM}${band.maxM === null ? "+" : `–${band.maxM}`} m prominence…`,
    );
    rows.push(...(await fetchSparql(ENDPOINT, bandQuery(band))));
  }
  return rows;
}

function argument(name) {
  const index = process.argv.indexOf(name);
  return index >= 0 ? process.argv[index + 1] : null;
}

const hasFlag = (name) => process.argv.includes(name);

function qidOf(binding) {
  return binding?.value?.split("/").pop() ?? "";
}

function numeric(binding) {
  return binding ? Number(binding.value) : NaN;
}

/** Metres from a Wikidata statement's unit; OpenLink has no unit binding. */
function metres(amount, unit) {
  const value = numeric(amount);
  if (!Number.isFinite(value)) return NaN;
  return unit?.value?.endsWith("Q3710") ? value * 0.3048 : value;
}

/** Wikidata uses Point(lon lat); the OpenLink mirror uses POINT(lon lat). */
function parsePoint(value) {
  const match = value.match(/point\(\s*(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)\s*\)/i);
  if (!match) return null;
  const lon = Number(match[1]);
  const lat = Number(match[2]);
  if (
    !Number.isFinite(lat) ||
    !Number.isFinite(lon) ||
    lat < -90 ||
    lat > 90 ||
    lon < -180 ||
    lon > 180
  ) {
    return null;
  }
  return { lat, lon };
}

function normalizeTitle(value) {
  return value.replace(/_/g, " ").replace(/\s+/g, " ").trim().toLowerCase();
}

function articleTitle(url) {
  try {
    const decoded = decodeURIComponent(url.split("/wiki/")[1] ?? "");
    return decoded.replace(/_/g, " ").trim();
  } catch {
    return "";
  }
}

async function fetchSparql(endpoint, query) {
  let lastError;
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: {
          "content-type": "application/x-www-form-urlencoded",
          accept: "application/sparql-results+json",
          "user-agent":
            "Terrane/0.1 (global summit layer; contact via project repository)",
        },
        body: new URLSearchParams({ query }),
        signal: AbortSignal.timeout(180_000),
      });
      if (!response.ok) {
        throw new Error(`SPARQL endpoint returned HTTP ${response.status}`);
      }
      const text = await response.text();
      if (!text.trim().startsWith("{")) {
        throw new Error(`SPARQL endpoint returned non-JSON: ${text.slice(0, 160)}`);
      }
      const payload = JSON.parse(text);
      if (!Array.isArray(payload.results?.bindings)) {
        throw new Error("SPARQL response has no results.bindings");
      }
      return payload.results.bindings;
    } catch (error) {
      lastError = error;
      console.warn(`SPARQL attempt ${attempt}/3 failed: ${error.message}`);
      if (attempt < 3) {
        await new Promise((resolve) => setTimeout(resolve, attempt * 20_000));
      }
    }
  }
  throw lastError;
}

/** One record per Wikidata item, choosing deterministic source values. */
function recordsFromBindings(bindings) {
  const grouped = new Map();
  for (const binding of bindings) {
    const qid = qidOf(binding.item);
    if (!qid) continue;
    const entry = grouped.get(qid) ?? {
      qid,
      names: new Set(),
      coords: [],
      countries: new Set(),
      countryCodes: new Set(),
      ranges: new Set(),
      articles: new Set(),
      prominences: [],
      elevations: [],
    };
    const name = binding.itemLabel?.value?.trim();
    if (name) entry.names.add(name);
    const coord = parsePoint(binding.coord?.value ?? "");
    if (coord) entry.coords.push(coord);
    const country = binding.countryLabel?.value?.trim();
    if (country) entry.countries.add(country);
    const code = binding.cc?.value?.trim().toUpperCase();
    if (code) entry.countryCodes.add(code);
    const range = binding.rangeLabel?.value?.trim();
    if (range) entry.ranges.add(range);
    const article = binding.article?.value?.trim();
    if (article) entry.articles.add(article);
    const prominence = binding.prom
      ? numeric(binding.prom)
      : metres(binding.promAmount, binding.promUnit);
    if (Number.isFinite(prominence)) entry.prominences.push(prominence);
    const elevation = binding.elev
      ? numeric(binding.elev)
      : metres(binding.elevAmount, binding.elevUnit);
    if (Number.isFinite(elevation)) entry.elevations.push(elevation);
    grouped.set(qid, entry);
  }

  return [...grouped.values()].map((entry) => {
    const names = [...entry.names].sort((a, b) => a.localeCompare(b));
    const coords = entry.coords
      .map((coord) => `${coord.lat.toFixed(7)}|${coord.lon.toFixed(7)}`)
      .sort();
    const [lat, lon] = (coords[0] ?? "").split("|").map(Number);
    return {
      qid: entry.qid,
      name: names[0] ?? "",
      lat,
      lon,
      country: [...entry.countries].sort((a, b) => a.localeCompare(b))[0] ?? "",
      // A border peak can carry two country statements; do not pair one
      // country's name with another country's code in a slug suffix.
      countryCode:
        entry.countries.size === 1 && entry.countryCodes.size === 1
          ? [...entry.countryCodes][0] ?? ""
          : "",
      range: [...entry.ranges].sort((a, b) => a.localeCompare(b))[0] ?? "",
      article:
        [...entry.articles].sort((a, b) => a.localeCompare(b))[0] ?? "",
      prominenceM: Math.max(...entry.prominences),
      elevationM: Math.max(...entry.elevations),
    };
  });
}

function normalizedName(name) {
  return name
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9 ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** The infobox field, including a value continued on the next line. */
function easiestRoute(wikitext) {
  const lines = wikitext.split("\n");
  for (let index = 0; index < lines.length; index += 1) {
    const match = lines[index].match(
      /^\s*\|\s*easiest[_\s]route\s*=\s*(.*)$/i,
    );
    if (!match) continue;
    let value = match[1];
    for (let next = index + 1; next < lines.length && next <= index + 4; next += 1) {
      const line = lines[next];
      if (/^\s*(\||\}\})/.test(line)) break;
      value += ` ${line.trim()}`;
    }
    return value;
  }
  return "";
}

async function wikipediaBatch(titles) {
  const body = new URLSearchParams({
    action: "query",
    prop: "revisions",
    rvprop: "content",
    rvslots: "main",
    rvsection: "0",
    format: "json",
    formatversion: "2",
    redirects: "1",
    titles: titles.join("|"),
  });
  let lastError;
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    try {
      const response = await fetch(WIKIPEDIA_ENDPOINT, {
        method: "POST",
        headers: {
          "content-type": "application/x-www-form-urlencoded",
          accept: "application/json",
          "user-agent":
            "Terrane/0.1 (summit route enrichment; contact via project repository)",
        },
        body,
        signal: AbortSignal.timeout(60_000),
      });
      if (response.status === 429) {
        const retryAfter = Number(response.headers.get("retry-after")) || 20;
        throw new Error(`Wikipedia rate-limited; retry after ${retryAfter}s`);
      }
      if (!response.ok) {
        throw new Error(`Wikipedia returned HTTP ${response.status}`);
      }
      const payload = await response.json();
      if (!payload.query) throw new Error("Wikipedia response has no query");
      return payload.query;
    } catch (error) {
      lastError = error;
      if (attempt < 3) {
        const wait = /retry after (\d+)s/.exec(error.message);
        await new Promise((resolve) =>
          setTimeout(resolve, wait ? Number(wait[1]) * 1_000 + 2_000 : 10_000),
        );
      }
    }
  }
  throw lastError;
}

/**
 * Read the English Wikipedia `easiest_route` field for every record that has
 * an article. Blank fields stay blank; nothing is inferred from the article
 * title or the mountain's height.
 */
async function enrichRoutes(records, cache, cachePath) {
  const index = new Map();
  for (const record of records) {
    const title = articleTitle(record.article);
    if (!title) continue;
    index.set(normalizeTitle(title), { qid: record.qid, title });
  }
  const queue = [...index.values()];
  let requests = 0;
  let pages = 0;
  let routes = 0;
  let failedBatches = 0;
  let lastError = "";

  async function saveCache() {
    if (!cachePath) return;
    await writeFile(cachePath, `${JSON.stringify(cache)}\n`, "utf8");
  }

  for (let start = 0; start < queue.length; start += WIKIPEDIA_BATCH) {
    const batch = queue.slice(start, start + WIKIPEDIA_BATCH);
    const pending = batch.filter((entry) => !(entry.qid in cache));
    if (!pending.length) continue;
    let query;
    try {
      query = await wikipediaBatch(pending.map((entry) => entry.title));
    } catch (error) {
      // Wikipedia is best-effort enrichment. Keep the records unclassified and
      // finish the layer rather than losing a whole sync to a rate limit.
      failedBatches += 1;
      lastError = error.message;
      console.warn(`Wikipedia batch skipped: ${error.message}`);
      await new Promise((resolve) => setTimeout(resolve, 5_000));
      continue;
    }
    requests += 1;
    for (const entry of query.normalized ?? []) {
      const hit = index.get(normalizeTitle(entry.from));
      if (hit) index.set(normalizeTitle(entry.to), hit);
    }
    for (const entry of query.redirects ?? []) {
      const hit = index.get(normalizeTitle(entry.from));
      if (hit) index.set(normalizeTitle(entry.to), hit);
    }
    for (const page of query.pages ?? []) {
      if (page.missing) continue;
      const hit = index.get(normalizeTitle(page.title));
      if (!hit) continue;
      pages += 1;
      const wikitext =
        page.revisions?.[0]?.slots?.main?.content ??
        page.revisions?.[0]?.slots?.main?.["*"] ??
        "";
      const raw = easiestRoute(wikitext);
      // Cache a blank field too: the next run must not ask for this article
      // again just because the infobox has no easiest_route.
      cache[hit.qid] = raw.trim() ? raw : "";
      if (raw.trim()) routes += 1;
    }
    await saveCache();
    if (start % (WIKIPEDIA_BATCH * 4) === 0) {
      console.log(
        `Wikipedia routes: ${Math.min(start + WIKIPEDIA_BATCH, queue.length)}/${queue.length} articles, ${routes} fields`,
      );
    }
    await new Promise((resolve) => setTimeout(resolve, WIKIPEDIA_DELAY_MS));
  }

  return {
    requests,
    pages,
    routes,
    articles: queue.length,
    failedBatches,
    error: lastError || undefined,
  };
}

/** Apply cached route text through the current classifier. */
function applyRoutes(records, cache, classify, clean) {
  let routes = 0;
  for (const record of records) {
    const raw = cache[record.qid];
    if (raw === undefined) continue;
    const classification = classify(raw);
    record.route = classification?.label ?? clean(raw);
    record.ascent = classification?.style ?? "";
    record.routeSourceUrl = record.article;
    if (raw.trim()) routes += 1;
  }
  return routes;
}

async function loadProjectModules() {
  const server = await createServer({
    server: { middlewareMode: true },
    appType: "custom",
    logLevel: "silent",
  });
  try {
    const [catalogue, summits, discovery, ascent, { slugify }] = await Promise.all([
      server.ssrLoadModule("/src/data/catalogue.ts"),
      server.ssrLoadModule("/src/data/summits.ts"),
      server.ssrLoadModule("/src/lib/mountainDiscovery.ts"),
      server.ssrLoadModule("/src/lib/ascent.ts"),
      server.ssrLoadModule("/src/lib/slugify.ts"),
    ]);
    return {
      // Compare against the publisher-roster identities only. After the world
      // layer ships, PEAKS includes it, and re-running the sync must not reject
      // every record as an existing peak.
      peaks: catalogue.mergePeakRecords([summits.SUMMIT_ROSTER_PEAKS]),
      matchExistingMountain: discovery.matchExistingMountain,
      classifyAscentRoute: ascent.classifyAscentRoute,
      cleanRouteText: ascent.cleanRouteText,
      slugify,
    };
  } finally {
    await server.close();
  }
}

async function previousSlugs() {
  try {
    const raw = JSON.parse(await readFile(DATA_FILE, "utf8"));
    return new Map(
      (raw.records ?? []).map((record) => [record.qid, record.slug]),
    );
  } catch {
    return new Map();
  }
}

function moduleSource(records, meta) {
  const rows = records.map((record) =>
    JSON.stringify([
      record.slug,
      record.name,
      record.elevationM,
      record.prominenceM,
      record.lat,
      record.lon,
      record.country,
      record.range,
      record.ascent,
      record.route,
      record.route ? record.article : "",
      record.qid,
    ]),
  );
  return `import type { AscentStyle, Peak } from "../types/geography";

/**
 * Generated by scripts/sync-world-summits.mjs on ${meta.checkedAt}.
 * Do not edit by hand: run \`npm run sync:summits\`.
 *
 * Source: Wikidata (CC0 1.0). ${meta.count.toLocaleString("en-US")} mountains
 * with a recorded prominence of at least ${meta.minimumProminenceM} m, a
 * coordinate, an elevation and a country, after excluding the peaks already
 * published from publisher rosters.
 *
 * The ascent bucket comes from the English Wikipedia \`easiest_route\` field and
 * is only set when that field names a route character. ${meta.withRoute.toLocaleString("en-US")}
 * records keep a source route description; the rest are unknown.
 */
export const WORLD_SUMMITS_META = ${JSON.stringify(meta, null, 2)} as const;

type WorldSummitRow = readonly [
  slug: string,
  name: string,
  elevationM: number,
  prominenceM: number,
  lat: number,
  lon: number,
  location: string,
  range: string,
  ascent: "" | AscentStyle,
  ascentLabel: string,
  ascentSourceUrl: string,
  qid: string,
];

const ROWS: readonly WorldSummitRow[] = [
${rows.map((row) => `  ${row},`).join("\n")}
];

export const WORLD_SUMMIT_PEAKS: Peak[] = ROWS.map((row) => {
  const [
    slug,
    name,
    elevationM,
    prominenceM,
    lat,
    lon,
    location,
    range,
    ascent,
    ascentLabel,
    ascentSourceUrl,
    qid,
  ] = row;
  const peak: Peak = {
    slug,
    name,
    elevationM,
    prominenceM,
    lat,
    lon,
    location,
    sourceUrl: \`https://www.wikidata.org/wiki/\${qid}\`,
  };
  if (range) peak.range = range;
  if (ascent) {
    peak.ascent = ascent;
    peak.ascentLabel = ascentLabel;
    peak.ascentSourceUrl = ascentSourceUrl;
  } else if (ascentLabel) {
    peak.ascentLabel = ascentLabel;
    peak.ascentSourceUrl = ascentSourceUrl;
  }
  return peak;
});
`;
}

async function main() {
  const inputPath = argument("--input");
  const bindings = inputPath
    ? JSON.parse(await readFile(inputPath, "utf8")).results?.bindings
    : await fetchBands();
  if (!Array.isArray(bindings)) {
    throw new Error("No SPARQL bindings found");
  }

  const { peaks, matchExistingMountain, classifyAscentRoute, cleanRouteText, slugify } =
    await loadProjectModules();
  const checkedAt = new Date().toISOString().slice(0, 10);
  const previous = await previousSlugs();
  const rejected = {
    coordinate: 0,
    name: 0,
    country: 0,
    elevationMissing: 0,
    elevationInvalid: 0,
    prominenceInvalid: 0,
    prominenceOverElevation: 0,
    existingIdentity: 0,
  };

  const qualified = [];
  for (const record of recordsFromBindings(bindings)) {
    if (!Number.isFinite(record.lat) || !Number.isFinite(record.lon)) {
      rejected.coordinate += 1;
      continue;
    }
    if (!record.name || /^Q\d+$/.test(record.name)) {
      rejected.name += 1;
      continue;
    }
    if (!record.country) {
      rejected.country += 1;
      continue;
    }
    if (!Number.isFinite(record.elevationM)) {
      rejected.elevationMissing += 1;
      continue;
    }
    if (record.elevationM < MIN_ELEVATION_M || record.elevationM > MAX_ELEVATION_M) {
      rejected.elevationInvalid += 1;
      continue;
    }
    if (
      !Number.isFinite(record.prominenceM) ||
      record.prominenceM < MIN_PROMINENCE_M ||
      record.prominenceM > MAX_ELEVATION_M
    ) {
      rejected.prominenceInvalid += 1;
      continue;
    }
    if (record.prominenceM > record.elevationM + 1) {
      rejected.prominenceOverElevation += 1;
      continue;
    }
    if (matchExistingMountain(record, peaks)) {
      rejected.existingIdentity += 1;
      continue;
    }
    qualified.push(record);
  }

  // The same physical summit can be two Wikidata items, especially on a border.
  // Keep the stronger claim and merge the QIDs into the kept record.
  const byPlace = new Map();
  let duplicateIdentity = 0;
  const strongestFirst = [...qualified].sort(
    (left, right) =>
      right.prominenceM - left.prominenceM ||
      right.elevationM - left.elevationM ||
      left.qid.localeCompare(right.qid),
  );
  for (const record of strongestFirst) {
    const key = [
      normalizedName(record.name),
      record.lat.toFixed(2),
      record.lon.toFixed(2),
    ].join("|");
    const existing = byPlace.get(key);
    if (existing) {
      duplicateIdentity += 1;
      existing.mergedQids.push(record.qid);
      continue;
    }
    byPlace.set(key, { ...record, mergedQids: [] });
  }

  const selected = [...byPlace.values()].sort(
    (left, right) =>
      right.prominenceM - left.prominenceM ||
      right.elevationM - left.elevationM ||
      left.name.localeCompare(right.name) ||
      left.qid.localeCompare(right.qid),
  );

  // Keep the slugs stable between runs; only new or changed identities receive
  // a suffix. A suffix is a country code, then a QID, never a silent rename.
  const reserved = new Set(peaks.map((peak) => peak.slug));
  for (const record of selected) {
    const base = slugify(record.name) || `summit-${record.qid.toLowerCase()}`;
    const candidates = [
      previous.get(record.qid),
      base,
      record.countryCode ? `${base}-${record.countryCode.toLowerCase()}` : "",
    ].filter(Boolean);
    let slug = candidates.find((candidate) => !reserved.has(candidate));
    if (!slug) {
      let suffix = 2;
      while (reserved.has(`${base}-${suffix}`)) suffix += 1;
      slug = `${base}-${suffix}`;
    }
    reserved.add(slug);
    record.slug = slug;
    record.slugFromPrevious = previous.get(record.qid) === slug;
    record.range ??= "";
    record.route = "";
    record.ascent = "";
    record.routeSourceUrl = "";
  }

  const cachePath = argument("--routes-cache");
  let cache = {};
  if (cachePath) {
    try {
      cache = JSON.parse(await readFile(cachePath, "utf8"));
    } catch {
      cache = {};
    }
  }
  let wikipedia = { requests: 0, pages: 0, routes: 0, articles: 0 };
  if (!hasFlag("--skip-wikipedia")) {
    try {
      // Seed the cache with every route already fetched, then read the rest.
      wikipedia = await enrichRoutes(selected, cache, cachePath);
    } catch (error) {
      wikipedia = { ...wikipedia, error: error.message };
      console.warn(`Wikipedia enrichment stopped: ${error.message}`);
    }
  }
  const routeCount = applyRoutes(selected, cache, classifyAscentRoute, cleanRouteText);
  wikipedia.routes = Math.max(wikipedia.routes, routeCount);

  const countries = new Set(selected.map((record) => record.country));
  const ranges = new Set(selected.map((record) => record.range).filter(Boolean));
  const styles = { hike: 0, scramble: 0, mountaineering: 0 };
  for (const record of selected) {
    if (record.ascent) styles[record.ascent] += 1;
  }
  const withRoute = selected.filter((record) => record.route).length;
  const withAscent = styles.hike + styles.scramble + styles.mountaineering;

  const meta = {
    checkedAt,
    count: selected.length,
    source: "Wikidata",
    sourceUrl: "https://www.wikidata.org/",
    endpoint: inputPath ? `${ENDPOINT} (saved response)` : ENDPOINT,
    license: "CC0-1.0",
    minimumProminenceM: MIN_PROMINENCE_M,
    mapped: selected.filter(
      (record) => Number.isFinite(record.lat) && Number.isFinite(record.lon),
    ).length,
    withRoute,
    withAscent,
    routes: styles,
    countries: countries.size,
    ranges: ranges.size,
  };

  await writeFile(
    MODULE_FILE,
    moduleSource(
      selected.map((record) => ({
        slug: record.slug,
        name: record.name,
        elevationM: Number(record.elevationM.toFixed(1)),
        prominenceM: Number(record.prominenceM.toFixed(1)),
        lat: Number(record.lat.toFixed(5)),
        lon: Number(record.lon.toFixed(5)),
        country: record.country,
        range: record.range,
        ascent: record.ascent,
        route: record.route,
        article: record.article,
        qid: record.qid,
      })),
      meta,
    ),
    "utf8",
  );

  await writeFile(
    DATA_FILE,
    `${JSON.stringify(
      {
        generatedAt: checkedAt,
        source: "Wikidata",
        sourceUrl: meta.endpoint,
        license: "CC0-1.0",
        qualification: {
          minimumProminenceM: MIN_PROMINENCE_M,
          maximumElevationM: MAX_ELEVATION_M,
          requiresCountry: true,
          requiresElevation: true,
          requiresValidCoordinates: true,
          rejectsProminenceOverElevation: true,
          excludesPublishedListIdentities: true,
        },
        counts: {
          fetchedRows: bindings.length,
          accepted: selected.length,
          withRoute,
          withAscent,
          styles,
          countries: countries.size,
          ranges: ranges.size,
        },
        rejected,
        duplicateIdentity,
        wikipedia,
        records: selected.map((record) => ({
          qid: record.qid,
          mergedQids: record.mergedQids,
          slug: record.slug,
          name: record.name,
          country: record.country,
          countryCode: record.countryCode,
          range: record.range,
          elevationM: Number(record.elevationM.toFixed(1)),
          prominenceM: Number(record.prominenceM.toFixed(1)),
          lat: Number(record.lat.toFixed(5)),
          lon: Number(record.lon.toFixed(5)),
          article: record.article,
          route: record.route,
          ascent: record.ascent,
          sourceUrl: `https://www.wikidata.org/wiki/${record.qid}`,
        })),
      },
      null,
      2,
    )}\n`,
    "utf8",
  );

  await writeFile(
    REPORT_FILE,
    `${JSON.stringify(
      {
        generatedAt: checkedAt,
        source: "Wikidata",
        endpoint: ENDPOINT,
        queries: PROMINENCE_BANDS.map((band) => ({
          minProminenceM: band.minM,
          maxProminenceM: band.maxM,
          query: bandQuery(band),
        })),
        license: "CC0-1.0",
        fetchedRows: bindings.length,
        uniqueItems: new Set(bindings.map((binding) => qidOf(binding.item))).size,
        accepted: selected.length,
        rejected: { ...rejected, duplicateIdentity },
        wikipedia,
        styles,
        withRoute,
        withAscent,
        countries: [...countries].sort(),
        topRanges: [...selected.reduce((counts, record) => {
          if (!record.range) return counts;
          counts.set(record.range, (counts.get(record.range) ?? 0) + 1);
          return counts;
        }, new Map())]
          .sort((left, right) => right[1] - left[1] || left[0].localeCompare(right[0]))
          .slice(0, 20)
          .map(([name, count]) => ({ name, count })),
        limitations: [
          "Wikidata is community data, not a survey. Elevation and prominence can be unsourced, stale or inconsistent; impossible prominence/elevation pairs are rejected rather than repaired.",
          "The query requires a recorded prominence of at least 300 m, so lower-prominence hills and badly tagged peaks are absent. This is not a complete world catalogue.",
          "Antarctica is excluded because the published model requires a country statement, and these items do not carry one.",
          "The ascent bucket comes from the English Wikipedia easiest_route field where it exists. It describes the easiest route, not every route, seasonal conditions or the climber's chosen line.",
          "A blank or unrecognised easiest_route stays unclassified; no difficulty is inferred from height, prominence or the article title.",
          "No access, closure, permission, protected-area or cultural-sensitivity check was made.",
          "One summit is one Wikidata item after proximity dedupe; the source can still split a massif differently from a publisher list.",
        ],
      },
      null,
      2,
    )}\n`,
    "utf8",
  );

  console.log(
    `Accepted ${selected.length} of ${new Set(bindings.map((binding) => qidOf(binding.item))).size} items.`,
  );
  console.log(
    `Ascent: ${withAscent} classified (${styles.hike} hike, ${styles.scramble} scramble, ${styles.mountaineering} mountaineering); ${withRoute} records keep a route description.`,
  );
  console.log(`Rejected: ${JSON.stringify({ ...rejected, duplicateIdentity })}`);
  console.log(`Wrote ${MODULE_FILE}, ${DATA_FILE} and ${REPORT_FILE}.`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
