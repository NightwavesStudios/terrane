#!/usr/bin/env node
/**
 * Refill the biking crawl queue with the remaining Natural Earth 10m Admin 1 areas.
 *
 * Source: Natural Earth 10m Admin 1 - States, Provinces (public domain)
 * https://www.naturalearthdata.com/about/terms-of-use/
 * https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_10m_admin_1_states_provinces.geojson
 * Extract index: https://download.geofabrik.de/index-v1.json
 *
 * The queue is first rebuilt from the ledger: duplicate ids are removed and
 * every done ledger entry is kept. Then every Natural Earth admin-1 feature
 * for the selected countries is considered; names already in the queue for
 * that country code are skipped, so no region is added twice. Each new entry
 * uses the smallest Geofabrik extract whose polygon contains the feature
 * centroid (so US states use state extracts, UK areas use England/Scotland/
 * Wales, French departments use the old region extracts, and so on), with the
 * country extract as fallback.
 *
 * Usage: node scripts/biking/refill-queue-admin1.mjs [--all] [--countries GB,IT] [--dry-run]
 *   --all  add the priority countries (GB, IT, FR, RU, TR, US) first, then every
 *          other country with remaining Natural Earth admin-1 names.
 */
import { readFileSync, writeFileSync, existsSync } from "node:fs";

const DATE = "2026-12-22";
const NE_FILE = "/tmp/refill/ne_admin1.geojson";
const GEO_FILE = "/tmp/refill/geofabrik.json";
const DRY = process.argv.includes("--dry-run");
const ALL = process.argv.includes("--all");
const QUEUE_FILE = "data/biking/crawl/queue.json";
const LEDGER_FILE = "data/biking/crawl/ledger.json";
const args = process.argv.slice(2);
let countriesArg = "";
for (let i = 0; i < args.length; i += 1) {
  if (args[i] === "--countries") countriesArg = args[i + 1] ?? "";
  else if (args[i].startsWith("--countries=")) countriesArg = args[i].slice(12);
}
if (!existsSync(NE_FILE)) throw new Error(`missing Natural Earth admin1 file: ${NE_FILE}`);
if (!existsSync(GEO_FILE)) throw new Error(`missing Geofabrik index file: ${GEO_FILE}`);
const queue = JSON.parse(readFileSync(QUEUE_FILE, "utf8"));
const ledger = JSON.parse(readFileSync(LEDGER_FILE, "utf8"));
const ne = JSON.parse(readFileSync(NE_FILE, "utf8"));
const geoIndex = JSON.parse(readFileSync(GEO_FILE, "utf8"));

function nameKey(s) {
  return String(s ?? "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}
function slugify(s) {
  return (
    String(s)
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 70) || "area"
  );
}
function pointsOf(geom) {
  const out = [];
  const walk = (x) => {
    if (!Array.isArray(x) || !x.length) return;
    if (typeof x[0] === "number") {
      if (x.length >= 2 && Number.isFinite(x[0]) && Number.isFinite(x[1])) out.push([x[0], x[1]]);
    } else {
      for (const y of x) walk(y);
    }
  };
  walk(geom?.coordinates);
  return out;
}
function bboxOf(points) {
  let s = Infinity, w = Infinity, n = -Infinity, e = -Infinity;
  for (const [lon, lat] of points) {
    if (lon < w) w = lon;
    if (lon > e) e = lon;
    if (lat < s) s = lat;
    if (lat > n) n = lat;
  }
  const r = (x) => Number(x.toFixed(5));
  return [r(s), r(w), r(n), r(e)];
}

// ---- Rebuild the queue from the ledger: no region twice ----
const ledgerDone = new Set((ledger.done ?? []).map((e) => e.id));
const seenIds = new Set();
const rebuilt = [];
let removedDupIds = 0;
for (const r of queue.regions ?? []) {
  if (!r || !r.id) continue;
  if (seenIds.has(r.id)) {
    removedDupIds += 1;
    continue;
  }
  seenIds.add(r.id);
  rebuilt.push(r);
}
const queueIdsBefore = new Set(rebuilt.map((r) => r.id));
const missingDone = [...ledgerDone].filter((id) => !queueIdsBefore.has(id));
if (missingDone.length) throw new Error(`ledger done ids missing from queue: ${missingDone.join(",")}`);
queue.regions = rebuilt;
console.log(`queue rebuilt from ledger: ${rebuilt.length} regions, ${removedDupIds} duplicate ids removed, ${ledgerDone.size} done ids present`);

// ---- Geofabrik polygons for extract lookup ----
function ringContains(ring, lon, lat) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
    const xi = ring[i][0], yi = ring[i][1];
    const xj = ring[j][0], yj = ring[j][1];
    const hit = yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi;
    if (hit) inside = !inside;
  }
  return inside;
}
function geomContains(geom, lon, lat) {
  const polys = geom?.type === "Polygon" ? [geom.coordinates] : geom?.type === "MultiPolygon" ? geom.coordinates : [];
  for (const poly of polys) {
    if (!poly?.length) continue;
    if (ringContains(poly[0], lon, lat)) {
      let inHole = false;
      for (let h = 1; h < poly.length; h += 1) if (ringContains(poly[h], lon, lat)) inHole = true;
      if (!inHole) return true;
    }
  }
  return false;
}
function ringCentroid(ring) {
  let a = 0, cx = 0, cy = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
    const x0 = ring[j][0], y0 = ring[j][1], x1 = ring[i][0], y1 = ring[i][1];
    const f = x0 * y1 - x1 * y0;
    a += f;
    cx += (x0 + x1) * f;
    cy += (y0 + y1) * f;
  }
  if (Math.abs(a) < 1e-12) return null;
  return [cx / (3 * a), cy / (3 * a)];
}
function featureCentroids(geom) {
  const polys = geom?.type === "Polygon" ? [geom.coordinates] : geom?.type === "MultiPolygon" ? geom.coordinates : [];
  const out = [];
  for (const poly of polys) {
    if (!poly?.length) continue;
    const c = ringCentroid(poly[0]);
    if (c) out.push([c, poly[0].length]);
  }
  out.sort((x, y) => y[1] - x[1]);
  return out.map((x) => x[0]);
}
const geoFeats = [];
for (const f of geoIndex.features ?? []) {
  const p = f.properties ?? {};
  const url = p.urls?.pbf ?? "";
  const rel = url.split("download.geofabrik.de/")[1] ?? "";
  const extract = rel.replace("-latest.osm.pbf", "");
  if (!extract) continue;
  const pts = pointsOf(f.geometry);
  if (!pts.length) continue;
  const b = bboxOf(pts);
  const span = (b[3] - b[1]) * (b[2] - b[0]);
  geoFeats.push({ id: p.id, name: p.name, extract, bbox: b, geom: f.geometry, span });
}
geoFeats.sort((a, b) => a.span - b.span);
const geoById = new Map(geoFeats.map((g) => [g.id, g]));

