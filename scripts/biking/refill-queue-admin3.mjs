#!/usr/bin/env node
/**
 * Build the next biking crawl queue: admin-3 regions for France and Germany.
 *
 * Source: geoBoundaries gbOpen (https://www.geoboundaries.org/), one GeoJSON
 * per country at ADM3:
 *   - France (FRA ADM3): 320 arrondissements, Etalab Open License 2.0,
 *     source IGN-F (ADMIN EXPRESS).
 *   - Germany (DEU ADM3): 428 features for 401 districts, Data license Germany
 *     - Attribution - Version 2.0, source BKG (NUTS250). 27 districts appear
 *     twice in the file (a main polygon and a second small polygon part); they
 *     are merged by name into one entry so the queue holds 401 districts.
 * Parent names: FRA ADM2 (departments) and DEU ADM1 (states), same source.
 *
 * The boundary geometry is used only to compute each region's bbox. No
 * boundary geometry is written to the repository or published. The GeoJSON
 * files stay in the scratch folder given by --dir (default /tmp/biking-adm3)
 * and are not committed.
 *
 * The existing queue file `data/biking/crawl/queue.json` is read only, to map
 * parent region ids. The new entries are written to
 * `data/biking/crawl/queue-admin3.json`. The crawl runner points at that file.
 *
 * Usage: node scripts/biking/refill-queue-admin3.mjs [--dir /tmp/biking-adm3]
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import path from "node:path";

const DATE = "2026-12-28";
const OUT_FILE = "data/biking/crawl/queue-admin3.json";
const OLD_QUEUE = "data/biking/crawl/queue.json";
const LEDGER_FILE = "data/biking/crawl/ledger.json";
const RECORD_DIR = "data/biking/records";
const SNAPSHOT =
  "https://www.geoboundaries.org/data/snapshots/1c423398df24ddf6e730b116567d2181c9782778d0459c3f3b76ca2f9f12b6bc/gbOpen";
const API = "https://www.geoboundaries.org/api/current/gbOpen";
const dirArg = process.argv.indexOf("--dir");
const DIR = dirArg > 0 ? process.argv[dirArg + 1] : "/tmp/biking-adm3";
mkdirSync(DIR, { recursive: true });

const COUNTRIES = [
  {
    iso: "FRA",
    iso2: "FR",
    country: "France",
    code: "fr-arr",
    extract: "europe/france/france",
    levelFile: "ADM3",
    parentLevel: "ADM2",
    poly: "https://download.geofabrik.de/europe/france/france.poly",
  },
  {
    iso: "DEU",
    iso2: "DE",
    country: "Germany",
    code: "de-district",
    extract: "europe/germany/germany",
    levelFile: "ADM3",
    parentLevel: "ADM1",
    poly: "https://download.geofabrik.de/europe/germany/germany.poly",
  },
];

function curl(url, file) {
  if (existsSync(file) && file.endsWith(".geojson")) return;
  const r = spawnSync("curl", ["-sL", "--max-time", "300", "-o", file, url], { stdio: "inherit" });
  if (r.status !== 0 || !existsSync(file)) throw new Error(`download failed: ${url}`);
}
function norm(s) {
  return String(s ?? "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}
function slugify(s) {
  return (
    String(s ?? "")
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 80)
      .replace(/-+$/g, "") || "region"
  );
}
function pointsOf(geom, out = []) {
  const walk = (x) => {
    if (!Array.isArray(x) || !x.length) return;
    if (typeof x[0] === "number") {
      if (x.length >= 2 && Number.isFinite(x[0]) && Number.isFinite(x[1])) out.push([x[0], x[1]]);
    } else for (const y of x) walk(y);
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
function ringContains(ring, lon, lat) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
    const xi = ring[i][0], yi = ring[i][1], xj = ring[j][0], yj = ring[j][1];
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
      let hole = false;
      for (let h = 1; h < poly.length; h += 1) if (ringContains(poly[h], lon, lat)) hole = true;
      if (!hole) return true;
    }
  }
  return false;
}
function ringArea(ring) {
  let a = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
    a += ring[j][0] * ring[i][1] - ring[i][0] * ring[j][1];
  }
  return Math.abs(a) / 2;
}
function ringCentroid(ring) {
  let a = 0, cx = 0, cy = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
    const x0 = ring[j][0], y0 = ring[j][1], x1 = ring[i][0], y1 = ring[i][1];
    const f = x0 * y1 - x1 * y0;
    a += f; cx += (x0 + x1) * f; cy += (y0 + y1) * f;
  }
  if (Math.abs(a) < 1e-12) return null;
  return [cx / (3 * a), cy / (3 * a)];
}
/** One representative point inside the feature: centroid of its largest polygon ring. */
function insidePoint(geom) {
  const polys = geom?.type === "Polygon" ? [geom.coordinates] : geom?.type === "MultiPolygon" ? geom.coordinates : [];
  const rings = polys.map((p) => p[0]).filter((r) => r?.length);
  rings.sort((a, b) => ringArea(b) - ringArea(a));
  for (const ring of rings) {
    const c = ringCentroid(ring);
    if (c && ringContains(ring, c[0], c[1])) return c;
  }
  return rings[0]?.[0] ?? null;
}
/** A point to test inside a parent polygon: largest ring of the child, fall back to vertices. */
function pointsToTest(geom) {
  const polys = geom?.type === "Polygon" ? [geom.coordinates] : geom?.type === "MultiPolygon" ? geom.coordinates : [];
  const rings = polys.map((p) => p[0]).filter((r) => r?.length);
  rings.sort((a, b) => ringArea(b) - ringArea(a));
  const out = [];
  for (const ring of rings) {
    const c = ringCentroid(ring);
    if (c) out.push(c);
    out.push(ring[0]);
    out.push(ring[Math.floor(ring.length / 2)]);
  }
  return out;
}

