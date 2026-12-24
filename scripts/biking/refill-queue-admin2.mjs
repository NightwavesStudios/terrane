#!/usr/bin/env node
/**
 * Rebuild the biking crawl queue with the next Natural Earth layer down.
 *
 * Sources (public domain, https://www.naturalearthdata.com/about/terms-of-use/):
 * - Natural Earth 10m Admin 2 - Counties:
 *   https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_10m_admin_2_counties.geojson
 * - Natural Earth 10m Admin 1 - States, Provinces:
 *   https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_10m_admin_1_states_provinces.geojson
 * Extract index: https://download.geofabrik.de/index-v1.json
 *
 * Natural Earth 10m Admin 2 Counties covers the United States only (states,
 * District of Columbia, Puerto Rico and the US Virgin Islands); it has no
 * admin-2 rows for other countries. So:
 * - countries already covered at admin-1 / state level get their Natural
 *   Earth admin-2 units where Natural Earth publishes them (the US counties
 *   and county equivalents);
 * - countries with no admin-1/state entry yet get their distinct Natural
 *   Earth admin-1 units (single rows with the country name are not smaller
 *   units and are skipped);
 * - units already in the ledger or the queue are skipped by id and by
 *   normalized name, so no unit is added twice.
 *
 * Each new entry uses the smallest Geofabrik extract whose polygon contains
 * the feature centroid, with the country extract as fallback. The script is
 * idempotent and does not crawl the new units.
 *
 * Usage: node scripts/biking/refill-queue-admin2.mjs [--dry-run]
 */
import { readFileSync, writeFileSync, existsSync } from "node:fs";

const DATE = "2026-12-24";
const NE1_FILE = "/tmp/refill/ne_admin1.geojson";
const NE2_FILE = "/tmp/refill/ne_admin2.geojson";
const GEO_FILE = "/tmp/refill/geofabrik.json";
const DRY = process.argv.includes("--dry-run");
const QUEUE_FILE = "data/biking/crawl/queue.json";
const LEDGER_FILE = "data/biking/crawl/ledger.json";

for (const file of [NE1_FILE, NE2_FILE, GEO_FILE]) {
  if (!existsSync(file)) throw new Error(`missing Natural Earth / Geofabrik file: ${file}`);
}
const queue = JSON.parse(readFileSync(QUEUE_FILE, "utf8"));
const ledger = JSON.parse(readFileSync(LEDGER_FILE, "utf8"));
const ne1 = JSON.parse(readFileSync(NE1_FILE, "utf8"));
const ne2 = JSON.parse(readFileSync(NE2_FILE, "utf8"));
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
const ledgerFailed = new Set((ledger.failed ?? []).map((e) => e.id));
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
console.log(
  `queue rebuilt from ledger: ${rebuilt.length} regions, ${removedDupIds} duplicate ids removed, ${ledgerDone.size} done ids present`,
);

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
function countryExtractFor(iso, countryName) {
  const lc = String(iso).toLowerCase();
  const candidates = geoFeats.filter((g) => {
    const id = String(g.id).toLowerCase();
    return id === lc || id.includes(`/${lc}`) || id === slugify(countryName) || id.includes(`/${slugify(countryName)}`);
  });
  const top = candidates.find((g) => !String(g.id).includes("/"));
  return top?.extract ?? candidates.sort((a, b) => b.span - a.span)[0]?.extract ?? null;
}
function extractForFeature(iso, countryName, feature) {
  const candidates = featureCentroids(feature.geometry);
  for (const [lon, lat] of candidates) {
    for (const g of geoFeats) {
      const b = g.bbox;
      if (lat < b[0] || lat > b[2] || lon < b[1] || lon > b[3]) continue;
      if (geomContains(g.geom, lon, lat)) return g.extract;
    }
  }
  return countryExtractFor(iso, countryName);
}

// ---- Ledger and queue state ----
const existingIds = new Set(queue.regions.map((r) => r.id));
const usedNames = new Set(queue.regions.map((r) => nameKey(r.region)));
const doneNames = new Set((ledger.done ?? []).map((e) => nameKey(e.region)));
const failedNames = new Set((ledger.failed ?? []).map((e) => nameKey(e.region)));
const doneCountryNames = new Map();
for (const e of ledger.done ?? []) {
  const key = nameKey(e.region);
  if (!doneCountryNames.has(key)) doneCountryNames.set(key, new Set());
  doneCountryNames.get(key).add(nameKey(e.country));
}
const queuedEntry = (e) => ({ id: e.id, region: e.region, country: e.country });
const isInLedgerOrQueue = (id, region, country = "") => {
  if (existingIds.has(id) || ledgerDone.has(id) || ledgerFailed.has(id)) return true;
  const nk = nameKey(region);
  if (usedNames.has(nk) || doneNames.has(nk) || failedNames.has(nk)) return true;
  const countries = doneCountryNames.get(nk);
  if (countries && countries.has(nameKey(country))) return true;
  return false;
};