// Top-level country extract from the Geofabrik index (id without a slash).
function countryExtractFor(iso, countryName) {
  const lc = String(iso).toLowerCase();
  const candidates = geoFeats.filter((g) => {
    const id = String(g.id).toLowerCase();
    return id === lc || id.includes(`/${lc}`) || id === slugify(countryName) || id.includes(`/${slugify(countryName)}`);
  });
  // Prefer a top-level feature (id with no slash).
  const top = candidates.find((g) => !String(g.id).includes("/"));
  return top?.extract ?? candidates.sort((a, b) => b.span - a.span)[0]?.extract ?? null;
}
function extractForFeature(iso, countryName, feature) {
  const candidates = featureCentroids(feature.geometry);
  // Prefer the smallest Geofabrik polygon that contains the centroid.
  for (const [lon, lat] of candidates) {
    for (const g of geoFeats) {
      const b = g.bbox;
      if (lat < b[0] || lat > b[2] || lon < b[1] || lon > b[3]) continue;
      if (geomContains(g.geom, lon, lat)) return g.extract;
    }
  }
  return countryExtractFor(iso, countryName);
}

// ---- Select countries in priority order ----
const PRIORITY = ["GB", "IT", "FR", "RU", "TR", "US"];
const OVERSEAS_SKIP = new Set(["GF", "GP", "MQ", "YT", "RE"]); // separate queue country entries
const countryCodes = new Map();
for (const r of queue.regions) {
  const code = String(r.countryCode ?? "").toUpperCase();
  if (!code) continue;
  if (!countryCodes.has(code)) countryCodes.set(code, r.country);
}
const neByIso = new Map();
for (const f of ne.features ?? []) {
  const p = f.properties ?? {};
  const iso = String(p.iso_a2 ?? "").toUpperCase();
  if (!iso || iso === "-99") continue;
  if (!neByIso.has(iso)) neByIso.set(iso, []);
  neByIso.get(iso).push(f);
}
const requested = new Set(countriesArg.split(",").map((s) => s.trim().toUpperCase()).filter(Boolean));
let order;
if (requested.size) {
  order = [...requested];
} else if (ALL) {
  // "Not fully done yet": the country has no admin1 rows in the queue.
  const hasAdmin1 = new Set(
    queue.regions
      .filter((r) => r.level === "admin1")
      .map((r) => String(r.countryCode ?? "").toUpperCase()),
  );
  order = PRIORITY.filter((c) => countryCodes.has(c) && !hasAdmin1.has(c));
  const rest = [...neByIso.keys()]
    .filter((c) => countryCodes.has(c) && !hasAdmin1.has(c) && !order.includes(c))
    .sort((a, b) => String(countryCodes.get(a)).localeCompare(String(countryCodes.get(b))));
  order.push(...rest);
} else {
  throw new Error("pass --all or --countries with ISO codes");
}

const existingIds = new Set(queue.regions.map((r) => r.id));
const usedNames = new Set(queue.regions.map((r) => nameKey(r.region)));
const newEntries = [];
const report = [];
const extractCounts = {};

