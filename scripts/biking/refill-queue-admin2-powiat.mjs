#!/usr/bin/env node
/**
 * Build the next biking crawl queue: admin-2 districts for Italy, Spain and
 * Poland.
 *
 * Source: geoBoundaries gbOpen (https://www.geoboundaries.org/), one GeoJSON
 * per country at ADM2:
 *   - Italy (ITA ADM2): 107 provinces / metropolitan cities, ISTAT,
 *     Creative Commons Attribution 3.0 License, 2023.
 *   - Spain (ESP ADM2): 52 provinces and autonomous cities, INE Data License,
 *     2018.
 *   - Poland (POL ADM2): 380 powiats (314 land powiats and 66 city powiats),
 *     GUGiK PRG county layer A02_Granice_powiatow, 2026.
 *
 * Coverage check: an ADM2 feature is already covered when an existing region
 * record has a matching bbox (overlap over union above 0.6) or the same name.
 * Italy's 107 provinces and Spain's 52 provinces/cities already have region
 * records from the previous world queue (the province-level admin1 records
 * and the single-province state records), so they add no new entries here.
 * Poland was crawled only at voivodeship level, so its 380 powiats are new.
 *
 * Poland uses the Geofabrik voivodeship extract of its parent voivodeship
 * (europe/poland/<voivodeship>). Ten powiat names appear twice in Poland
 * (powiat średzki, świdnicki, opolski, tomaszowski, krośnieński, brzeski,
 * grodziski, nowodworski, ostrowski, bielski); every one of those is
 * qualified with its voivodeship name, for example "powiat średzki,
 * Dolnośląskie", so no two regions share a name or an id.
 *
 * The boundary geometry is used only to compute each region's bbox. No
 * boundary geometry is written to the repository or published. The GeoJSON
 * files stay in the scratch folder given by --dir (default /tmp/biking-adm2)
 * and are not committed.
 *
 * The existing queue files `data/biking/crawl/queue.json` (drained world
 * queue) and `queue-admin3.json` (drained France/Germany queue) are read only.
 * The new entries are written to `data/biking/crawl/queue-admin2.json`. The
 * crawl runner points at that file.
 *
 * Usage: node scripts/biking/refill-queue-admin2-powiat.mjs [--dir /tmp/biking-adm2]
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import path from "node:path";

const DATE = "2027-01-01";
const OUT_FILE = "data/biking/crawl/queue-admin2.json";
const OLD_QUEUE = "data/biking/crawl/queue.json";
const ADMIN3_QUEUE = "data/biking/crawl/queue-admin3.json";
const LEDGER_FILE = "data/biking/crawl/ledger.json";
const RECORD_DIR = "data/biking/records";
const API = "https://www.geoboundaries.org/api/current/gbOpen";
const dirArg = process.argv.indexOf("--dir");
const DIR = dirArg > 0 ? process.argv[dirArg + 1] : "/tmp/biking-adm2";
mkdirSync(DIR, { recursive: true });

const COUNTRIES = [
  {
    iso: "ITA",
    iso2: "IT",
    country: "Italy",
    code: "it-prov",
    extract: "europe/italy",
    levelFile: "ADM2",
    parentLevel: "ADM1",
    poly: "https://download.geofabrik.de/europe/italy/italy.poly",
  },
  {
    iso: "ESP",
    iso2: "ES",
    country: "Spain",
    code: "es-prov",
    extract: "europe/spain",
    levelFile: "ADM2",
    parentLevel: "ADM1",
    poly: "https://download.geofabrik.de/europe/spain/spain.poly",
  },
  {
    iso: "POL",
    iso2: "PL",
    country: "Poland",
    code: "pl-powiat",
    extract: null,
    levelFile: "ADM2",
    parentLevel: "ADM1",
    poly: "https://download.geofabrik.de/europe/poland/poland.poly",
  },
];

/* Old queue province names that differ from the geoBoundaries ADM2 name. */
const NAME_ALIASES = {
  Italy: {
    torino: "turin",
    bolzano: "bozen",
    "reggio nell emilia": "reggio emilia",
    "reggio di calabria": "reggio calabria",
    crotone: "crotene",
  },
  Spain: {
    girona: "gerona",
    lleida: "lerida",
    ourense: "orense",
    coruna: "la coruna",
    "balears illes": "baleares",
    "rioja la": "la rioja",
    "palmas las": "las palmas",
  },
};

