#!/usr/bin/env node
/**
 * Official-first checks for the twenty-seventh queue batch: the next 25 admin-1
 * regions in queue order: the remaining 16 Seychelles districts (completes
 * Seychelles), all 3 United States Virgin Islands districts (completes the
 * USVI) and the first 6 Samoa districts.
 *
 * Seychelles: no reusable open MTB route-line feed (see batch 26 check).
 *
 * US Virgin Islands: no reusable open MTB route-line feed. DPNR Territorial
 * Parks publishes a Mount Eagle Trail Network feature layer with 3 named
 * multi-use segments on Saint Croix but no licence and an unlisted Perseverance
 * Trail layer on Saint Thomas; NPS public-domain trail lines for Virgin Islands
 * National Park cover hiking trails, and the park compendium prohibits bicycles
 * and e-bikes on all park trails; the Lt. Governor GIS Division gallery has
 * aerials, parcels, estates, street addressing and SHPO/water data but no trail
 * layer and no open licence; visitUSVI has hiking and outdoor descriptions
 * without geometry or licence; the University-run GeoACCESS hub has 15 datasets
 * with no trails and no licence; VITAL is an NGO without downloadable licensed
 * files.
 *
 * Samoa: no reusable open MTB route-line feed. Samoa Tourism Authority biking
 * and tracks-and-trails pages are prose and PDF leaflets with no named MTB
 * trails, geometry or reuse licence; MNRE's Spatial Information Agency releases
 * spatial data only through signed bilateral licence agreements under the
 * Spatial Information Agency Act 2010 and publishes topographic/cadastral data
 * without a recreation trail layer; the Ministry of Lands and Survey site has
 * no download portal; the Samoa Country Data Hub has about 29 statistics and
 * global reference datasets with no trail or cycling data; the SPREP-hosted
 * environment portal offers open terms but its only trail or road layers are
 * OpenStreetMap extracts; Outdoor Samoa sells packaged road touring itineraries
 * and paid app trail info.
 *
 * Each region records its check and keeps OpenStreetMap map-only fill where
 * present; the overlap filter keeps existing country and admin-1 records
 * unchanged.
 */
import { readFileSync, readdirSync, writeFileSync, existsSync } from "node:fs";
import path from "node:path";

const DATE = "2026-12-17";
const queue = JSON.parse(readFileSync("data/biking/crawl/queue.json", "utf8"));
const sources = JSON.parse(readFileSync("data/biking/sources.json", "utf8"));
const access = JSON.parse(readFileSync("data/biking/crawl/access.json", "utf8"));
const ledger = JSON.parse(readFileSync("data/biking/crawl/ledger.json", "utf8"));
const regionMeta = new Map(queue.regions.map((r) => [r.id, r]));

const REGIONS = [
  "sc-cascade",
  "sc-roche-caiman",
  "sc-plaisance",
  "sc-mont-fleuri",
  "sc-bel-air",
  "sc-english-river",
  "sc-anse-etoile",
  "sc-glacis",
  "sc-beau-vallon",
  "sc-bel-ombre",
  "sc-port-glaud",
  "sc-baie-sainte-anne",
  "sc-grand-anse-praslin",
  "sc-mont-buxton",
  "sc-saint-louis",
  "sc-les-mamelles",
  "vi-saint-croix",
  "vi-saint-john",
  "vi-saint-thomas-united-states-virgin-islands",
  "ws-gaga-emauga",
  "ws-gaga-ifomauga",
  "ws-vaisigano",
  "ws-satupa-itea",
  "ws-palauli",
  "ws-fa-asaleleaga",
];