for (const iso of order) {
  const countryRows = queue.regions.filter((r) => String(r.countryCode ?? "").toUpperCase() === iso);
  if (!countryRows.length) {
    report.push(`${iso}: not in queue, skipped`);
    continue;
  }
  const country = countryRows[0].country;
  // All queue rows for this ISO code (including e.g. United States and United States of America).
  const names = new Set(countryRows.map((r) => nameKey(r.region)));
  const feats = neByIso.get(iso) ?? [];
  let added = 0;
  let skipped = 0;
  for (const f of feats) {
    const p = f.properties ?? {};
    const rawName = String(p.name || p.name_en || "").replace(/\s+/g, " ").trim();
    const isoSub = String(p.iso_3166_2 ?? "").toUpperCase();
    const suffix = isoSub.includes("-") ? isoSub.split("-")[1] : "";
    if (!rawName) {
      skipped += 1;
      continue;
    }
    if (iso === "FR" && OVERSEAS_SKIP.has(suffix)) {
      skipped += 1;
      continue;
    }
    if (nameKey(rawName) === nameKey(country) || names.has(nameKey(rawName))) {
      skipped += 1;
      continue;
    }
    const pts = pointsOf(f.geometry);
    if (!pts.length) {
      skipped += 1;
      continue;
    }
    const extract = extractForFeature(iso, country, f);
    if (!extract) {
      skipped += 1;
      continue;
    }
    const lons = pts.map((pt) => pt[0]);
    const lonSpread = Math.max(...lons) - Math.min(...lons);
    const parts = [];
    if (lonSpread > 180) {
      const westPts = pts.filter((pt) => pt[0] < 0);
      const eastPts = pts.filter((pt) => pt[0] >= 0);
      if (westPts.length) parts.push({ suffix: "west", name: `${rawName} (west)`, bbox: bboxOf(westPts) });
      if (eastPts.length) parts.push({ suffix: "east", name: `${rawName} (east)`, bbox: bboxOf(eastPts) });
    } else {
      parts.push({ suffix: "", name: rawName, bbox: bboxOf(pts) });
    }
    for (const part of parts) {
      const b = part.bbox;
      if (
        !(b[0] >= -90 && b[2] <= 90 && b[1] >= -180 && b[3] <= 180) ||
        b[0] > b[2] ||
        b[1] > b[3]
      ) {
        skipped += 1;
        continue;
      }
      let name = part.name;
      let candidate = name;
      let n = 0;
      while (usedNames.has(nameKey(candidate))) {
        n += 1;
        candidate = n === 1 ? `${name} (${country})` : `${name} (${country} ${n})`;
      }
      name = candidate;
      usedNames.add(nameKey(name));
      const base = slugify(name);
      let id = `${iso.toLowerCase()}-${base}${part.suffix && !base.includes(part.suffix) ? `-${part.suffix}` : ""}`;
      let k = 1;
      while (existingIds.has(id)) {
        k += 1;
        id = `${iso.toLowerCase()}-${base}-${k}`;
      }
      existingIds.add(id);
      newEntries.push({
        id,
        region: name,
        country,
        countryCode: iso,
        level: "admin1",
        extract,
        bbox: b,
      });
      extractCounts[extract] = (extractCounts[extract] ?? 0) + 1;
      added += 1;
    }
  }
  if (feats.length) report.push(`${country} (${iso}): ${added} added, ${skipped} skipped of ${feats.length} Natural Earth admin1 features`);
}

console.log(`new admin1 entries: ${newEntries.length}`);
for (const line of report) console.log(`  ${line}`);
console.log(`countries with additions: ${[...new Set(newEntries.map((e) => e.countryCode))].join(",")}`);
console.log("extracts used:");
for (const [e, n] of Object.entries(extractCounts).sort((a, b) => b[1] - a[1]).slice(0, 50)) console.log(`  ${e}: ${n}`);
console.log(`queue before: ${queue.regions.length} regions`);
console.log("first 10 new entries:");
for (const e of newEntries.slice(0, 10)) console.log(`  ${e.id} | ${e.region} | ${e.extract} | ${e.bbox.join(",")}`);

if (!DRY) {
  const existingQueueIds = new Set(queue.regions.map((r) => r.id));
  const additions = newEntries.filter((e) => !existingQueueIds.has(e.id));
  queue.regions.push(...additions);
  queue.updated = DATE;
  const countriesAdded = [...new Set(additions.map((e) => e.country))];
  const widenNote = `Refill added ${DATE} (world admin-1 layer): ${additions.length} Natural Earth 10m Admin 1 areas (public domain, https://www.naturalearthdata.com/about/terms-of-use/) for ${countriesAdded.length} countries (${countriesAdded.join(", ")}), in order after the priority countries GB, IT, FR, RU, TR, US.`;
  queue.note = `${queue.note} ${widenNote}`;
  queue.world ??= {};
  queue.world.refill2 = {
    date: DATE,
    source:
      "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_10m_admin_1_states_provinces.geojson",
    licence: "public-domain",
    entries: additions.length,
    countries: countriesAdded,
    extracts: extractCounts,
  };
  writeFileSync(QUEUE_FILE, `${JSON.stringify(queue, null, 1)}\n`);
  console.log(`queue after: ${queue.regions.length} regions (+${additions.length})`);
}