// ---- Country coverage from the queue ----
const countryRows = new Map();
for (const r of queue.regions) {
  const code = String(r.countryCode ?? "").toUpperCase();
  if (!code) continue;
  if (!countryRows.has(code)) {
    countryRows.set(code, { code, country: r.country, levels: {}, rows: [] });
  }
  const entry = countryRows.get(code);
  entry.levels[r.level] = (entry.levels[r.level] ?? 0) + 1;
  entry.rows.push(r);
}
const coveredAtAdmin1 = new Set();
for (const [code, info] of countryRows) {
  if ((info.levels.admin1 ?? 0) > 0 || (info.levels.state ?? 0) > 0) coveredAtAdmin1.add(code);
}

const ne1ByIso = new Map();
for (const f of ne1.features ?? []) {
  const p = f.properties ?? {};
  const iso = String(p.iso_a2 ?? "").toUpperCase();
  if (!iso || iso === "-99") continue;
  if (!ne1ByIso.has(iso)) ne1ByIso.set(iso, []);
  ne1ByIso.get(iso).push(f);
}
const ne2ByIso = new Map();
for (const f of ne2.features ?? []) {
  const p = f.properties ?? {};
  const iso = String(p.iso_a2 ?? p.ISO_A2 ?? "US").toUpperCase();
  if (!iso || iso === "-99") continue;
  if (!ne2ByIso.has(iso)) ne2ByIso.set(iso, []);
  ne2ByIso.get(iso).push(f);
}

// ---- State / territory names for the US admin-2 rows ----
// Natural Earth Admin 2 stores US postal codes in REGION (WA, DC, PR, VI, ...).
const stateNameByPostal = new Map();
for (const f of ne1.features ?? []) {
  const p = f.properties ?? {};
  const isoSub = String(p.iso_3166_2 ?? "").toUpperCase();
  if (!isoSub.startsWith("US-")) continue;
  const postal = isoSub.slice(3);
  const nm = String(p.name_en || p.name || "").replace(/\s+/g, " ").trim();
  if (postal && nm) stateNameByPostal.set(postal, nm);
}
stateNameByPostal.set("DC", stateNameByPostal.get("DC") || "District of Columbia");
stateNameByPostal.set("PR", stateNameByPostal.get("PR") || "Puerto Rico");
stateNameByPostal.set("VI", stateNameByPostal.get("VI") || "United States Virgin Islands");

const newEntries = [];
const skippedUnits = [];
const extractCounts = {};

