/**
 * Network-backed source checks for the activity catalogue.
 *
 * Wikipedia pages are fetched in batches through the MediaWiki revisions API,
 * OpenStreetMap sources through the OSM element API, and official pages with a
 * normal HTTP fetch. A record passes only when its primary source resolves and
 * carries the activity it is tagged with. The check is deliberately run by
 * `npm run audit:activities`, not by the unit test suite.
 */
const UA = "TerraneCuration/1.0 (activity audit; contact: local)";

const ACTIVITY_PATTERNS = {
  kayaking: /\bkayak/i,
  whitewater: /\b(whitewater|white water|rapids|rafting)\b/i,
  tubing: /\b(tubing|inner[- ]?tube)\b/i,
  surfing: /\bsurf(?:ing|s|ed)?\b/i,
  hiking: /\b(hik(?:e|ing)|trail|walk(?:ing)?)\b/i,
  backpacking: /\bbackpack/i,
  snowshoeing: /\bsnowshoe/i,
  "mountain-biking": /\b(mountain[- ]?bik|mtb)\b/i,
  cycling: /\b(cycl(?:e|ing|ist)|bicycle|bike|v[eé]lo)\b/i,
  "via-ferrata": /\b(via ferrata|ferrata|klettersteig)\b/i,
};

const OSM_TAG = {
  "via-ferrata": (tags) => tags.highway === "via_ferrata",
  "mountain-biking": (tags) => tags.route === "mtb",
  hiking: (tags) => tags.route === "hiking",
  cycling: (tags) => tags.route === "bicycle",
};

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function request(url, options = {}, tries = 3) {
  for (let attempt = 0; attempt < tries; attempt += 1) {
    try {
      const response = await fetch(url, {
        redirect: "follow",
        headers: { "User-Agent": UA, Accept: options.accept || "*/*" },
        signal: AbortSignal.timeout(30000),
        ...options,
      });
      if (response.status === 429 || response.status >= 500) {
        await sleep(15000 * (attempt + 1));
        continue;
      }
      return response;
    } catch (error) {
      if (attempt === tries - 1) throw error;
      await sleep(1000 * (attempt + 1));
    }
  }
  throw new Error("source request was rate-limited");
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

async function fetchOsm(entries) {
  const result = new Map();
  const byType = { node: [], way: [], relation: [] };
  for (const entry of entries) byType[entry.type].push(entry);
  for (const [type, list] of Object.entries(byType)) {
    for (let i = 0; i < list.length; i += 50) {
      const chunk = list.slice(i, i + 50);
      const url = `https://api.openstreetmap.org/api/0.6/${type}s?${type}s=${chunk.map((entry) => entry.id).join(",")}`;
      const response = await request(url);
      if (!response.ok) throw new Error(`OSM API returned ${response.status}`);
      const elements = parseOsmElements(await response.text());
      for (const entry of chunk) result.set(entry.key, elements.get(entry.key) ?? null);
      await sleep(300);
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
    if (!OSM_TAG[entry.place.activities[0]]?.(tags)) {
      issues.push({ slug: entry.place.slug, field: "sources", message: `OSM element does not carry ${entry.place.activities[0]} tags: ${entry.key}` });
    }
    if (!tags.name || normalize(tags.name) !== normalize(entry.place.name)) {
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