const SC_CHECK = {
  name: "Seychelles WebGIS (Centre for GIS) / gis.gov.sc REST services / SPGA / Tourism Seychelles / SNPA / Seychelles Marine Spatial Plan / no national open data portal",
  url: "https://www.webgis.gov.sc/",
  sourceType:
    "Seychelles WebGIS exports PDF/GeoTIFF map images only, has no trail or cycling layer and its disclaimer bars use as official documents; the Centre for GIS REST services list districts, parcels, slopes and bus stops but no trails or routes and carry no licence; the 2020 spatial data sharing policy sets a framework for Creative Commons release but no trail dataset is designated open; SPGA publishes official nature trails as hiking PDF brochures without coordinates or licence; Tourism Seychelles publishes walks-and-trails PDFs and operator listings without geometry; SNPA redirects trail downloads to SPGA; the Marine Spatial Plan is marine zones under restrictive terms; no national open-data portal exists",
  reason:
    "no reusable MTB route-line feed: WebGIS is map-only with no trail layer or licence, GIS REST services have no trail layer, no trail dataset is designated open under the data-sharing policy, SPGA and Tourism Seychelles publish hiking PDFs and operator listings without geometry, SNPA has no files, the marine atlas is restrictive, and no open-data portal exists",
};
const VI_CHECK = {
  name: "USVI DPNR Division of Territorial Parks / NPS Virgin Islands National Park trails / USVI Lt. Governor GIS Division / visitUSVI / GeoACCESS / VITAL",
  url: "https://www.arcgis.com/home/item.html?id=072cfc1d512243cea348a87e63558871",
  sourceType:
    "DPNR Territorial Parks publishes a Mount Eagle Trail Network feature layer with 3 named multi-use segments on Saint Croix but no licence and an unlisted Perseverance Trail layer on Saint Thomas; NPS public-domain trail lines for Virgin Islands National Park cover hiking trails, and the park compendium prohibits bicycles and e-bikes on all park trails; the Lt. Governor GIS Division gallery has aerials, parcels, estates, street addressing and SHPO/water data but no trail layer and no open licence; visitUSVI has hiking and outdoor descriptions without geometry or licence; the University-run GeoACCESS hub has 15 datasets with no trails and no licence; VITAL is an NGO without downloadable licensed files",
  reason:
    "no reusable MTB route-line feed: DPNR has 3 unlicensed Mount Eagle segments and an unverified Perseverance layer, NPS Virgin Islands trail lines are public-domain hiking trails where bicycles are banned, the territorial GIS gallery and GeoACCESS hub have no trail datasets, visitUSVI has descriptions only, and VITAL publishes no licensed files",
};
const WS_CHECK = {
  name: "Samoa Tourism Authority / MNRE Spatial Information Agency / Ministry of Lands and Survey / Samoa Country Data Hub / Samoa Environment Data Portal / Outdoor Samoa",
  url: "https://www.samoa.travel/plan-book/getting-around-samoa/biking",
  sourceType:
    "Samoa Tourism Authority biking and tracks-and-trails pages are prose and PDF leaflets with no named MTB trails, geometry or reuse licence; MNRE's Spatial Information Agency releases spatial data only through signed bilateral licence agreements under the Spatial Information Agency Act 2010 and publishes topographic/cadastral data without a recreation trail layer; the Ministry of Lands and Survey site has no download portal; the Samoa Country Data Hub has about 29 statistics and global reference datasets with no trail or cycling data; the SPREP-hosted environment portal offers open terms but its only trail or road layers are OpenStreetMap extracts; Outdoor Samoa sells packaged road touring itineraries and paid app trail info",
  reason:
    "no reusable MTB route-line feed: STA has prose and PDF leaflets, MNRE releases spatial data only by signed licence agreement with no trail layer, the lands site has no downloads, the Country Data Hub has no trail data, the environment portal's only trail or road layers are OpenStreetMap extracts, and operator routes are paid or on sealed roads",
};
const CHECKS = {};
for (const id of REGIONS) {
  const prefix = id.slice(0, 2);
  const base = prefix === "sc" ? SC_CHECK : prefix === "vi" ? VI_CHECK : WS_CHECK;
  CHECKS[id] = { ...base, sourceId: `${id}-official-check` };
}

