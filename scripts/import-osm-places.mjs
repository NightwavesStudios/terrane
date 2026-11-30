/**
 * Regenerate src/data/osmPlaces.ts from OpenStreetMap.
 *
 * The public Overpass API is a shared, rate-limited service. This script asks
 * for named crags, climbing areas and boulders, keeps only records with a
 * coordinate, and writes a deterministic TypeScript module. It does not import
 * routes and it does not claim completeness.
 *
 * Usage: npm run import:osm
 */

import { writeFile } from "node:fs/promises";

const ENDPOINTS = [
  "https://overpass.osm.ch/api/interpreter",
  "https://overpass-api.de/api/interpreter",
  "https://overpass.kumi.systems/api/interpreter",
];

const QUERY = `
[out:json][timeout:180];
(
  nwr["climbing"="crag"];
  nwr["climbing"="area"];
  nwr["climbing"="boulder"];
);
out center tags;
`;

const KIND = { crag: "crag", area: "area", boulder: "boulder_area" };
const SUMMARY = {
  crag: "A crag mapped in OpenStreetMap. Community-mapped place data; no sourced route list is published for it yet.",
  area: "A climbing area mapped in OpenStreetMap. Community-mapped place data; no sourced route list is published for it yet.",
  boulder:
    "A boulder mapped in OpenStreetMap. Community-mapped place data; no sourced route list is published for it yet.",
};

function slugify(value) {
  return (
    value
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/&/g, " and ")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "place"
  );
}

function disciplines(tags) {
  const result = [];
  if (tags.climbing === "boulder") result.push("boulder");
  for (const [key, discipline] of [
    ["climbing:sport", "sport"],
    ["climbing:trad", "trad"],
    ["climbing:boulder", "boulder"],
    ["climbing:multipitch", "multipitch"],
    ["climbing:ice", "ice"],
    ["climbing:mixed", "mixed"],
  ]) {
    if (tags[key] === "yes" && !result.includes(discipline)) {
      result.push(discipline);
    }
  }
  return result;
}

async function fetchOverpass() {
  let lastError;
  for (const endpoint of ENDPOINTS) {
    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
          "User-Agent": "Terrane/1.0 (catalogue import)",
        },
        body: new URLSearchParams({ data: QUERY }),
        signal: AbortSignal.timeout(240_000),
      });
      if (!response.ok) throw new Error(`${endpoint}: HTTP ${response.status}`);
      return await response.json();
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError;
}

function render(rows) {
  const lines = [
    'import type { Place } from "../types/catalogue";',
    "",
    "/**",
    " * Named climbing places imported from OpenStreetMap.",
    " *",
    " * Source: OpenStreetMap contributors, ODbL 1.0. Generated from the",
    " * Overpass query in scripts/import-osm-places.mjs; every record links to its",
    " * OSM element. Unnamed elements and elements without a coordinate are",
    " * deliberately omitted. These are community-mapped places, not official",
    " * boundaries and not a completeness claim.",
    " */",
    "export const OSM_PLACES: Place[] = [",
  ];

  for (const row of rows) {
    lines.push("  {");
    lines.push(`    slug: ${JSON.stringify(row.slug)},`);
    lines.push(`    name: ${JSON.stringify(row.name)},`);
    lines.push(`    kind: ${JSON.stringify(row.kind)},`);
    if (row.region) lines.push(`    region: ${JSON.stringify(row.region)},`);
    lines.push(`    lat: ${row.lat},`);
    lines.push(`    lon: ${row.lon},`);
    lines.push(`    disciplines: ${JSON.stringify(row.disciplines)},`);
    lines.push('    coverage: "community",');
    lines.push(`    summary: ${JSON.stringify(row.summary)},`);
    lines.push("    sources: [");
    lines.push("      {");
    lines.push(`        sourceUrl: ${JSON.stringify(row.sourceUrl)},`);
    lines.push('        label: "OpenStreetMap",');
    lines.push('        kind: "community",');
    lines.push('        license: "ODbL 1.0",');
    lines.push('        verifiedAt: "2026-11-30",');
    lines.push('        confidence: "medium",');
    lines.push("      },");
    lines.push("    ],");
    lines.push("  },");
  }

  lines.push("];", "");
  return lines.join("\n");
}

const data = await fetchOverpass();
const rows = [];
const seen = new Set();

for (const element of data.elements ?? []) {
  const tags = element.tags ?? {};
  const name = (tags.name ?? "").trim();
  const climbing = tags.climbing;
  if (!name || !KIND[climbing]) continue;

  const lat = element.lat ?? element.center?.lat;
  const lon = element.lon ?? element.center?.lon;
  if (lat === undefined || lon === undefined) continue;

  const base = slugify(name);
  let slug = base;
  let suffix = 2;
  while (seen.has(slug)) slug = `${base}-${suffix++}`;
  seen.add(slug);

  rows.push({
    slug,
    name,
    kind: KIND[climbing],
    region: (tags["addr:city"] ?? tags["addr:state"] ?? "").trim() || undefined,
    lat: Math.round(Number(lat) * 1e6) / 1e6,
    lon: Math.round(Number(lon) * 1e6) / 1e6,
    disciplines: disciplines(tags),
    summary: SUMMARY[climbing],
    sourceUrl: `https://www.openstreetmap.org/${element.type}/${element.id}`,
  });
}

rows.sort((a, b) => a.name.localeCompare(b.name) || a.slug.localeCompare(b.slug));
await writeFile("src/data/osmPlaces.ts", render(rows));
console.log(`Wrote ${rows.length} named OSM places to src/data/osmPlaces.ts`);
