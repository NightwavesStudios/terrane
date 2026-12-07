/**
 * Polite, cached HTTP checks for doability sources.
 *
 * The checker is intentionally conservative: a successful redirect chain is a
 * pass, a 404/410 is a dead source, a 401/403/429 is blocked, and any other
 * non-2xx/3xx status is a failure. It never scrapes a page body. Adventure
 * Projects pages are checked with HEAD only; no route data is read or stored.
 * A 429 is cached for one day, so a rate-limited run still terminates and the
 * next weekly run retries the source instead of two runs disagreeing.
 */
import { readFileSync, writeFileSync, mkdirSync, renameSync } from "node:fs";
import path from "node:path";

export const DEFAULT_CACHE_FILE = "data/doability-cache.json";

/*
 * v2 attributes each Wikipedia article's external links to that article. v1
 * stored one batch's union under every requested title, so its wikipedia
 * section cannot be reused: it would attribute one peak's links to another.
 * URL verdicts, Wikidata lookups and page titles are unaffected and are kept.
 */
const CACHE_VERSION = 2;
export const USER_AGENT =
  "TerraneDoability/1.0 (+https://terrane.app/verification; polite outbound-link check)";

export function readCache(file = DEFAULT_CACHE_FILE) {
  try {
    const value = JSON.parse(readFileSync(file, "utf8"));
    return {
      version: CACHE_VERSION,
      urls: value.urls && typeof value.urls === "object" ? value.urls : {},
      wikidata: value.wikidata && typeof value.wikidata === "object" ? value.wikidata : {},
      wikipedia:
        value.version === CACHE_VERSION &&
        value.wikipedia &&
        typeof value.wikipedia === "object"
          ? value.wikipedia
          : {},
      pages: value.pages && typeof value.pages === "object" ? value.pages : {},
    };
  } catch {
    return { version: CACHE_VERSION, urls: {}, wikidata: {}, wikipedia: {}, pages: {} };
  }
}

