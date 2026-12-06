/**
 * Network-backed source checks for the activity catalogue.
 *
 * Wikipedia pages are fetched in batches through the MediaWiki revisions API,
 * OpenStreetMap sources through the OSM element API, and official pages with a
 * normal HTTP fetch. A record passes only when its primary source resolves and
 * carries the activity it is tagged with. The check is deliberately run by
 * `npm run audit:activities`, not by the unit test suite.
 */
import { cleanActivityName } from "./poi-evidence.mjs";

const UA = "TerraneCuration/1.0 (activity audit; contact: local)";

const ACTIVITY_PATTERNS = {
  kayaking: /\bkayak/i,
  whitewater: /\b(whitewater|white water|rapids|rafting)\b/i,
  tubing: /\b(tubing|inner[- ]?tube)\b/i,
  surfing: /\bsurf(?:ing|s|ed)?\b/i,
  "scuba-diving": /\b(?:scuba|dive site|diving)\b/i,
  hiking: /\b(hik(?:e|ing)|trail|walk(?:ing)?)\b/i,
  backpacking: /\bbackpack/i,
  snowshoeing: /\bsnowshoe/i,
  sledding: /\bsled(?:ding)?\b/i,
  "alpine-skiing": /\b(?:alpine|downhill|ski(?:ing)?|piste)\b/i,
  snowboarding: /\b(?:snowboard|snow park|terrain park|halfpipe)\b/i,
  "ski-touring": /\b(?:ski tour|skitour|ski touring|backcountry ski)\b/i,
  "cross-country-skiing": /\b(?:cross[- ]country|nordic|xc ski)\b/i,
  "horse-riding": /\b(?:horse|riding|bridleway|equestrian)\b/i,
  "mountain-biking": /\b(mountain[- ]?bik|mtb)\b/i,
  bikepacking: /\bbikepack/i,
  cycling: /\b(cycl(?:e|ing|ist)|bicycle|bike|v[eé]lo)\b/i,
  "via-ferrata": /\b(via ferrata|ferrata|klettersteig)\b/i,
  canoeing: /\b(canoe|canoeing|kayak)\b/i,
  rafting: /\braft(?:ing)?\b/i,
  "stand-up-paddleboarding": /\b(?:stand[- ]?up paddle|paddleboard|sup)\b/i,
  canyoning: /\bcanyoning\b/i,
  freediving: /\bfree[- ]?diving\b/i,
  snorkeling: /\bsnorkel/i,
  "open-water-swimming": /\b(?:open[- ]water|wild swimming|swimming)\b/i,
  "trail-running": /\b(?:trail running|fell running|running)\b/i,
  scrambling: /\bscrambl/i,
  mountaineering: /\bmountaineer/i,
  trekking: /\b(?:trek(?:king)?|long-distance (?:walk|trail))\b/i,
  paragliding: /\bparaglid/i,
  "hang-gliding": /\bhang[- ]?glid/i,
  "backcountry-skiing": /\b(?:backcountry|off[- ]piste|ski touring)\b/i,
  "road-cycling": /\b(?:road cycl|cycl|bicycle)\b/i,
  "gravel-cycling": /\b(?:gravel|unpaved|cycle route)\b/i,
};

