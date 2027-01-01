#!/usr/bin/env node
/**
 * Build the next biking crawl queue after the Europe district queue: the
 * district-level layer (geoBoundaries ADM2) for admin1-only countries outside
 * Europe whose geoBoundaries ADM2 metadata names an official national
 * boundary source.
 *
 * Countries built here (all publish trails in the old world queue, have no
 * admin2/admin3 records, and have an official national source in the
 * geoBoundaries metadata): Canada, New Zealand, Argentina, Indonesia, China,
 * Philippines, Ecuador, Thailand, Zambia, Egypt, Kenya, Tanzania, Peru,
 * Papua New Guinea, Namibia, Yemen, Bangladesh, Madagascar, Paraguay,
 * Senegal, Laos, Zimbabwe, Ghana, Mali, Mozambique, Democratic Republic of the
 * Congo, Iraq, Maldives, Mongolia, Malawi, Qatar and Seychelles.
 *
 * Left out on purpose: countries already in queue-admin2-europe.json; Italy,
 * Spain and the United States of America (separate earlier instructions);
 * countries whose geoBoundaries metadata cites Wikimedia, Wikipedia,
 * OpenStreetMap, World Bank, OCHA-only or another non-national source
 * (for example India, Iran, Sri Lanka, Tunisia, Burkina Faso, Uzbekistan,
 * Myanmar, Somalia, Ethiopia, Cameroon, Comoros, Djibouti, Chad, East Timor,
 * Palestine, Kiribati, Botswana, Belarus, Panama, Colombia - Colombia's ADM2
 * is municipality-level); and countries whose ADM2 is municipality or
 * commune-level (for example Australia local government areas, Brazil
 * municipalities, Mexico municipios, Japan municipalities).
 *
 * Coverage check and naming follow the Europe queue: a unit already covered
 * by an existing record (bbox overlap over union above 0.6 or same normalized
 * name) is skipped; features produced by this layer itself (id prefix of the
 * layer) are left out of the coverage, name and id checks, so regeneration is
 * stable. Duplicate or colliding names are qualified with the parent admin1
 * name and then the country name. Ids are built from the feature's own name
 * so a qualification does not change an id. Each box is checked against the
 * country's Geofabrik .poly file. Geometry is used only for each bbox and is
 * never stored or published.
 *
 * Output: data/biking/crawl/queue-admin2-world.json. Earlier queue files are
 * read only.
 *
 * Usage: node scripts/biking/refill-queue-admin2-world.mjs [--dir /tmp/biking-adm2-world]
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import path from "node:path";

const DATE = "2027-01-01";
const OUT_FILE = "data/biking/crawl/queue-admin2-world.json";
const OLD_QUEUE = "data/biking/crawl/queue.json";
const ADMIN3_QUEUE = "data/biking/crawl/queue-admin3.json";
const ADMIN2_QUEUE = "data/biking/crawl/queue-admin2.json";
const EUROPE_QUEUE = "data/biking/crawl/queue-admin2-europe.json";
const LEDGER_FILE = "data/biking/crawl/ledger.json";
const INDEX_FILE = "/tmp/world-adm2/index-v1.json";
const RECORD_DIR = "data/biking/records";
const API = "https://www.geoboundaries.org/api/current/gbOpen";
const dirArg = process.argv.indexOf("--dir");
const DIR = dirArg > 0 ? process.argv[dirArg + 1] : "/tmp/biking-adm2-world";
mkdirSync(DIR, { recursive: true });

const COUNTRIES = [
  { "iso": "CAN", "iso2": "CA", "country": "Canada", "code": "ca-division", "geo": "ADM2", "extract": "north-america/canada/canada"},
  { "iso": "NZL", "iso2": "NZ", "country": "New Zealand", "code": "nz-territorial-authority", "geo": "ADM2", "extract": "australia-oceania/new-zealand/new-zealand"},
  { "iso": "ARG", "iso2": "AR", "country": "Argentina", "code": "ar-departamento", "geo": "ADM2", "extract": "south-america/argentina/argentina"},
  { "iso": "IDN", "iso2": "ID", "country": "Indonesia", "code": "id-regency", "geo": "ADM2", "extract": "asia/indonesia/indonesia"},
  { "iso": "CHN", "iso2": "CN", "country": "China", "code": "cn-county", "geo": "ADM2", "extract": "asia/china/china"},
  { "iso": "PHL", "iso2": "PH", "country": "Philippines", "code": "ph-province", "geo": "ADM2", "extract": "asia/philippines/philippines"},
  { "iso": "ECU", "iso2": "EC", "country": "Ecuador", "code": "ec-canton", "geo": "ADM2", "extract": "south-america/ecuador/ecuador"},
  { "iso": "THA", "iso2": "TH", "country": "Thailand", "code": "th-district", "geo": "ADM2", "extract": "asia/thailand/thailand"},
  { "iso": "ZMB", "iso2": "ZM", "country": "Zambia", "code": "zm-district", "geo": "ADM2", "extract": "africa/zambia/zambia"},
  { "iso": "EGY", "iso2": "EG", "country": "Egypt", "code": "eg-markaz", "geo": "ADM2", "extract": "africa/egypt/egypt"},
  { "iso": "KEN", "iso2": "KE", "country": "Kenya", "code": "ke-subcounty", "geo": "ADM2", "extract": "africa/kenya/kenya"},
  { "iso": "TZA", "iso2": "TZ", "country": "United Republic of Tanzania", "code": "tz-district", "geo": "ADM2", "extract": "africa/tanzania/tanzania"},
  { "iso": "PER", "iso2": "PE", "country": "Peru", "code": "pe-province", "geo": "ADM2", "extract": "south-america/peru/peru"},
  { "iso": "PNG", "iso2": "PG", "country": "Papua New Guinea", "code": "pg-district", "geo": "ADM2", "extract": "australia-oceania/papua-new-guinea/papua-new-guinea"},
  { "iso": "NAM", "iso2": "NA", "country": "Namibia", "code": "na-constituency", "geo": "ADM2", "extract": "africa/namibia/namibia"},
  { "iso": "YEM", "iso2": "YE", "country": "Yemen", "code": "ye-district", "geo": "ADM2", "extract": "asia/yemen/yemen"},
  { "iso": "BGD", "iso2": "BD", "country": "Bangladesh", "code": "bd-district", "geo": "ADM2", "extract": "asia/bangladesh/bangladesh"},
  { "iso": "MDG", "iso2": "MG", "country": "Madagascar", "code": "mg-district", "geo": "ADM2", "extract": "africa/madagascar/madagascar"},
  { "iso": "PRY", "iso2": "PY", "country": "Paraguay", "code": "py-district", "geo": "ADM2", "extract": "south-america/paraguay/paraguay"},
  { "iso": "SEN", "iso2": "SN", "country": "Senegal", "code": "sn-department", "geo": "ADM2", "extract": "africa/senegal-and-gambia/senegal-and-gambia"},
  { "iso": "LAO", "iso2": "LA", "country": "Laos", "code": "la-district", "geo": "ADM2", "extract": "asia/laos/laos"},
  { "iso": "ZWE", "iso2": "ZW", "country": "Zimbabwe", "code": "zw-district", "geo": "ADM2", "extract": "africa/zimbabwe/zimbabwe"},
  { "iso": "GHA", "iso2": "GH", "country": "Ghana", "code": "gh-district", "geo": "ADM2", "extract": "africa/ghana/ghana"},
  { "iso": "MLI", "iso2": "ML", "country": "Mali", "code": "ml-cercle", "geo": "ADM2", "extract": "africa/mali/mali"},
  { "iso": "MOZ", "iso2": "MZ", "country": "Mozambique", "code": "mz-district", "geo": "ADM2", "extract": "africa/mozambique/mozambique"},
  { "iso": "COD", "iso2": "CD", "country": "Democratic Republic of the Congo", "code": "cd-territory", "geo": "ADM2", "extract": "africa/congo-democratic-republic/congo-democratic-republic"},
  { "iso": "IRQ", "iso2": "IQ", "country": "Iraq", "code": "iq-district", "geo": "ADM2", "extract": "asia/iraq/iraq"},
  { "iso": "MDV", "iso2": "MV", "country": "Maldives", "code": "mv-atoll", "geo": "ADM2", "extract": "asia/maldives/maldives"},
  { "iso": "MNG", "iso2": "MN", "country": "Mongolia", "code": "mn-soum", "geo": "ADM2", "extract": "asia/mongolia/mongolia"},
  { "iso": "MWI", "iso2": "MW", "country": "Malawi", "code": "mw-district", "geo": "ADM2", "extract": "africa/malawi/malawi"},
  { "iso": "QAT", "iso2": "QA", "country": "Qatar", "code": "qa-zone", "geo": "ADM2", "extract": "asia/gcc-states/gcc-states"},
  { "iso": "SYC", "iso2": "SC", "country": "Seychelles", "code": "sc-region", "geo": "ADM2", "extract": "africa/seychelles/seychelles"},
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
const europeQueue = JSON.parse(readFileSync(EUROPE_QUEUE, "utf8"));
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
for (const r of [...oldQueue.regions, ...admin3Queue.regions, ...admin2Queue.regions, ...europeQueue.regions]) {
  if (!fromThisLayer(r.id)) existingRegionNames.add(norm(r.region));
}

const usedIds = new Set([...oldQueue.regions.map((r) => r.id), ...admin3Queue.regions.map((r) => r.id), ...admin2Queue.regions.map((r) => r.id), ...europeQueue.regions.map((r) => r.id)]);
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
  const skippedUnnamed = [];
  const features = [];
  for (const f of geo.features) {
    const p = f.properties ?? {};
    const name = String(p.shapeName ?? p.Name ?? p.ADM2_NAME ?? "")
      .replace(/\s+/g, " ")
      .replace(/--+/g, "-")
      .replace(/\s*\*+\s*$/g, "")
      .trim();
    if (!name) { skippedUnnamed.push(p.shapeID ?? null); continue; }
    const parent = String(p.ADM1_NAME ?? p.ADM2_NAME ?? "").replace(/\s+/g, " ").trim() || null;
    const pts = pointsOf(f.geometry);
    const bbox = bboxOf(pts);
    features.push({ name, parent, pts, bbox, property: p });
  }

  const skippedOutside = [];
  const uncovered = [];
  for (const f of features) {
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
    if (existingRegionNames.has(norm(name))) {
      const baseName = name;
      let k = 2;
      while (existingRegionNames.has(norm(name))) { name = `${baseName} (${k})`; k += 1; }
    }
    existingRegionNames.add(norm(name));

    /* Ids are built from the feature's own name, not the qualified region
       name, so a name qualification does not change an existing id. */
    const base = `${c.code}-${slugify(f.name)}`;
    let id = base;
    let k = 1;
    while (usedIds.has(id)) { k += 1; id = `${base}-${k}`; }
    usedIds.add(id);

    /* Box check: the box centre or a vertex sits inside the country polygon,
       and the box sits inside the polygon's own bbox (with a 1 degree slack
       when the centre and a vertex are both inside, for border and lake
       geometry such as Fuyuan and Lake Turkana). A unit whose centre and every
       vertex are outside the country extract (for example the Taiwan counties
       inside the geoBoundaries China file) is skipped. */
    const centreIn = ringContains(ring, centre[0], centre[1]);
    const anyVertexIn = f.pts.some(([lon, lat]) => ringContains(ring, lon, lat));
    const polyS = Math.min(...ring.map((p) => p[1]));
    const polyN = Math.max(...ring.map((p) => p[1]));
    const polyW = Math.min(...ring.map((p) => p[0]));
    const polyE = Math.max(...ring.map((p) => p[0]));
    const slack = centreIn && anyVertexIn ? 1.0 : 0.05;
    const inCountryBBox =
      f.bbox[0] >= polyS - slack && f.bbox[2] <= polyN + slack &&
      f.bbox[1] >= polyW - slack && f.bbox[3] <= polyE + slack;
    if (!(centreIn || anyVertexIn)) {
      skippedOutside.push({ name, bbox: f.bbox });
      continue;
    }
    if (!inCountryBBox) {
      mismatches.push({ id, region: name, bbox: f.bbox, centreIn, anyVertexIn, inCountryBBox });
      continue;
    }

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
  }

  summary.push({
    country: c.country,
    iso: c.iso,
    geoLevel: c.geo,
    level: "admin2",
    sourceFeatures: geo.features.length,
    skippedUnnamed: skippedUnnamed.length,
    skippedOutside: skippedOutside.length,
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
    "The next biking crawl queue after Europe: the district-level layer for admin1-only countries outside Europe whose geoBoundaries ADM2 metadata names an official national boundary source. One entry is one region: its bbox inside a Geofabrik extract. Bbox is south,west,north,east. Boundaries come from geoBoundaries gbOpen ADM2; boundary geometry is used only to compute each region's bbox and no boundary geometry is stored or published. This file is separate from the drained queues queue.json, queue-admin3.json and queue-admin2.json and from the Europe queue queue-admin2-europe.json, which are kept as they are. The crawl runner points at the active queue file and writes results to ledger.json.",
  world: {
    source: "https://www.geoboundaries.org/",
    retrieved: DATE,
    levels: ["admin2"],
    regions: newEntries.length,
    byCountry,
    extracts: extractCounts,
    boundaryNote:
      "geoBoundaries geometry is used only to compute each region's bbox. No boundary geometry is stored in this repository or published.",
    skippedCountries: [
      "Italy, Spain and the United States of America: separate earlier instructions / already covered levels",
      "Czechia, Finland, Ukraine: geoBoundaries metadata cites Wikimedia Commons, not an official source",
      "India, Iran, Sri Lanka, Tunisia, Burkina Faso, Uzbekistan, Myanmar, Somalia, Ethiopia, Cameroon, Comoros, Djibouti, Chad, East Timor, Palestine, Kiribati, Botswana, Belarus, Panama, Colombia: geoBoundaries metadata source is not a national official agency, or ADM2 is municipality-level",
      "Australia, Brazil, Mexico, Japan and other municipality/commune-level ADM2 countries: next layer is municipality-level and is left for a later queue",
    ],
    countries: summary,
  },
  regions: newEntries,
};
writeFileSync(OUT_FILE, `${JSON.stringify(queue, null, 1)}\n`);

console.log(
  "countries:",
  summary.map((s) => `${s.country}: ${s.units} ${s.geoLevel} units${s.skippedUnnamed ? ` (${s.skippedUnnamed} unnamed skipped)` : ""}${s.skippedOutside ? ` (${s.skippedOutside} outside extract skipped)` : ""}, ${s.alreadyCovered} covered, ${s.newRegions} new`).join("; "),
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
