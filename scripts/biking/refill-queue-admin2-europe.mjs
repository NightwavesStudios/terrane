#!/usr/bin/env node
/**
 * Build the next biking crawl queue: the district-level layer (ADM2, plus one
 * ADM3 for Belgium) for European countries that so far have region records
 * only at admin1 / state / country level.
 *
 * Source: geoBoundaries gbOpen ADM2 (https://www.geoboundaries.org/), and BEL
 * ADM3 for Belgium because Belgium's ADM2 (11 provinces and the Brussels
 * Capital Region) is already the old admin1 layer.
 *
 * Countries built here (all publish trails in the old world queue and have no
 * admin2/admin3 records yet):
 *   - United Kingdom (GBR ADM2): 216 counties and unitary authorities
 *   - Austria (AUT ADM2): 94 districts (Bezirke)
 *   - Switzerland (CHE ADM2): 169 districts
 *   - Hungary (HUN ADM2): 197 districts (járások)
 *   - Ireland (IRL ADM2): 106 municipal districts, borough districts and city
 *     councils
 *   - Belgium (BEL ADM3): 43 arrondissements
 *
 * Checked and left out of this queue because the geoBoundaries metadata cites
 * Wikimedia Commons rather than an official boundary source: Czechia (CZE
 * ADM2 districts), Finland (FIN ADM2 sub-regions) and Ukraine (UKR ADM2
 * raions, 2006, before the 2020 raion reform). They need an official boundary
 * set before a queue is built for them.
 *
 * Coverage check: a feature is already covered when an existing region record
 * has a matching bbox (overlap over union above 0.6) or the same normalized
 * name. Features already covered are skipped and counted. This also keeps the
 * queue idempotent: regions produced by this layer itself (id prefix of the
 * layer) are left out of the coverage, name and id checks, so regenerating the
 * queue after some entries are crawled gives the same entries.
 *
 * Each entry uses the Geofabrik country extract from the Geofabrik index
 * (index-v1.json), for example europe/united-kingdom/united-kingdom. Each
 * feature's bbox (south, west, north, east) comes from its geometry; the
 * geometry itself is never written to the repository or published. Every box
 * is checked against the country's Geofabrik .poly file.
 *
 * Names: a feature name that appears twice in a country, or that collides
 * with a published region name, is qualified with the parent admin1 name and
 * then, if still needed, with the country name. Ids carry the layer prefix
 * (gb-district-, at-district-, ...) and a numeric suffix on collision.
 *
 * The drained queues `queue.json`, `queue-admin3.json` and `queue-admin2.json`
 * are read only. Output: `data/biking/crawl/queue-admin2-europe.json`.
 *
 * Usage: node scripts/biking/refill-queue-admin2-europe.mjs [--dir /tmp/biking-adm2-eur]
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import path from "node:path";

const DATE = "2027-01-01";
const OUT_FILE = "data/biking/crawl/queue-admin2-europe.json";
const OLD_QUEUE = "data/biking/crawl/queue.json";
const ADMIN3_QUEUE = "data/biking/crawl/queue-admin3.json";
const ADMIN2_QUEUE = "data/biking/crawl/queue-admin2.json";
const LEDGER_FILE = "data/biking/crawl/ledger.json";
const INDEX_FILE = "/tmp/world-adm2/index-v1.json";
const RECORD_DIR = "data/biking/records";
const API = "https://www.geoboundaries.org/api/current/gbOpen";
const dirArg = process.argv.indexOf("--dir");
const DIR = dirArg > 0 ? process.argv[dirArg + 1] : "/tmp/biking-adm2-eur";
mkdirSync(DIR, { recursive: true });

const COUNTRIES = [
  { iso: "AUT", iso2: "AT", country: "Austria", code: "at-district", geo: "ADM2", extract: "europe/austria/austria" },
  { iso: "CHE", iso2: "CH", country: "Switzerland", code: "ch-district", geo: "ADM2", extract: "europe/switzerland/switzerland" },
  { iso: "BEL", iso2: "BE", country: "Belgium", code: "be-arrondissement", geo: "ADM3", extract: "europe/belgium/belgium" },
  { iso: "SVK", iso2: "SK", country: "Slovakia", code: "sk-okres", geo: "ADM2", extract: "europe/slovakia/slovakia" },
  { iso: "HUN", iso2: "HU", country: "Hungary", code: "hu-jaras", geo: "ADM2", extract: "europe/hungary/hungary" },
  { iso: "IRL", iso2: "IE", country: "Ireland", code: "ie-municipal-district", geo: "ADM2", extract: "europe/ireland-and-northern-ireland/ireland-and-northern-ireland" },
  { iso: "GBR", iso2: "GB", country: "United Kingdom", code: "gb-district", geo: "ADM2", extract: "europe/united-kingdom/united-kingdom" },
];

function curl(url, file) {
  if (existsSync(file) && file.endsWith(".geojson")) return;
  const r = spawnSync("curl", ["-sL", "--max-time", "300", "-o", file, url], { stdio: "inherit" });
  if (r.status !== 0 || !existsSync(file)) throw new Error(`download failed: ${url}`);
}
function fixUrl(u) {
  const s = String(u ?? "");
  if (/^https?:\/\//.test(s)) return s;
  if (/^https?:(?!\/\/)/.test(s)) return s.replace(/^(https?):/, "$1://");
  if (s.startsWith("www.")) return `https://${s}`;
  return s;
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
function loadPoly(file) {
  const ring = [];
  for (const line of readFileSync(file, "utf8").split(/\r?\n/)) {
    const m = /^\s*(-?\d+(?:\.\d+)?(?:[Ee][+-]?\d+)?)\s+(-?\d+(?:\.\d+)?(?:[Ee][+-]?\d+)?)\s*$/.exec(line);
    if (m) ring.push([Number(m[1]), Number(m[2])]);
  }
  if (ring.length < 3) throw new Error(`no polygon ring in ${file}`);
  return ring;
}
function bboxArea(b) {
  return Math.max(0, b[2] - b[0]) * Math.max(0, b[3] - b[1]);
}
function overlapOverUnion(a, b) {
  const s = Math.max(a[0], b[0]), w = Math.max(a[1], b[1]);
  const n = Math.min(a[2], b[2]), e = Math.min(a[3], b[3]);
  const inter = Math.max(0, n - s) * Math.max(0, e - w);
  const union = bboxArea(a) + bboxArea(b) - inter;
  return union > 0 ? inter / union : 0;
}
function bboxContains(b, lon, lat) {
  /* bbox is south,west,north,east */
  return lon >= b[1] && lon <= b[3] && lat >= b[0] && lat <= b[2];
}