function loadPoly(file) {
  const ring = [];
  for (const line of readFileSync(file, "utf8").split(/\r?\n/)) {
    const m = /^\s*(-?\d+(?:\.\d+)?(?:[Ee][+-]?\d+)?)\s+(-?\d+(?:\.\d+(?:[Ee][+-]?\d+)?)?)\s*$/.exec(line);
    if (m) ring.push([Number(m[1]), Number(m[2])]);
  }
  if (ring.length < 3) throw new Error(`no polygon ring in ${file}`);
  return ring;
}

const oldQueue = JSON.parse(readFileSync(OLD_QUEUE, "utf8"));
const ledger = JSON.parse(readFileSync(LEDGER_FILE, "utf8"));
const usedIds = new Set(oldQueue.regions.map((r) => r.id));
for (const e of [...(ledger.done ?? []), ...(ledger.failed ?? [])]) usedIds.add(e.id);
const fs = await import("node:fs");
for (const f of fs.readdirSync(RECORD_DIR)) if (f.endsWith(".json")) usedIds.add(f.replace(/\.json$/, ""));

function parentMap(country, parentLevel) {
  const map = new Map();
  for (const r of oldQueue.regions) {
    if (r.country !== country) continue;
    const nk = norm(String(r.region).replace(/\s*\([^)]*\)\s*$/, ""));
    if (!map.has(nk)) map.set(nk, r.id);
  }
  return map;
}

const newEntries = [];
const summary = [];
let mismatches = [];