function curl(url, file) {
  if (existsSync(file) && file.endsWith(".geojson")) return;
  const r = spawnSync("curl", ["-sL", "--max-time", "300", "-o", file, url], { stdio: "inherit" });
  if (r.status !== 0 || !existsSync(file)) throw new Error(`download failed: ${url}`);
}
/* Polish ł does not decompose under NFKD; write it as l. */
function latin(s) {
  return String(s ?? "").replace(/[łŁ]/g, "l");
}
function norm(s) {
  return latin(s)
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}
function slugify(s) {
  return (
    latin(s)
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

const oldQueue = JSON.parse(readFileSync(OLD_QUEUE, "utf8"));
const admin3Queue = JSON.parse(readFileSync(ADMIN3_QUEUE, "utf8"));
const ledger = JSON.parse(readFileSync(LEDGER_FILE, "utf8"));

/* Existing region records, keyed by country: id, name, bbox, level. */
const oldById = new Map(oldQueue.regions.map((r) => [r.id, r]));
const recordsByCountry = new Map();
for (const f of readdirSync(RECORD_DIR).filter((x) => x.endsWith(".json"))) {
  const id = f.replace(/\.json$/, "");
  if (admin3Queue.regions.some((r) => r.id === id)) continue;
  const rec = JSON.parse(readFileSync(path.join(RECORD_DIR, f), "utf8"));
  const old = oldById.get(id);
  const row = {
    id,
    region: rec.region,
    country: rec.country,
    bbox: rec.bbox,
    level: old?.level ?? "unknown",
  };
  if (!recordsByCountry.has(row.country)) recordsByCountry.set(row.country, []);
  recordsByCountry.get(row.country).push(row);
}

function isCovered(country, name, bbox, code) {
  /* A record produced by this queue layer itself (id prefix of the layer) does
     not count as earlier coverage, so regenerating the queue keeps the entries
     that were already crawled. */
  const list = (recordsByCountry.get(country) ?? []).filter((r) => !r.id.startsWith(`${code}-`));
  const nn = norm(name);
  const alias = NAME_ALIASES[country]?.[nn];
  for (const r of list) {
    if (Array.isArray(r.bbox) && overlapOverUnion(r.bbox, bbox) > 0.6) return r;
    const rn = norm(r.region);
    if (rn === nn || rn === `${nn} ${norm(country)}` || (alias && rn === alias)) return r;
  }
  return null;
}

/* Names already published as a region name, across every record. */
/* Ids and names produced by this layer itself (prefix it-prov-, es-prov-,
   pl-powiat-) are left out, so regenerating the queue gives the same 380
   entries after some of them are already crawled. */
const LAYER_PREFIXES = COUNTRIES.map((c) => `${c.code}-`);
const fromThisLayer = (id) => LAYER_PREFIXES.some((p) => id.startsWith(p));
const existingRegionNames = new Set();
for (const list of recordsByCountry.values()) {
  for (const r of list) if (!fromThisLayer(r.id)) existingRegionNames.add(norm(r.region));
}

const usedIds = new Set([...oldQueue.regions.map((r) => r.id), ...admin3Queue.regions.map((r) => r.id)]);
for (const e of [...(ledger.done ?? []), ...(ledger.failed ?? [])]) if (!fromThisLayer(e.id)) usedIds.add(e.id);
for (const f of readdirSync(RECORD_DIR)) if (f.endsWith(".json")) { const id = f.replace(/\.json$/, ""); if (!fromThisLayer(id)) usedIds.add(id); }

const newEntries = [];
const summary = [];
let mismatches = [];

for (const c of COUNTRIES) {
  const metaFile = path.join(DIR, `meta-${c.iso}-${c.levelFile}.json`);
  curl(`${API}/${c.iso}/${c.levelFile}/`, metaFile);
  const meta = JSON.parse(readFileSync(metaFile, "utf8"));
  const geoFile = path.join(DIR, `${c.iso}-${c.levelFile}.geojson`);
  if (!existsSync(geoFile)) curl(meta.gjDownloadURL, geoFile);
  const polyFile = path.join(DIR, `${c.iso2}.poly`);
  curl(c.poly, polyFile);
  const ring = loadPoly(polyFile);

  const geo = JSON.parse(readFileSync(geoFile, "utf8"));
  const features = geo.features.map((f) => {
    const name = String(f.properties.shapeName).replace(/\s+/g, " ").trim();
    const parent = String(f.properties.ADM1_NAME ?? "").replace(/\s+/g, " ").trim() || null;
    const pts = pointsOf(f.geometry);
    const bbox = bboxOf(pts);
    return { name, parent, pts, bbox, property: f.properties };
  });

  /* How many ADM2 features already have a region record. */
  const uncovered = [];
  for (const f of features) {
    if (isCovered(c.country, f.name, f.bbox, c.code)) continue;
    uncovered.push(f);
  }

  /* Count duplicate names inside the uncovered set: they are qualified with
     the parent voivodeship name so the build's unique name rule holds. */
  const nameCount = new Map();
  for (const f of uncovered) nameCount.set(norm(f.name), (nameCount.get(norm(f.name)) ?? 0) + 1);
  const duplicateNames = [...new Set(uncovered.filter((f) => nameCount.get(norm(f.name)) > 1).map((f) => f.name))];

  for (const f of uncovered) {
    const duplicate = nameCount.get(norm(f.name)) > 1;
    let name = f.name;
    if (duplicate || existingRegionNames.has(norm(name))) {
      if (!f.parent) throw new Error(`${c.iso}: ${f.name} needs a qualifier but has no parent name`);
      name = `${f.name}, ${f.parent}`;
    }
    if (existingRegionNames.has(norm(name))) throw new Error(`${c.iso}: qualified name ${name} still collides`);
    existingRegionNames.add(norm(name));

    const parentSlug = f.parent ? slugify(f.parent) : null;
    const parentEntry = f.parent
      ? oldQueue.regions.find((r) => r.country === c.country && r.id === parentSlug && r.level === "state")
      : null;
    if (f.parent && !parentEntry) throw new Error(`${c.iso}: no parent state entry for ${f.name} (${f.parent})`);
    const extract = c.iso === "POL" ? `europe/poland/${parentSlug}` : c.extract;

    /* The id carries the level in its prefix (pl-powiat-), so the leading
       "powiat " of the name is not repeated in the id. */
    const baseName = c.iso === "POL" ? name.replace(/^powiat\s+/i, "") : name;
    const base = `${c.code}-${slugify(baseName)}`;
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
      parent: f.parent,
      parentId: parentEntry?.id ?? null,
      extract,
      bbox: f.bbox,
    });

    /* One check that the entry's box falls inside its country: the box centre
       or at least one feature vertex must sit inside the Geofabrik country
       polygon, and the box must sit inside the polygon's own bbox. */
    const centre = [(f.bbox[1] + f.bbox[3]) / 2, (f.bbox[0] + f.bbox[2]) / 2];
    const centreIn = ringContains(ring, centre[0], centre[1]);
    const anyVertexIn = f.pts.some(([lon, lat]) => ringContains(ring, lon, lat));
    const polyS = Math.min(...ring.map((p) => p[1]));
    const polyN = Math.max(...ring.map((p) => p[1]));
    const polyW = Math.min(...ring.map((p) => p[0]));
    const polyE = Math.max(...ring.map((p) => p[0]));
    const inCountryBBox =
      f.bbox[0] >= polyS - 0.02 && f.bbox[2] <= polyN + 0.02 &&
      f.bbox[1] >= polyW - 0.02 && f.bbox[3] <= polyE + 0.02;
    if (!(centreIn || anyVertexIn) || !inCountryBBox) {
      mismatches.push({ id, region: name, bbox: f.bbox, centreIn, anyVertexIn, inCountryBBox });
    }
  }

  summary.push({
    country: c.country,
    iso: c.iso,
    level: "admin2",
    sourceFeatures: geo.features.length,
    adm2Units: features.length,
    alreadyCovered: features.length - uncovered.length,
    newRegions: uncovered.length,
    duplicateNamesQualified: duplicateNames,
    extract: c.extract ?? "europe/poland/<voivodeship>",
    boundaryCanonical: meta.boundaryCanonical,
    admUnitCount: meta.admUnitCount,
    boundaryYear: meta.boundaryYear,
    licence: meta.boundaryLicense,
    licenceUrl: String(meta.licenseSource ?? "").replace(/^(https?)(?!:)/, "$1:"),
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
const extractCounts = {};
for (const e of newEntries) extractCounts[e.extract] = (extractCounts[e.extract] ?? 0) + 1;

const polandSummary = summary.find((s) => s.iso === "POL");
const queue = {
  updated: DATE,
  note:
    "The next biking crawl queue: district-level (ADM2) regions for Italy, Spain and Poland. One entry is one region: its bbox inside a Geofabrik extract. Bbox is south,west,north,east. Boundaries come from geoBoundaries gbOpen (ITA ADM2 provinces, ESP ADM2 provinces, POL ADM2 powiats) and are used only to set each region's bbox; no boundary geometry is stored or published. Italy (107 provinces) and Spain (52 provinces and autonomous cities) already have region records from the previous world queue (the province-level admin1 entries and the single-province state entries), so they add no new region here; Poland was crawled only at voivodeship level, so its 380 powiats are new. Each Polish powiat uses the Geofabrik extract of its parent voivodeship (europe/poland/<voivodeship>). This file is separate from the drained world queue in queue.json and the drained France/Germany queue in queue-admin3.json, which are kept as they are. The crawl runner (scripts/biking/crawl.mjs) points at this file and writes results to ledger.json.",
  world: {
    source: "https://www.geoboundaries.org/",
    retrieved: DATE,
    levels: ["admin2"],
    regions: newEntries.length,
    byCountry,
    extracts: extractCounts,
    coverageNote:
      "An ADM2 feature counts as covered when an existing region record has a matching bbox (overlap over union above 0.6) or the same name. Italy: 107 of 107 provinces covered by existing admin1/state records. Spain: 52 of 52 provinces and autonomous cities covered by existing admin1/state records. Poland: 0 of 380 powiats covered; only the 16 voivodeships were crawled before.",
    polandNote:
      `Poland ADM2 has 380 features for 380 powiats (314 land powiats and 66 city powiats named "powiat <City>"). Ten powiat names appear twice; both entries of each pair are qualified with the parent voivodeship name, for example "powiat średzki, Dolnośląskie": ${polandSummary.duplicateNamesQualified.join(", ")}.`,
    boundaryNote:
      "geoBoundaries geometry is used only to compute each region's bbox. No boundary geometry is stored in this repository or published.",
    countries: summary,
  },
  regions: newEntries,
};
writeFileSync(OUT_FILE, `${JSON.stringify(queue, null, 1)}\n`);

console.log(
  "countries:",
  summary.map((s) => `${s.country}: ${s.adm2Units} ADM2 units, ${s.alreadyCovered} covered, ${s.newRegions} new`).join("; "),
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