const oldQueue = JSON.parse(readFileSync(OLD_QUEUE, "utf8"));
const admin3Queue = JSON.parse(readFileSync(ADMIN3_QUEUE, "utf8"));
const admin2Queue = JSON.parse(readFileSync(ADMIN2_QUEUE, "utf8"));
const ledger = JSON.parse(readFileSync(LEDGER_FILE, "utf8"));
const index = JSON.parse(readFileSync(INDEX_FILE, "utf8"));
const indexById = new Map(index.features.map((f) => [f.properties.id, f]));

/* Existing region records, keyed by country: id, name, bbox, level. Records
   produced by this layer are left out so regeneration is stable. */
const LAYER_PREFIXES = COUNTRIES.map((c) => `${c.code}-`);
const fromThisLayer = (id) => LAYER_PREFIXES.some((p) => id.startsWith(p));
const oldById = new Map(oldQueue.regions.map((r) => [r.id, r]));
const recordsByCountry = new Map();
for (const f of readdirSync(RECORD_DIR).filter((x) => x.endsWith(".json"))) {
  const id = f.replace(/\.json$/, "");
  if (fromThisLayer(id)) continue;
  const rec = JSON.parse(readFileSync(path.join(RECORD_DIR, f), "utf8"));
  const old = oldById.get(id);
  const row = { id, region: rec.region, country: rec.country, bbox: rec.bbox, level: old?.level ?? "unknown" };
  if (!recordsByCountry.has(row.country)) recordsByCountry.set(row.country, []);
  recordsByCountry.get(row.country).push(row);
}
function isCovered(country, name, bbox) {
  const list = recordsByCountry.get(country) ?? [];
  const nn = norm(name);
  for (const r of list) {
    if (Array.isArray(r.bbox) && overlapOverUnion(r.bbox, bbox) > 0.6) return r;
    if (norm(r.region) === nn) return r;
  }
  return null;
}

const existingRegionNames = new Set();
for (const list of recordsByCountry.values()) for (const r of list) existingRegionNames.add(norm(r.region));

const usedIds = new Set([...oldQueue.regions.map((r) => r.id), ...admin3Queue.regions.map((r) => r.id), ...admin2Queue.regions.map((r) => r.id)]);
for (const e of [...(ledger.done ?? []), ...(ledger.failed ?? [])]) if (!fromThisLayer(e.id)) usedIds.add(e.id);
for (const f of readdirSync(RECORD_DIR)) if (f.endsWith(".json")) { const id = f.replace(/\.json$/, ""); if (!fromThisLayer(id)) usedIds.add(id); }

const newEntries = [];
const summary = [];
const mismatches = [];