for (const c of COUNTRIES) {
  const metaFile = path.join(DIR, `meta-${c.iso}-${c.levelFile}.json`);
  curl(`${API}/${c.iso}/${c.levelFile}/`, metaFile);
  const meta = JSON.parse(readFileSync(metaFile, "utf8"));
  const geoFile = path.join(DIR, `${c.iso}-${c.levelFile}.geojson`);
  if (!existsSync(geoFile)) curl(meta.gjDownloadURL, geoFile);
  const parentMetaFile = path.join(DIR, `meta-${c.iso}-${c.parentLevel}.json`);
  curl(`${API}/${c.iso}/${c.parentLevel}/`, parentMetaFile);
  const parentMeta = JSON.parse(readFileSync(parentMetaFile, "utf8"));
  const parentFile = path.join(DIR, `${c.iso}-${c.parentLevel}.geojson`);
  if (!existsSync(parentFile)) curl(parentMeta.gjDownloadURL, parentFile);
  const polyFile = path.join(DIR, `${c.iso2}.poly`);
  curl(c.poly, polyFile);
  const ring = loadPoly(polyFile);

  const geo = JSON.parse(readFileSync(geoFile, "utf8"));
  const parentGeo = JSON.parse(readFileSync(parentFile, "utf8"));
  const parents = parentGeo.features.map((f) => ({ name: f.properties.shapeName, geom: f.geometry }));
  const pMap = parentMap(c.country, c.parentLevel);

  /* Merge features that share a name: Germany lists 27 districts twice. */
  const byName = new Map();
  for (const f of geo.features) {
    const name = String(f.properties.shapeName).replace(/\s+/g, " ").trim();
    if (!byName.has(name)) byName.set(name, []);
    byName.get(name).push(f);
  }
  const mergedCount = [...byName.values()].filter((v) => v.length > 1).length;
  const extraFeatures = geo.features.length - byName.size;

  for (const [rawName, feats] of byName) {
    /* The build refuses two regions with the same name; Brest in France
       collides with Brest in Belarus, so the French one is qualified. */
    const name = c.iso !== "FRA" ? rawName
      : rawName === "Brest" ? "Brest, France"
      : rawName === "Vienne" ? "Vienne, France"
      : rawName === "Mayenne" ? "Mayenne, France"
      : rawName === "Paris" ? "Paris, France"
      : c.iso === "DEU" && rawName === "Berlin" ? "Berlin, Germany"
      : c.iso === "DEU" && rawName === "Hamburg" ? "Hamburg, Germany" : rawName;
    const pts = [];
    for (const f of feats) pointsOf(f.geometry, pts);
    const b = bboxOf(pts);
    /* Parent name: the parent polygon that holds a point of this feature. */
    const probes = [];
    for (const f of feats) probes.push(...pointsToTest(f.geometry));
    let parentName = null;
    for (const [lon, lat] of probes) {
      const hit = parents.find((p) => geomContains(p.geom, lon, lat));
      if (hit) { parentName = hit.name; break; }
    }
    /* Two department names in the old queue have typos (Haute-Rhin,
       Seien-et-Marne); map the geoBoundaries name to the existing id. */
    const PARENT_ALIAS = { "haut rhin": "fr-haute-rhin", "seine et marne": "fr-seien-et-marne" };
    const parentId = parentName
      ? pMap.get(norm(parentName)) ?? PARENT_ALIAS[norm(parentName)] ?? null
      : null;

    const base = `${c.code}-${slugify(name)}`;
    let id = base;
    let k = 1;
    while (usedIds.has(id)) { k += 1; id = `${base}-${k}`; }
    usedIds.add(id);

    newEntries.push({
      id,
      region: name,
      country: c.country,
      countryCode: c.iso2,
      level: "admin3",
      parent: parentName,
      parentId,
      extract: c.extract,
      bbox: b,
    });

    /* One check that the entry's box falls inside its country: the box centre
       and at least one vertex of the feature must sit inside the Geofabrik
       country polygon. */
    const centre = [(b[1] + b[3]) / 2, (b[0] + b[2]) / 2];
    const centreIn = ringContains(ring, centre[0], centre[1]);
    const anyVertexIn = pts.some(([lon, lat]) => ringContains(ring, lon, lat));
    const inCountryBBox =
      b[0] >= Math.min(...ring.map((p) => p[1])) - 0.02 &&
      b[2] <= Math.max(...ring.map((p) => p[1])) + 0.02 &&
      b[1] >= Math.min(...ring.map((p) => p[0])) - 0.02 &&
      b[3] <= Math.max(...ring.map((p) => p[0])) + 0.02;
    if (!(centreIn || anyVertexIn) || !inCountryBBox) {
      mismatches.push({ id, region: name, bbox: b, centreIn, anyVertexIn, inCountryBBox });
    }
  }

  summary.push({
    country: c.country,
    iso: c.iso,
    level: "admin3",
    sourceFeatures: geo.features.length,
    mergedNames: mergedCount,
    extraFeatures,
    regions: byName.size,
    extract: c.extract,
    boundaryCanonical: meta.boundaryCanonical,
    admUnitCount: meta.admUnitCount,
    boundaryYear: meta.boundaryYear,
    licence: meta.boundaryLicense,
    licenceUrl: meta.licenseSource,
    source: meta.boundarySource,
    sourceUrl: meta.boundarySourceURL,
    datasetUrl: meta.gjDownloadURL,
    date: DATE,
  });
}