export function writeCache(cache, file = DEFAULT_CACHE_FILE) {
  mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.tmp`;
  writeFileSync(tmp, `${JSON.stringify(cache, null, 2)}\n`, "utf8");
  // Atomic replacement keeps a killed weekly job from corrupting the cache.
  renameSync(tmp, file);
}

/**
 * Transient failures (network errors, 5xx, rate limiting) are retried after a
 * day instead of being trusted for the full cache window. A single blip must
 * not hide a good source for a week, and an immediate rerun still reuses the
 * entry, so the weekly job stays network-free on a second pass.
 */
const TRANSIENT_MAX_AGE_DAYS = 1;

export function cacheFresh(entry, maxAgeDays, now = Date.now()) {
  if (!entry?.checkedAt) return false;
  const checked = Date.parse(entry.checkedAt);
  if (!Number.isFinite(checked)) return false;
  const status = Number(entry.status) || 0;
  const transient =
    entry.outcome === "failed" ||
    entry.outcome === "server_error" ||
    Boolean(entry.error) ||
    status === 0 ||
    status === 429 ||
    status >= 500;
  const days = transient
    ? Math.min(maxAgeDays, TRANSIENT_MAX_AGE_DAYS)
    : maxAgeDays;
  return now - checked <= days * 86_400_000;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Global rate limiter shared by every worker in one run. */
export function createRateLimiter({ intervalMs = 180 } = {}) {
  let nextAt = 0;
  let chain = Promise.resolve();
  return async function waitForTurn() {
    chain = chain.then(async () => {
      const now = Date.now();
      const wait = Math.max(0, nextAt - now);
      if (wait) await sleep(wait);
      nextAt = Date.now() + intervalMs;
    });
    await chain;
  };
}

function outcomeForStatus(status) {
  const code = Number(status) || 0;
  if (code >= 200 && code < 300 && code !== 202 && code !== 204) return "ok";
  if ([401, 403, 418, 429].includes(code)) return "blocked";
  if ([404, 410].includes(code)) return "dead";
  if (code >= 500) return "server_error";
  return "failed";
}

function cookiePair(header) {
  const pair = String(header ?? "").split(";", 1)[0];
  const equals = pair.indexOf("=");
  if (equals <= 0) return null;
  return [pair.slice(0, equals).trim(), pair.slice(equals + 1).trim()];
}

/** Keep a tiny per-host cookie jar so sites that rate-limit anonymous HEAD
 * requests see one consistent session. The checker still never reads a body. */
function rememberCookies(response, cookies, host) {
  const headers =
    typeof response.headers.getSetCookie === "function"
      ? response.headers.getSetCookie()
      : [response.headers.get("set-cookie")].filter(Boolean);
  if (!headers.length) return;
  const jar = new Map(
    String(cookies.get(host) ?? "")
      .split("; ")
      .map(cookiePair)
      .filter(Boolean),
  );
  for (const header of headers) {
    const pair = cookiePair(header);
    if (pair) jar.set(pair[0], pair[1]);
  }
  cookies.set(host, [...jar].map(([name, value]) => `${name}=${value}`).join("; "));
}

async function requestOnce(url, method, waitForTurn, cookies) {
  await waitForTurn();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12_000);
  const host = new URL(url).host;
  try {
    const response = await fetch(url, {
      method,
      redirect: "follow",
      signal: controller.signal,
      headers: {
        "user-agent": USER_AGENT,
        accept: "text/html,application/xhtml+xml",
        ...(cookies?.get(host) ? { cookie: cookies.get(host) } : {}),
        ...(method === "GET" ? { range: "bytes=0-2048" } : {}),
      },
    });
    rememberCookies(response, cookies, host);
    // Do not download or inspect the body. In particular, never read a
    // Mountain Project response body (no Adventure Projects scraping).
    await response.body?.cancel().catch(() => {});
    return {
      status: response.status,
      finalUrl: response.url,
      location: response.headers.get("location"),
    };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Check one URL. HEAD is used first; a HEAD rejection due to method support
 * falls back to a Range GET. The body is cancelled immediately.
 */
export async function checkUrl(url, { waitForTurn, cache, maxAgeDays, force = false, now = new Date(), cookies = new Map() }) {
  const cached = cache.urls[url];
  if (!force && cacheFresh(cached, maxAgeDays)) {
    return { ...cached, outcome: outcomeForStatus(cached.status), cacheHit: true };
  }

  let result;
  try {
    result = await requestOnce(url, "HEAD", waitForTurn, cookies);
    if ([405, 501].includes(result.status)) {
      result = await requestOnce(url, "GET", waitForTurn, cookies);
    }
  } catch (error) {
    // Some servers reject HEAD outright; try one GET before calling it dead.
    try {
      result = await requestOnce(url, "GET", waitForTurn, cookies);
    } catch (secondError) {
      result = {
        status: 0,
        error:
          secondError instanceof Error
            ? secondError.name === "AbortError"
              ? "timeout"
              : secondError.message
            : "network_error",
      };
    }
  }

  const status = Number(result.status) || 0;
  const outcome = outcomeForStatus(status);
  const entry = {
    outcome,
    status,
    finalUrl: result.finalUrl ?? null,
    error: result.error ?? null,
    checkedAt: now.toISOString(),
  };
  cache.urls[url] = entry;
  return { ...entry, cacheHit: false };
}

/**
 * Run URL checks with bounded concurrency. The result map is keyed by URL and
 * includes cache hits so callers can count reused checks honestly.
 */
export async function checkUrls(
  urls,
  {
    cache,
    maxAgeDays = 7,
    force = false,
    intervalMs = 180,
    concurrency = 4,
    log = () => {},
  } = {},
) {
  const waitForTurn = createRateLimiter({ intervalMs });
  const cookies = new Map();
  const unique = [...new Set(urls)].filter(Boolean);
  const results = new Map();
  let cursor = 0;
  let completed = 0;

  async function worker() {
    while (cursor < unique.length) {
      const index = cursor++;
      const url = unique[index];
      const result = await checkUrl(url, {
        waitForTurn,
        cache,
        maxAgeDays,
        force,
        cookies,
      });
      results.set(url, result);
      completed += 1;
      if (completed % 100 === 0 || completed === unique.length) {
        log(`checked ${completed}/${unique.length} URLs`);
      }
    }
  }

  await Promise.all(
    Array.from({ length: Math.min(concurrency, unique.length) }, () => worker()),
  );
  return results;
}

/**
 * Discover the external links on Wikipedia articles in batches.
 *
 * This is discovery only: a Wikipedia article is an identity reference, not a
 * doability proof. Every URL returned here must still pass the source registry
 * and a live exact-page check. The cache is keyed by article title and is
 * independent from the URL verdict cache, so a rerun does not re-query the
 * Wikipedia API for unchanged articles.
 */
function canonicalArticleTitle(value) {
  return String(value ?? "")
    .replaceAll("_", " ")
    .replace(/\s+/g, " ")
    .trim();
}

function titleFromHtml(html) {
  const candidates = [];
  const title = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1];
  if (title) candidates.push(title);
  const og = /<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i.exec(html)?.[1];
  if (og) candidates.push(og);
  const h1 = /<h1[^>]*>([\s\S]*?)<\/h1>/i.exec(html)?.[1];
  if (h1) candidates.push(h1.replace(/<[^>]+>/g, " "));
  return [...new Set(candidates.map((value) => value.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim()).filter(Boolean))].join(" · ");
}

async function requestPageTitle(url, waitForTurn) {
  await waitForTurn();
  const response = await fetch(url, {
    redirect: "follow",
    headers: {
      "user-agent": USER_AGENT,
      accept: "text/html,application/xhtml+xml",
      range: "bytes=0-131071",
    },
    signal: AbortSignal.timeout(15_000),
  });
  const reader = response.body?.getReader();
  let bytes = 0;
  let html = "";
  if (reader) {
    const decoder = new TextDecoder();
    while (bytes < 131072) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      html += decoder.decode(value, { stream: true });
    }
    await reader.cancel().catch(() => {});
  }
  return {
    status: response.status,
    finalUrl: response.url || url,
    title: response.ok ? titleFromHtml(html) : "",
    error: response.ok ? null : `HTTP ${response.status}`,
  };
}

/**
 * Read just the title/heading of exact candidate pages. A shared parent page
 * (for example one park page linked from several summit articles) will not
 * match every child summit's name, so it cannot verify the wrong record.
 */
export async function fetchPageTitles(urls, {
  cache,
  maxAgeDays = 7,
  force = false,
  intervalMs = 140,
  concurrency = 4,
  now = new Date(),
} = {}) {
  const unique = [...new Set(urls)].filter(Boolean);
  const results = new Map();
  const pending = [];
  for (const url of unique) {
    const cached = cache.pages[url];
    if (!force && cacheFresh(cached, maxAgeDays, now.getTime())) {
      results.set(url, { ...cached, cacheHit: true });
    } else {
      pending.push(url);
    }
  }
  const waitForTurn = createRateLimiter({ intervalMs });
  let cursor = 0;
  async function worker() {
    while (cursor < pending.length) {
      const url = pending[cursor++];
      try {
        const result = await requestPageTitle(url, waitForTurn);
        const entry = { ...result, checkedAt: now.toISOString(), cacheHit: false };
        cache.pages[url] = entry;
        results.set(url, entry);
      } catch (error) {
        const entry = {
          status: 0,
          finalUrl: null,
          title: "",
          error: error instanceof Error ? error.message : "page_error",
          checkedAt: now.toISOString(),
          cacheHit: false,
        };
        cache.pages[url] = entry;
        results.set(url, entry);
      }
    }
  }
  await Promise.all(
    Array.from({ length: Math.min(concurrency, pending.length) }, () => worker()),
  );
  return results;
}

export async function fetchWikipediaExternalLinks(titles, { cache, maxAgeDays = 30, force = false, now = new Date() }) {
  const unique = [...new Set(titles.map((title) => String(title ?? "").trim()).filter(Boolean))];
  const results = new Map();
  const pending = [];
  for (const title of unique) {
    const cached = cache.wikipedia[title];
    if (!force && cacheFresh(cached, maxAgeDays, now.getTime())) {
      results.set(title, { ...cached, cacheHit: true });
    } else {
      pending.push(title);
    }
  }

  for (let offset = 0; offset < pending.length; offset += 20) {
    const batch = pending.slice(offset, offset + 20);
    /* External links belong to the article that carries them. Matching the
       API's normalized/redirected titles back to the requested title keeps one
       article's links out of every other title in the same batch. */
    const linksByPage = new Map();
    const aliases = new Map();
    const resolveTitle = (title) => {
      let current = canonicalArticleTitle(title);
      for (let hop = 0; hop < 4; hop += 1) {
        const next = aliases.get(current);
        if (!next || next === current) break;
        current = next;
      }
      return current;
    };
    const setBatchResult = (error = null) => {
      for (const title of batch) {
        const urls = error
          ? []
          : [...new Set(linksByPage.get(resolveTitle(title)) ?? [])];
        const entry = { urls, checkedAt: now.toISOString(), error };
        cache.wikipedia[title] = entry;
        results.set(title, { ...entry, cacheHit: false });
      }
    };
    try {
      let continuation = null;
      for (let page = 0; page < 4; page += 1) {
        const api = new URL("https://en.wikipedia.org/w/api.php");
        api.searchParams.set("action", "query");
        api.searchParams.set("prop", "extlinks");
        api.searchParams.set("titles", batch.join("|"));
        api.searchParams.set("ellimit", "500");
        api.searchParams.set("redirects", "1");
        api.searchParams.set("format", "json");
        api.searchParams.set("formatversion", "2");
        if (continuation) api.searchParams.set("elcontinue", continuation);
        const response = await fetch(api, {
          headers: { "user-agent": USER_AGENT, accept: "application/json" },
          signal: AbortSignal.timeout(20_000),
        });
        if (!response.ok) throw new Error(`Wikipedia HTTP ${response.status}`);
        const payload = await response.json();
        if (payload.error) {
          throw new Error(`Wikipedia API: ${payload.error.code ?? "error"}`);
        }
        for (const pair of [
          ...(payload.query?.normalized ?? []),
          ...(payload.query?.redirects ?? []),
        ]) {
          if (pair?.from && pair?.to) {
            aliases.set(
              canonicalArticleTitle(pair.from),
              canonicalArticleTitle(pair.to),
            );
          }
        }
        for (const entry of payload.query?.pages ?? []) {
          const pageTitle = canonicalArticleTitle(entry?.title);
          if (!pageTitle) continue;
          const urls = linksByPage.get(pageTitle) ?? [];
          for (const link of entry.extlinks ?? []) {
            if (typeof link?.url === "string") urls.push(link.url);
          }
          linksByPage.set(pageTitle, urls);
        }
        continuation = payload.continue?.elcontinue ?? null;
        if (!continuation) break;
      }
      setBatchResult();
      // Be polite to the Wikipedia API as well.
      await sleep(250);
    } catch (error) {
      setBatchResult(error instanceof Error ? error.message : "wikipedia_error");
    }
  }

  return results;
}

export async function fetchWikidataOfficialSites(qids, { cache, maxAgeDays = 30, force = false, now = new Date() }) {
  const ids = [...new Set(qids)].filter((qid) => /^Q\d+$/.test(qid));
  const results = new Map();
  const pending = [];
  for (const qid of ids) {
    const cached = cache.wikidata[qid];
    if (!force && cacheFresh(cached, maxAgeDays, now.getTime())) {
      results.set(qid, { ...cached, cacheHit: true });
    } else {
      pending.push(qid);
    }
  }

  for (let offset = 0; offset < pending.length; offset += 50) {
    const batch = pending.slice(offset, offset + 50);
    const api = new URL("https://www.wikidata.org/w/api.php");
    api.searchParams.set("action", "wbgetentities");
    api.searchParams.set("ids", batch.join("|"));
    api.searchParams.set("props", "claims");
    api.searchParams.set("format", "json");
    api.searchParams.set("formatversion", "2");
    try {
      const response = await fetch(api, {
        headers: { "user-agent": USER_AGENT, accept: "application/json" },
        signal: AbortSignal.timeout(15_000),
      });
      if (!response.ok) throw new Error(`Wikidata HTTP ${response.status}`);
      const payload = await response.json();
      const entities = payload.entities ?? {};
      for (const qid of batch) {
        const entity = entities[qid];
        const claims = entity?.claims ?? {};
        const websites = (claims.P856 ?? [])
          .map((claim) => claim?.mainsnak?.datavalue?.value)
          .filter((value) => typeof value === "string");
        const entry = {
          officialSites: websites,
          checkedAt: now.toISOString(),
          error: null,
        };
        cache.wikidata[qid] = entry;
        results.set(qid, { ...entry, cacheHit: false });
      }
      // Be polite to Wikidata as well; 50 entities per request.
      await sleep(250);
    } catch (error) {
      const entry = {
        officialSites: [],
        checkedAt: now.toISOString(),
        error: error instanceof Error ? error.message : "wikidata_error",
      };
      for (const qid of batch) {
        cache.wikidata[qid] = entry;
        results.set(qid, { ...entry, cacheHit: false });
      }
    }
  }

  return results;
}