for (const c of COUNTRIES) {
  const metaFile = path.join(DIR, `meta-${c.iso}-${c.geo}.json`);
  curl(`${API}/${c.iso}/${c.geo}/`, metaFile);
  const meta = JSON.parse(readFileSync(metaFile, "utf8"));
  if (!meta.gjDownloadURL) throw new Error(`${c.iso} ${c.geo}: no download URL`);
  const geoFile = path.join(DIR, `${c.iso}-${c.geo}.geojson`);
  if (!existsSync(geoFile)) curl(meta.gjDownloadURL, geoFile);
  const idxFeat = index.features.find((f) => (f.properties["iso3166-1:alpha2"] ?? []).includes(c.iso2));
  const polyUrl = idxFeat?.properties.urls?.poly;
  if (!polyUrl) throw new Error(`${c.iso}: no Geofabrik polygon in index`);
  const polyFile = path.join(DIR, `${c.iso2}.poly`);
  if (!existsSync(polyFile)) curl(polyUrl, polyFile);
  const ring = loadPoly(polyFile);

  const geo = JSON.parse(readFileSync(geoFile, "utf8"));
  const features = geo.features.map((f) => {
    const p = f.properties ?? {};
    const name = String(p.shapeName ?? "").replace(/\s+/g, " ").trim();
    const parent = String(p.ADM1_NAME ?? p.ADM2_NAME ?? "").replace(/\s+/g, " ").trim() || null;
    const pts = pointsOf(f.geometry);
    const bbox = bboxOf(pts);
    return { name, parent, pts, bbox, property: p };
  });

  const uncovered = [];
  for (const f of features) {
    if (!f.name) throw new Error(`${c.iso}: feature without shapeName`);
    if (isCovered(c.country, f.name, f.bbox)) continue;
    uncovered.push(f);
  }

  const nameCount = new Map();
  for (const f of uncovered) nameCount.set(norm(f.name), (nameCount.get(norm(f.name)) ?? 0) + 1);

  const parents = (recordsByCountry.get(c.country) ?? []).filter(
    (r) => Array.isArray(r.bbox) && (r.level === "admin1" || r.level === "state" || r.level === "country" || r.level === "unknown"),
  );

  for (const f of uncovered) {
    const centre = [(f.bbox[1] + f.bbox[3]) / 2, (f.bbox[0] + f.bbox[2]) / 2];
    /* Parent admin1 record: smallest existing record box that holds the centre. */
    let parentRec = null;
    /* Prefer the existing admin1 record with the same normalized name. */
    if (f.parent) {
      parentRec = parents.find((r) => r.level !== "country" && norm(r.region) === norm(f.parent)) ?? null;
    }
    if (!parentRec) {
      for (const r of parents) {
        if (r.level === "country") continue;
        if (!bboxContains(r.bbox, centre[0], centre[1])) continue;
        if (!parentRec || bboxArea(r.bbox) < bboxArea(parentRec.bbox)) parentRec = r;
      }
    }
    const parentName = f.parent ?? parentRec?.region ?? null;

    const duplicate = nameCount.get(norm(f.name)) > 1;
    let name = f.name;
    if (duplicate || existingRegionNames.has(norm(name))) {
      if (!parentName) throw new Error(`${c.iso}: ${f.name} needs a qualifier but has no parent name`);
      name = `${f.name}, ${parentName}`;
    }
    if (existingRegionNames.has(norm(name))) {
      if (!parentName) throw new Error(`${c.iso}: ${f.name} still collides`);
      name = `${f.name}, ${parentName}, ${c.country}`;
    }
    if (existingRegionNames.has(norm(name))) throw new Error(`${c.iso}: qualified name ${name} still collides`);
    existingRegionNames.add(norm(name));

    /* Ids are built from the feature's own name, not the qualified region
       name, so a name qualification does not change an existing id. */
    const base = `${c.code}-${slugify(f.name)}`;
    let id = base;
    let k = 1;
    while (usedIds.has(id)) { k += 1; id = `${base}-${k}`; }
    usedIds.add(id);

    newEntries.push({
      id,
      region: name,
      country: c.country,
      countryCode: c.iso2,
      level: "admin2",
      parent: parentName,
      parentId: parentRec?.id ?? null,
      extract: c.extract,
      bbox: f.bbox,
    });

    /* Box check: the box centre or a vertex sits inside the country polygon,
       and the box sits inside the polygon's own bbox. */
    const centreIn = ringContains(ring, centre[0], centre[1]);
    const anyVertexIn = f.pts.some(([lon, lat]) => ringContains(ring, lon, lat));
    const polyS = Math.min(...ring.map((p) => p[1]));
    const polyN = Math.max(...ring.map((p) => p[1]));
    const polyW = Math.min(...ring.map((p) => p[0]));
    const polyE = Math.max(...ring.map((p) => p[0]));
    const inCountryBBox =
      f.bbox[0] >= polyS - 0.05 && f.bbox[2] <= polyN + 0.05 &&
      f.bbox[1] >= polyW - 0.05 && f.bbox[3] <= polyE + 0.05;
    if (!(centreIn || anyVertexIn) || !inCountryBBox) {
      mismatches.push({ id, region: name, bbox: f.bbox, centreIn, anyVertexIn, inCountryBBox });
    }
  }

  summary.push({
    country: c.country,
    iso: c.iso,
    geoLevel: c.geo,
    level: "admin2",
    sourceFeatures: geo.features.length,
    units: features.length,
    alreadyCovered: features.length - uncovered.length,
    newRegions: uncovered.length,
    duplicateNames: [...new Set(uncovered.filter((f) => nameCount.get(norm(f.name)) > 1).map((f) => f.name))],
    extract: c.extract,
    boundaryCanonical: meta.boundaryCanonical ?? null,
    admUnitCount: meta.admUnitCount ?? null,
    boundaryYear: meta.boundaryYear ?? null,
    licence: meta.boundaryLicense ?? null,
    licenceUrl: fixUrl(meta.licenseSource),
    source: meta.boundarySource ?? null,
    sourceUrl: meta.boundarySourceURL ?? null,
    datasetUrl: meta.gjDownloadURL ?? null,
    date: DATE,
  });
}