function nameKey(s) {
  return String(s ?? "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}
function writeJson(file, obj) {
  writeFileSync(file, `${JSON.stringify(obj, null, 1)}\n`);
}

function overlapFilter() {
  const NEWSET = new Set(REGIONS);
  const recDir = "data/biking/records";
  const geoDir = "data/biking/geometry";
  const keyFor = (t, lines) => {
    const l = lines[t.id];
    if (!Array.isArray(l) || l.length < 2) return null;
    const s = l[0];
    return `${nameKey(t.name)}|${s[1].toFixed(3)}|${s[0].toFixed(3)}`;
  };
  const oldKeys = new Set();
  for (const f of readdirSync(recDir).filter((x) => x.endsWith(".json"))) {
    const id = f.replace(/\.json$/, "");
    if (NEWSET.has(id)) continue;
    const r = JSON.parse(readFileSync(path.join(recDir, f), "utf8"));
    const g = JSON.parse(readFileSync(path.join(geoDir, f), "utf8"));
    for (const t of r.trails ?? []) {
      const k = keyFor(t, g.lines ?? {});
      if (k) oldKeys.add(k);
    }
  }
  const newKeys = new Set();
  let dropped = 0;
  const byRegion = {};
  for (const id of [...REGIONS].sort()) {
    if (!existsSync(path.join(recDir, `${id}.json`))) continue;
    const rf = path.join(recDir, `${id}.json`);
    const gf = path.join(geoDir, `${id}.json`);
    const rec = JSON.parse(readFileSync(rf, "utf8"));
    const geo = JSON.parse(readFileSync(gf, "utf8"));
    geo.lines ??= {};
    const keep = [];
    let d = 0;
    for (const t of rec.trails) {
      const k = keyFor(t, geo.lines);
      if (k && (oldKeys.has(k) || newKeys.has(k))) {
        rec.rejected.push({
          name: t.name,
          reason: "duplicate of an existing region record at the same point",
        });
        delete geo.lines[t.id];
        d += 1;
      } else {
        if (k) newKeys.add(k);
        keep.push(t);
      }
    }
    if (d) {
      rec.trails = keep;
      for (const a of rec.areas) {
        a.trails = rec.trails.filter((t) => t.parentAreaId === a.id).length;
      }
      rec.areas = rec.areas.filter(
        (a) => a.accessKind === "official" || rec.trails.some((t) => t.parentAreaId === a.id),
      );
      const note = `Overlap filter: ${d} published trails duplicate an existing region record at the same name and point; they stay in the audit list and are not published twice.`;
      if (!rec.method.includes(note)) rec.method = `${rec.method} ${note}`;
      writeJson(rf, rec);
      writeJson(gf, geo);
      byRegion[id] = d;
      dropped += d;
    }
  }
  console.log(`overlap filter dropped ${dropped}${dropped ? ` (${JSON.stringify(byRegion)})` : ""}`);
}

function main() {
  for (const regionId of REGIONS) {
    if (!regionMeta.has(regionId)) throw new Error(`queue has no region ${regionId}`);
    if (!existsSync(`data/biking/records/${regionId}.json`)) {
      throw new Error(`record not ready for ${regionId}; run the crawl first`);
    }
    if (!ledger.done.some((e) => e.id === regionId)) {
      const meta = regionMeta.get(regionId);
      ledger.failed = ledger.failed.filter((e) => e.id !== regionId);
      ledger.done.push({
        id: regionId,
        region: meta.region,
        country: meta.country,
        batch: DATE,
        finished: DATE,
      });
    }
  }

  for (const c of Object.values(CHECKS)) {
    sources[c.sourceId] = {
      name: c.name,
      url: c.url,
      tier: 3,
      licence: "government-work-attribution",
      licenceUrl: c.url,
      attribution: c.name,
      retrieved: DATE,
      reusable: true,
      note: `Official-first check ${DATE}: ${c.reason}`,
    };
  }

  overlapFilter();

  for (const regionId of REGIONS) {
    const rec = JSON.parse(readFileSync(`data/biking/records/${regionId}.json`, "utf8"));
    const officialCount = rec.trails.filter((t) => t.accessKind === "official").length;
    const mapOnly = rec.trails.length - officialCount;
    const entry = ledger.done.find((e) => e.id === regionId);
    if (!entry) throw new Error(`ledger has no done entry for ${regionId}`);
    const c = CHECKS[regionId];
    const check = {
      sourceType: c.sourceType,
      scope:
        rec.trails.length === 0
          ? `${c.reason}. No map-data trails were found.`
          : `${c.reason}. Map fallback: ${rec.trails.length} mapped trails stay map-only.`,
    };
    access.regions[regionId] = {
      access: "map-only",
      source: null,
      sourceType: check.sourceType,
      scope: check.scope,
    };
    entry.batch = DATE;
    entry.finished = DATE;
    entry.access = "map-only";
    entry.accessScope = check.scope;
    entry.source = null;
    entry.sourceType = check.sourceType;
    entry.trails = rec.trails.length;
    entry.official = officialCount;
    entry.mapOnly = mapOnly;
    entry.withheld = rec.rejected.length;
    entry.areas = rec.areas.length;
    entry.note = check.scope;
    console.log(
      `${regionId}: trails ${rec.trails.length}, official ${officialCount}, mapOnly ${mapOnly}, withheld ${rec.rejected.length}, areas ${rec.areas.length}`,
    );
  }

  const doneIds = new Set(ledger.done.map((e) => e.id));
  ledger.queued = ledger.queued.filter((e) => !doneIds.has(e.id));
  ledger.failed = ledger.failed.filter((e) => !doneIds.has(e.id));
  ledger.done.sort((a, b) => String(a.id).localeCompare(String(b.id)));
  const sum = (key) => ledger.done.reduce((t, e) => t + (e[key] ?? 0), 0);
  ledger.counts = {
    regions: queue.regions.length,
    done: ledger.done.length,
    failed: ledger.failed.length,
    queued: ledger.queued.length,
    trails: sum("trails"),
    official: sum("official"),
    mapOnly: sum("mapOnly"),
    withheld: sum("withheld"),
    areas: sum("areas"),
    empty: ledger.done.filter((e) => (e.trails ?? 0) === 0).length,
  };
  ledger.updated = DATE;
  writeJson("data/biking/sources.json", sources);
  writeJson("data/biking/crawl/access.json", access);
  writeJson("data/biking/crawl/ledger.json", ledger);
  console.log("LEDGER COUNTS", JSON.stringify(ledger.counts));
}
main();
