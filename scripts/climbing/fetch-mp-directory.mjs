#!/usr/bin/env node
/**
 * Fetch the Mountain Project area directory from its published sitemap.
 *
 * Mountain Project publishes an XML sitemap index for crawlers. The area
 * sitemaps list one URL per area, with the area id and its slug. That is a
 * directory of ids and names only: no page body, route, grade, description or
 * photograph is read, and no page is crawled. The result is committed so every
 * later stage is offline and reproducible.
 *
 * The directory is used for two things:
 *   - `scripts/climbing/recover-hidden.mjs` proves an area id still exists and
 *     that its slug names the same place.
 *   - `scripts/climbing/attach-mountain-project.mjs` reports directory
 *     coverage per country beside the OpenBeta-mirrored id, name and point.
 *
 * Usage: node scripts/climbing/fetch-mp-directory.mjs
 */
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";

const INDEX_URL = "https://www.mountainproject.com/sitemap.xml";
const OUTPUT = "data/climbing/mp-areas.json";
const DELAY_MS = 120;

async function fetchText(url) {
  const response = await fetch(url, {
    headers: { "user-agent": "Terrane climbing directory (sitemap only)" },
  });
  if (!response.ok) throw new Error(`${url} returned HTTP ${response.status}`);
  return response.text();
}

function locs(xml) {
  return [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1].trim());
}

async function main() {
  const index = await fetchText(INDEX_URL);
  const areaSitemaps = locs(index)
    .filter((url) => /\/sitemap-areas-\d+\.xml$/.test(url))
    .sort();
  if (!areaSitemaps.length) throw new Error("No area sitemaps in the MP index.");
  const byId = new Map();
  for (const url of areaSitemaps) {
    const xml = await fetchText(url);
    for (const loc of locs(xml)) {
      const match = /\/area\/(\d+)(?:\/([^/?#]+))?$/.exec(loc);
      if (!match) continue;
      byId.set(match[1], match[2] ?? "");
    }
    await new Promise((resolve) => setTimeout(resolve, DELAY_MS));
  }
  const areas = [...byId.entries()].sort((left, right) =>
    left[0].localeCompare(right[0], "en", { numeric: true }),
  );
  mkdirSync(path.dirname(OUTPUT), { recursive: true });
  writeFileSync(
    OUTPUT,
    `${JSON.stringify({
      generatedAt: new Date().toISOString().slice(0, 10),
      source:
        "Mountain Project published XML sitemap (sitemap-areas-*.xml). Directory fields only: area id and slug.",
      method:
        "One sitemap request per area sitemap, no page body, no route, grade, description or photograph.",
      count: areas.length,
      areas,
    })}\n`,
    "utf8",
  );
  console.log(
    `Wrote ${areas.length.toLocaleString("en-US")} Mountain Project areas to ${OUTPUT}.`,
  );
}

main().catch((error) => {
  console.error(error instanceof Error ? error.stack : error);
  process.exitCode = 1;
});