const OSM_TAG = {
  "via-ferrata": (tags) => tags.highway === "via_ferrata",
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
  whitewater: (tags) =>
    tags.waterway === "rapids" ||
    /^(?:[1-6](?:[+-])?|~|x|yes|true|rapids?|whitewater)$/i.test(
      String(tags.whitewater ?? "").trim(),
    ),
  kayaking: (tags) => tags.route === "canoe",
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

const FACILITY_TAGS = new Set([
  "amenity",
  "building",
  "shop",
  "office",
  "craft",
  "harbour",
  "marina",
]);
const FACILITY_LEISURE = new Set([
  "marina",
  "slipway",
  "water_park",
  "sports_centre",
  "swimming_pool",
  "beach_resort",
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

function rejectedOsmTags(tags) {
  for (const key of FACILITY_TAGS) {
    if (tags[key]) return `facility tag ${key}=${tags[key]}`;
  }
  if (FACILITY_LEISURE.has(tags.leisure ?? "")) {
    return `facility leisure=${tags.leisure}`;
  }
  if (tags.man_made === "water_tower") return "water tower";
  if (tags.waterway === "slipway") return "slipway";
  for (const key of NON_OPERATIONAL) {
    if (tags[key] && !/^(no|false)$/i.test(tags[key])) {
      return `non-operational ${key}=${tags[key]}`;
    }
  }
  if (tags.highway === "construction" || tags.route === "construction") {
    return "construction route";
  }
  if (/^(proposed|construction|abandoned|disused)$/i.test(tags.status ?? "")) {
    return `non-operational status=${tags.status}`;
  }
  return null;
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function request(url, options = {}, tries = 4) {
  let lastStatus = 0;
  for (let attempt = 0; attempt < tries; attempt += 1) {
    try {
      const response = await fetch(url, {
        redirect: "follow",
        headers: { "User-Agent": UA, Accept: options.accept || "*/*" },
        signal: AbortSignal.timeout(30000),
        ...options,
      });
      lastStatus = response.status;
      if (response.status === 429) {
        const retryAfter = Number(response.headers.get("retry-after"));
        const wait = Number.isFinite(retryAfter) && retryAfter > 0
          ? Math.min(retryAfter * 1000, 120000)
          : 30000 * (attempt + 1);
        await sleep(wait);
        continue;
      }
      if (response.status >= 500) {
        await sleep(15000 * (attempt + 1));
        continue;
      }
      return response;
    } catch (error) {
      if (attempt === tries - 1) throw error;
      await sleep(1000 * (attempt + 1));
    }
  }
  throw new Error(`source request failed after ${tries} attempts${lastStatus ? ` (HTTP ${lastStatus})` : ""}`);
}

function decodeXml(value) {
  return value
    .replaceAll("&quot;", '"')
    .replaceAll("&apos;", "'")
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&amp;", "&");
}

function normalize(value) {
  return value
    /* The OSM XML API re-escapes entity text inside a name, so a name that
       reached the snapshot as a decoded newline comes back as "&#10;". That
       is an encoding artefact, not a different place name. */
    .replace(/&#?\w+;/g, " ")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function parseOsmElements(xml) {
  const elements = new Map();
  const elementPattern = /<(node|way|relation) id="(\d+)"[^>]*>([\s\S]*?)<\/\1>/g;
  let match;
  while ((match = elementPattern.exec(xml))) {
    const [, type, id, body] = match;
    const tags = {};
    const tagPattern = /<tag k="([^"]+)" v="([^"]*)"\/>/g;
    let tag;
    while ((tag = tagPattern.exec(body))) {
      tags[decodeXml(tag[1])] = decodeXml(tag[2]);
    }
    elements.set(`${type}/${id}`, tags);
  }
  return elements;
}

function parseOsmUrl(url) {
  const match = /^https:\/\/www\.openstreetmap\.org\/(node|way|relation)\/(\d+)$/.exec(url);
  if (!match) return null;
  return { type: match[1], id: match[2], key: `${match[1]}/${match[2]}` };
}

function wikiTitle(url) {
  const match = /^https:\/\/en\.wikipedia\.org\/wiki\/([^#?]+)/.exec(url);
  if (!match) return null;
  return decodeURIComponent(match[1]).replaceAll("_", " ");
}

function sourceText(content, name) {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return content.replace(new RegExp(escaped, "gi"), " ");
}

function stripHtml(html) {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, " ");
}

async function fetchWikipedia(titles) {
  const result = new Map();
  const chunks = [];
  for (let i = 0; i < titles.length; i += 25) chunks.push(titles.slice(i, i + 25));
  for (const chunk of chunks) {
    const url = new URL("https://en.wikipedia.org/w/api.php");
    url.searchParams.set("action", "query");
    url.searchParams.set("format", "json");
    url.searchParams.set("redirects", "1");
    url.searchParams.set("prop", "revisions");
    url.searchParams.set("rvprop", "content");
    url.searchParams.set("rvslots", "main");
    url.searchParams.set("titles", chunk.join("|"));
    const response = await request(url, { accept: "application/json" });
    if (!response.ok) throw new Error(`Wikipedia API returned ${response.status}`);
    const data = await response.json();
    const pages = data.query?.pages ?? {};
    const redirects = new Map((data.query?.redirects ?? []).map((entry) => [entry.from, entry.to]));
    for (const page of Object.values(pages)) {
      const content = page.missing !== undefined ? "" : (page.revisions?.[0]?.slots?.main?.["*"] ?? "");
      result.set(page.title, content);
      for (const [from, to] of redirects) {
        if (to === page.title) result.set(from, content);
      }
    }
    for (const title of chunk) if (!result.has(title)) result.set(title, "");
    await sleep(1200);
  }
  return result;
}

export async function fetchSource(url, options = {}) {
  return request(url, options);
}

/** Coordinates and Wikidata ids for a normalized Wikipedia candidate. */
export async function fetchWikipediaPageInfo(titles) {
  const result = new Map();
  for (let i = 0; i < titles.length; i += 25) {
    const chunk = titles.slice(i, i + 25);
    const url = new URL("https://en.wikipedia.org/w/api.php");
    url.searchParams.set("action", "query");
    url.searchParams.set("format", "json");
    url.searchParams.set("redirects", "1");
    url.searchParams.set("prop", "coordinates|pageprops");
    url.searchParams.set("titles", chunk.join("|"));
    const response = await fetchSource(url, { accept: "application/json" });
    if (!response.ok) throw new Error(`Wikipedia page-info API returned ${response.status}`);
    const data = await response.json();
    const redirects = new Map((data.query?.redirects ?? []).map((entry) => [entry.from, entry.to]));
    for (const page of Object.values(data.query?.pages ?? {})) {
      const point = page.coordinates?.[0];
      const info = page.missing !== undefined ? null : {
        lat: typeof point?.lat === "number" ? point.lat : null,
        lon: typeof point?.lon === "number" ? point.lon : null,
        wikibaseItem: page.pageprops?.wikibase_item ?? null,
      };
      result.set(page.title, info);
      for (const [from, to] of redirects) {
        if (to === page.title) result.set(from, info);
      }
    }
    for (const title of chunk) if (!result.has(title)) result.set(title, null);
    await sleep(800);
  }
  return result;
}

async function fetchOsm(entries) {
  const result = new Map();
  const byType = { node: [], way: [], relation: [] };
  for (const entry of entries) byType[entry.type].push(entry);
  for (const [type, list] of Object.entries(byType)) {
    for (let i = 0; i < list.length; i += 500) {
      const chunk = list.slice(i, i + 500);
      const url = `https://api.openstreetmap.org/api/0.6/${type}s?${type}s=${chunk.map((entry) => entry.id).join(",")}`;
      const response = await request(url);
      if (!response.ok) throw new Error(`OSM API returned ${response.status}`);
      const elements = parseOsmElements(await response.text());
      for (const entry of chunk) result.set(entry.key, elements.get(entry.key) ?? null);
      await sleep(120);
    }
  }
  return result;
}

async function fetchOfficial(url) {
  const response = await request(url);
  const text = stripHtml(await response.text());
  return { ok: response.ok, status: response.status, text };
}

export async function checkActivitySources(places) {
  const issues = [];
  const wikiPrimary = [];
  const wikiAny = new Set();
  const wikiAll = [];
  const osm = [];
  const official = [];
  const sourceKinds = { reference: 0, map: 0, official: 0 };

  for (const place of places) {
    const primary = place.sources?.[0];
    if (!primary) continue;
    sourceKinds[primary.kind] += 1;
    if (primary.kind === "reference") {
      const title = wikiTitle(primary.url);
      if (title) {
        wikiPrimary.push({ place, title });
        wikiAny.add(title);
        wikiAll.push({ place, title, primary: true });
      } else {
        official.push({ place, source: primary });
      }
    } else if (primary.kind === "map") {
      const parsed = parseOsmUrl(primary.url);
      if (parsed) {
        osm.push({ place, ...parsed });
      } else {
        official.push({ place, source: primary });
      }
    } else {
      official.push({ place, source: primary });
    }
    for (const source of place.sources.slice(1)) {
      if (source.kind === "reference") {
        const title = wikiTitle(source.url);
        if (title) {
          wikiAny.add(title);
          wikiAll.push({ place, title, primary: false });
        }
      }
    }
  }

  let wiki = new Map();
  try {
    wiki = await fetchWikipedia([...wikiAny]);
  } catch (error) {
    issues.push({ slug: "(wikipedia)", field: "sources", message: `Wikipedia check failed: ${error.message}` });
  }

  let osmData = new Map();
  try {
    osmData = await fetchOsm(osm);
  } catch (error) {
    issues.push({ slug: "(osm)", field: "sources", message: `OSM check failed: ${error.message}` });
  }

  for (const { place, title, primary } of wikiAll) {
    const content = wiki.get(title);
    if (content === undefined) {
      issues.push({ slug: place.slug, field: "sources", message: `Wikipedia page did not resolve: ${title}` });
      continue;
    }
    if (!content) {
      issues.push({ slug: place.slug, field: "sources", message: `Wikipedia page missing or empty: ${title}` });
      continue;
    }
    if (!primary) continue;
    const pattern = ACTIVITY_PATTERNS[place.activities[0]];
    if (!pattern || !pattern.test(sourceText(content, place.name))) {
      issues.push({ slug: place.slug, field: "sources", message: `Wikipedia page does not mention ${place.activities[0]}: ${title}` });
    }
  }

  for (const entry of osm) {
    const tags = osmData.get(entry.key);
    if (!tags) {
      issues.push({ slug: entry.place.slug, field: "sources", message: `OSM element did not resolve: ${entry.key}` });
      continue;
    }
    const rejected = rejectedOsmTags(tags);
    if (rejected) {
      issues.push({ slug: entry.place.slug, field: "sources", message: `OSM element is a ${rejected}: ${entry.key}` });
    }
    const missingActivities = entry.place.activities.filter(
      (activity) => !OSM_TAG[activity]?.(tags),
    );
    if (missingActivities.length) {
      issues.push({
        slug: entry.place.slug,
        field: "sources",
        message: `OSM element does not carry ${missingActivities.join(", ")} tags: ${entry.key}`,
      });
    }
    if (
      !tags.name ||
      normalize(cleanActivityName(tags.name)) !== normalize(cleanActivityName(entry.place.name))
    ) {
      issues.push({ slug: entry.place.slug, field: "sources", message: `OSM name mismatch: expected “${entry.place.name}”, got “${tags.name ?? "none"}”` });
    }
  }

  const officialResults = await Promise.all(official.map(async ({ place, source }) => {
    try {
      const result = await fetchOfficial(source.url);
      return { place, source, result };
    } catch (error) {
      return { place, source, error };
    }
  }));
  for (const { place, source, result, error } of officialResults) {
    if (error) {
      issues.push({ slug: place.slug, field: "sources", message: `official page failed: ${source.url} (${error.message})` });
      continue;
    }
    if (!result.ok) {
      issues.push({ slug: place.slug, field: "sources", message: `official page returned ${result.status}: ${source.url}` });
      continue;
    }
    const pattern = ACTIVITY_PATTERNS[place.activities[0]];
    if (!pattern || !pattern.test(sourceText(result.text, place.name))) {
      issues.push({ slug: place.slug, field: "sources", message: `official page does not mention ${place.activities[0]}: ${source.url}` });
    }
  }

  return {
    issues,
    stats: {
      wikiTitles: wiki.size,
      osmElements: osmData.size,
      officialPages: officialResults.length,
      primaryKinds: sourceKinds,
    },
  };
}