const ids = new Set(newEntries.map((e) => e.id));
const names = new Set(newEntries.map((e) => e.region));
if (ids.size !== newEntries.length) throw new Error("duplicate id in new queue");
if (names.size !== newEntries.length) throw new Error("duplicate name in new queue");
const byCountry = {};
for (const e of newEntries) byCountry[e.country] = (byCountry[e.country] ?? 0) + 1;

const queue = {
  updated: DATE,
  note:
    "The next biking crawl queue: admin-3 regions for France and Germany. One entry is one region: its bbox inside the Geofabrik France or Germany extract. Bbox is south,west,north,east. Boundaries come from geoBoundaries gbOpen (FRA ADM3 arrondissements, DEU ADM3 districts) and are used only to set each region's bbox; no boundary geometry is stored or published. This file is separate from the drained world queue in queue.json, which is kept as it is. The crawl runner (scripts/biking/crawl.mjs) points at this file and writes results to ledger.json.",
  world: {
    source: "https://www.geoboundaries.org/",
    retrieved: DATE,
    levels: ["admin3"],
    regions: newEntries.length,
    byCountry,
    extracts: Object.fromEntries(
      COUNTRIES.map((c) => [c.extract, newEntries.filter((e) => e.extract === c.extract).length]),
    ),
    germanyNote:
      "The geoBoundaries DEU ADM3 file has 428 features but 401 distinct district names. 27 districts appear twice (a main polygon and a second small polygon part). The queue merges each pair into one entry, so Germany has 401 districts.",
    boundaryNote:
      "geoBoundaries geometry is used only to compute each region's bbox. No boundary geometry is stored in this repository or published.",
    countries: summary,
  },
  regions: newEntries,
};
writeFileSync(OUT_FILE, `${JSON.stringify(queue, null, 1)}\n`);

console.log("countries:", summary.map((s) => `${s.country}: ${s.sourceFeatures} features -> ${s.regions} regions`).join("; "));
console.log("regions:", newEntries.length, JSON.stringify(byCountry));
console.log("extract counts:", JSON.stringify(queue.world.extracts));
console.log("unmatched parents:", newEntries.filter((e) => !e.parentId).length);
const noParent = newEntries.filter((e) => !e.parentId);
if (noParent.length) console.log(noParent.slice(0, 10).map((e) => `${e.id} parent=${e.parent}`).join("\n"));
console.log("box-in-country mismatches:", mismatches.length);
if (mismatches.length) console.log(JSON.stringify(mismatches.slice(0, 10), null, 1));
console.log("first 3:", JSON.stringify(newEntries.slice(0, 3)));
console.log("wrote", OUT_FILE);