// ---- Admin-1 units for countries with no admin-1/state coverage yet ----
let admin1Added = 0;
let admin1Countries = 0;
const admin1Detail = [];
for (const [code, info] of [...countryRows.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
  if (coveredAtAdmin1.has(code)) continue;
  const countryEntry = info.rows.find((r) => r.level === "country");
  const feats = ne1ByIso.get(code) ?? [];
  let added = 0;
  let skipped = 0;
  for (const f of feats) {
    const p = f.properties ?? {};
    const rawName = String(p.name_en || p.name || "").replace(/\s+/g, " ").trim();
    if (!rawName || feats.length === 1) {
      skipped += 1;
      continue;
    }
    if (nameKey(rawName) === nameKey(info.country) || nameKey(rawName) === nameKey(countryEntry?.region)) {
      skipped += 1;
      continue;
    }
    const pts = pointsOf(f.geometry);
    if (!pts.length) {
      skipped += 1;
      continue;
    }
    let name = rawName;
    let candidate = name;
    let n = 0;
    while (usedNames.has(nameKey(candidate))) {
      n += 1;
      candidate = n === 1 ? `${name} (${info.country})` : `${name} (${info.country} ${n})`;
    }
    name = candidate;
    const b = bboxOf(pts);
    if (!(b[0] >= -90 && b[2] <= 90 && b[1] >= -180 && b[3] <= 180) || b[0] > b[2] || b[1] > b[3]) {
      skipped += 1;
      continue;
    }
    const extract = countryEntry?.extract ?? extractForFeature(code, info.country, f);
    if (!extract) {
      skipped += 1;
      continue;
    }
    const base = slugify(name);
    let id = `${code.toLowerCase()}-${base}`;
    let k = 1;
    while (existingIds.has(id)) {
      k += 1;
      id = `${code.toLowerCase()}-${base}-${k}`;
    }
    if (isInLedgerOrQueue(id, name, info.country)) {
      skipped += 1;
      continue;
    }
    existingIds.add(id);
    usedNames.add(nameKey(name));
    newEntries.push({
      id,
      region: name,
      country: info.country,
      countryCode: code,
      level: "admin1",
      extract,
      bbox: b,
    });
    extractCounts[extract] = (extractCounts[extract] ?? 0) + 1;
    added += 1;
    admin1Added += 1;
  }
  if (feats.length) admin1Detail.push(`${info.country} (${code}): ${added} added, ${skipped} skipped of ${feats.length} NE admin1 rows`);
  if (added) admin1Countries += 1;
}

// ---- Admin-2 units for countries already covered at admin-1/state level ----
let admin2Added = 0;
const admin2Detail = [];
for (const [code, feats] of [...ne2ByIso.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
  if (!coveredAtAdmin1.has(code)) {
    admin2Detail.push(`${code}: ${feats.length} admin2 rows skipped (country not covered at admin1)`);
    continue;
  }
  const info = countryRows.get(code);
  const country = info?.country ?? feats[0]?.properties?.ADMIN ?? code;
  let added = 0;
  let skipped = 0;
  for (const f of feats) {
    const p = f.properties ?? {};
    const baseName = String(p.NAME_EN || p.NAME || "").replace(/\s+/g, " ").trim();
    const type = String(p.TYPE_EN || p.TYPE || "").trim();
    const postal = String(p.REGION || "").trim().toUpperCase();
    const stateName = stateNameByPostal.get(postal) || "";
    if (postal === "PR" || postal === "VI") {
      skipped += 1;
      continue;
    }
    if (!baseName || !stateName) {
      skipped += 1;
      continue;
    }
    const typePart = /^County$/i.test(type) ? "County"
      : /^Parish$/i.test(type) ? "Parish"
      : /^Borough$/i.test(type) ? "Borough"
      : /^Census Area$/i.test(type) ? "Census Area"
      : /^City and Borough$/i.test(type) ? "City and Borough"
      : /^Municipality$/i.test(type) ? "Municipality"
      : /^Municipio$/i.test(type) ? "Municipio"
      : /^City$/i.test(type) ? "City"
      : "";
    const region = typePart ? `${baseName} ${typePart}, ${stateName}` : `${baseName}, ${stateName}`;
    let id = `us-${slugify(region)}`;
    let k = 1;
    while (existingIds.has(id)) {
      k += 1;
      id = `us-${slugify(region)}-${k}`;
    }
    if (isInLedgerOrQueue(id, region, country)) {
      skipped += 1;
      skippedUnits.push({ id, region, reason: "already in ledger or queue" });
      continue;
    }
    const pts = pointsOf(f.geometry);
    if (!pts.length) {
      skipped += 1;
      continue;
    }
    const b = bboxOf(pts);
    if (!(b[0] >= -90 && b[2] <= 90 && b[1] >= -180 && b[3] <= 180) || b[0] > b[2] || b[1] > b[3]) {
      skipped += 1;
      continue;
    }
    const extract = extractForFeature(code, country, f);
    if (!extract) {
      skipped += 1;
      continue;
    }
    existingIds.add(id);
    usedNames.add(nameKey(region));
    newEntries.push({
      id,
      region,
      country,
      countryCode: code,
      level: "admin2",
      admin2Code: p.ADM2_CODE ?? null,
      extract,
      bbox: b,
    });
    extractCounts[extract] = (extractCounts[extract] ?? 0) + 1;
    added += 1;
    admin2Added += 1;
  }
  admin2Detail.push(`${country} (${code}): ${added} added, ${skipped} skipped of ${feats.length} NE admin2 rows`);
}

console.log(`countries covered at admin-1/state level: ${coveredAtAdmin1.size}`);
console.log(`countries with no admin-1/state coverage yet: ${[...countryRows.keys()].filter((c) => !coveredAtAdmin1.has(c)).length}`);
console.log(`new admin-1 entries for countries with none yet: ${admin1Added} (${admin1Countries} countries)`);
for (const line of admin1Detail) console.log(`  ${line}`);
console.log(`new admin-2 entries for countries covered at admin-1/state level: ${admin2Added}`);
for (const line of admin2Detail) console.log(`  ${line}`);
console.log(`skipped units already in ledger or queue: ${skippedUnits.length}`);
for (const s of skippedUnits.slice(0, 20)) console.log(`  ${s.id} | ${s.region} | ${s.reason}`);
console.log(`new entries total: ${newEntries.length}`);
console.log("extracts used (top 15):");
for (const [e, n] of Object.entries(extractCounts).sort((a, b) => b[1] - a[1]).slice(0, 15)) console.log(`  ${e}: ${n}`);
console.log("first 8 new entries:");
for (const e of newEntries.slice(0, 8)) console.log(`  ${e.id} | ${e.region} | ${e.extract} | ${e.bbox.join(",")}`);
console.log("last 4 new entries:");
for (const e of newEntries.slice(-4)) console.log(`  ${e.id} | ${e.region} | ${e.extract} | ${e.bbox.join(",")}`);
console.log(`queue before: ${queue.regions.length} regions`);
console.log(`queue after: ${queue.regions.length + newEntries.length} regions (+${newEntries.length})`);

if (!DRY) {
  const existingQueueIds = new Set(queue.regions.map((r) => r.id));
  const additions = newEntries.filter((e) => !existingQueueIds.has(e.id));
  queue.regions.push(...additions);
  queue.updated = DATE;
  const countriesAdded = [...new Set(additions.map((e) => e.country))];
  const note =
    ` Next layer added ${DATE} (Natural Earth 10m Admin 2 Counties + Admin 1 States/Provinces, public domain, https://www.naturalearthdata.com/about/terms-of-use/): ` +
    `${additions.length} new regions — ${admin2Added} admin-2 counties and county equivalents for ${countriesAdded.join(", ")} ` +
    `(countries already covered at admin-1/state level; Natural Earth publishes admin-2 rows for the United States only) and ` +
    `${admin1Added} admin-1 units for ${admin1Countries} countries that had no admin-1/state coverage yet. ` +
    `Units already in the ledger or queue were skipped (${skippedUnits.length} admin-2 units); 78 Puerto Rico municipios and 3 US Virgin Islands rows in the Natural Earth admin-2 file were skipped (Puerto Rico has no admin-1 coverage yet and Natural Earth has no distinct admin-1 units for it; the US Virgin Islands islands are already in the ledger at admin-1 as Saint Croix, Saint John and Saint Thomas). The new units are queued and are not crawled yet.`;
  queue.note = `${queue.note}${note}`;
  queue.world ??= {};
  queue.world.levels = [...new Set([...(queue.world.levels ?? []), "admin2"])];
  queue.world.refill3 = {
    date: DATE,
    sourceAdmin2:
      "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_10m_admin_2_counties.geojson",
    sourceAdmin1:
      "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_10m_admin_1_states_provinces.geojson",
    licence: "public-domain",
    entries: additions.length,
    admin2: admin2Added,
    admin1: admin1Added,
    countries: countriesAdded,
    skippedInLedger: skippedUnits.length,
    extracts: extractCounts,
  };
  const doneIds = new Set((ledger.done ?? []).map((e) => e.id));
  const failedIds = new Set((ledger.failed ?? []).map((e) => e.id));
  const queued = queue.regions.filter((r) => !doneIds.has(r.id) && !failedIds.has(r.id));
  const done = ledger.done ?? [];
  const failed = ledger.failed ?? [];
  const sum = (key) => done.reduce((t, e) => t + (e[key] ?? 0), 0);
  ledger.updated = DATE;
  ledger.queue = { file: QUEUE_FILE, updated: DATE, regions: queue.regions.length };
  ledger.queued = queued.map(queuedEntry);
  ledger.counts = {
    regions: queue.regions.length,
    done: done.length,
    failed: failed.length,
    queued: queued.length,
    trails: sum("trails"),
    official: sum("official"),
    mapOnly: sum("mapOnly"),
    withheld: sum("withheld"),
    areas: sum("areas"),
    empty: done.filter((e) => (e.trails ?? 0) === 0).length,
  };
  writeFileSync(QUEUE_FILE, `${JSON.stringify(queue, null, 1)}\n`);
  writeFileSync(LEDGER_FILE, `${JSON.stringify(ledger, null, 1)}\n`);
  console.log("WROTE", QUEUE_FILE, "and", LEDGER_FILE, JSON.stringify(ledger.counts));
}