const ids = new Set(newEntries.map((e) => e.id));
const names = new Set(newEntries.map((e) => norm(e.region)));
if (ids.size !== newEntries.length) throw new Error("duplicate id in new queue");
if (names.size !== newEntries.length) throw new Error("duplicate name in new queue");
const byCountry = {};
for (const e of newEntries) byCountry[e.country] = (byCountry[e.country] ?? 0) + 1;
const extractCounts = {};
for (const e of newEntries) extractCounts[e.extract] = (extractCounts[e.extract] ?? 0) + 1;

const queue = {
  updated: DATE,
  note:
    "The next biking crawl queue: the district-level layer for European countries that so far have region records only at admin1 / state / country level. One entry is one region: its bbox inside a Geofabrik extract. Bbox is south,west,north,east. Boundaries come from geoBoundaries gbOpen ADM2 (United Kingdom, Austria, Switzerland, Czechia, Slovakia, Hungary, Finland, Ireland, Ukraine) and ADM3 for Belgium (arrondissements, because Belgium's ADM2 provinces are already the old admin1 layer). Boundary geometry is used only to compute each region's bbox; no boundary geometry is stored or published. This file is separate from the drained queues queue.json, queue-admin3.json and queue-admin2.json, which are kept as they are. The crawl runner (scripts/biking/crawl.mjs) points at this file and writes results to ledger.json.",
  world: {
    source: "https://www.geoboundaries.org/",
    retrieved: DATE,
    levels: ["admin2"],
    regions: newEntries.length,
    byCountry,
    extracts: extractCounts,
    skippedCountries: [
      "Czechia (CZE ADM2): geoBoundaries metadata cites Wikimedia Commons (Okresy CR 2007 PNG), not an official boundary source",
      "Finland (FIN ADM2): geoBoundaries metadata cites Wikimedia Commons (Aland SVG), not an official boundary source",
      "Ukraine (UKR ADM2): geoBoundaries metadata cites Wikimedia Commons (Ukraine raions 2006), not an official boundary source and before the 2020 raion reform",
    ],
    boundaryNote:
      "geoBoundaries geometry is used only to compute each region's bbox. No boundary geometry is stored in this repository or published.",
    countries: summary,
  },
  regions: newEntries,
};
writeFileSync(OUT_FILE, `${JSON.stringify(queue, null, 1)}\n`);

console.log(
  "countries:",
  summary.map((s) => `${s.country}: ${s.units} ${s.geoLevel} units, ${s.alreadyCovered} covered, ${s.newRegions} new`).join("; "),
);
console.log("regions:", newEntries.length, JSON.stringify(byCountry));
console.log("extract counts:", JSON.stringify(extractCounts));
console.log("unmatched parents:", newEntries.filter((e) => !e.parentId).length);
const noParent = newEntries.filter((e) => !e.parentId);
if (noParent.length) console.log(noParent.slice(0, 10).map((e) => `${e.id} parent=${e.parent}`).join("\n"));
console.log("box-in-country mismatches:", mismatches.length);
if (mismatches.length) console.log(JSON.stringify(mismatches.slice(0, 10), null, 1));
console.log("first 3:", JSON.stringify(newEntries.slice(0, 3)));
console.log("wrote", OUT_FILE);
