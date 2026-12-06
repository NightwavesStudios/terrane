/**
 * Country-boundary loading shared by the catalogue scan and the live sample
 * verifier.
 *
 * Both scripts used to call `readdirSync` on the Overpass cache directory
 * before checking it existed, so a clean machine (including a fresh GitHub
 * runner) crashed with ENOENT instead of falling back to the published
 * Natural Earth file. This module makes the cold-cache path explicit and
 * testable without network access in the unit test.
 */
import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";

export const COUNTRY_BOUNDARIES_URL =
  "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_50m_admin_0_countries.geojson";

const CACHED_COUNTRY_FILE = /^countries-.*\.geojson$/;

/** The newest cached boundary file, or null when the cache is absent/empty. */
export function findCachedCountryBoundaries(cacheDir) {
  if (!existsSync(cacheDir)) return null;
  let names;
  try {
    names = readdirSync(cacheDir);
  } catch {
    /* A path that exists but is unreadable is treated like a missing cache:
       fetch the published file rather than failing the whole gate. */
    return null;
  }
  const latest = names.filter((name) => CACHED_COUNTRY_FILE.test(name)).sort().pop();
  return latest ? path.join(cacheDir, latest) : null;
}

/** Cached boundaries when present, otherwise a fetch of the published file. */
export async function loadCountryBoundaries({
  cacheDir,
  userAgent,
  fetchImpl = fetch,
}) {
  const cached = findCachedCountryBoundaries(cacheDir);
  if (cached) return JSON.parse(readFileSync(cached, "utf8"));
  const response = await fetchImpl(COUNTRY_BOUNDARIES_URL, {
    headers: { "user-agent": userAgent },
  });
  if (!response.ok) {
    throw new Error(`country boundaries returned ${response.status}`);
  }
  return response.json();
}
