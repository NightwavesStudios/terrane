#!/usr/bin/env node
/**
 * Official-first checks for the twenty-sixth queue batch: the next 25 admin-1
 * regions in queue order: all 4 Federated States of Micronesia states
 * (completes Micronesia), all 11 Bermuda parishes (completes Bermuda) and 10
 * Seychelles districts (first part of Seychelles).
 *
 * Micronesia: no reusable open MTB route-line feed. Visit Micronesia publishes
 * hiking-trail descriptions only and its terms prohibit reproduction; Visit
 * Chuuk links Google Maps only; Yap Visitors Bureau sells a guidebook without
 * downloadable tracks; Visit Kosrae links Google Maps under all rights
 * reserved; Visit Pohnpei links out without route data; the Digital Atlas of
 * Micronesia has a Pohnpei hiking-trail layer and roads but no MTB layer and
 * no verified licence on its own site; the FSM Environment Data Portal has no
 * biking or trail dataset; the private Pohnpei Eco-Adventure Guide names 12
 * MTB routes but links only Google Maps, and its public-domain GPS files cover
 * POIs, coastline and paddling routes, not the biking routes.
 *
 * Bermuda: no reusable open MTB route-line feed. Bermuda Tourism Authority
 * articles describe the Railway Trail and Southlands without route files and
 * its terms limit use to personal non-commercial viewing and prohibit
 * automated downloading; the Department of Planning ArcGIS road layer includes
 * 29 Railway Trail segments but it is incomplete, shared-use rather than
 * MTB-specific, and has no express reuse licence; the National Parks layer is
 * polygons only; the Department of Parks publishes a PDF map series only;
 * parish and municipal sites offer no route files; no official open-data
 * portal exists; Government of Bermuda terms state Crown copyright with no
 * licence unless expressly stated.
 *
 * Seychelles: no reusable open MTB route-line feed. Seychelles WebGIS exports
 * PDF/GeoTIFF map images only, has no trail or cycling layer and its disclaimer
 * bars use as official documents; the Centre for GIS REST services list
 * districts, parcels, slopes and bus stops but no trails or routes and carry no
 * licence; the 2020 spatial data sharing policy sets a framework for Creative
 * Commons release but no trail dataset is designated open; SPGA publishes
 * official nature trails as hiking PDF brochures without coordinates or
 * licence; Tourism Seychelles publishes walks-and-trails PDFs and operator
 * listings without geometry; SNPA redirects trail downloads to SPGA; the
 * Marine Spatial Plan is marine zones under restrictive terms; no national
 * open-data portal exists.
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
  "fm-kosrae",
  "fm-pohnpei",
  "fm-chuuk",
  "fm-yap",
  "bm-hamilton",
  "bm-smith-s",
  "bm-devonshire",
  "bm-pembroke-bermuda",
  "bm-city-of-hamilton",
  "bm-paget",
  "bm-warwick",
  "bm-southampton",
  "bm-sandys",
  "bm-saint-george-s",
  "bm-city-of-saint-george",
  "sc-outer-islands",
  "sc-la-digue-and-inner-islands",
  "sc-grand-anse",
  "sc-anse-boileau",
  "sc-baie-lazare",
  "sc-takamaka",
  "sc-anse-royale",
  "sc-au-cap",
  "sc-anse-aux-pins",
  "sc-pointe-la-rue",
];

const FM_CHECK = {
  name: "Visit Micronesia / Visit Chuuk / Yap Visitors Bureau / Visit Kosrae / Visit Pohnpei / Digital Atlas of Micronesia / FSM Environment Data Portal / Pohnpei Eco-Adventure Guide",
  url: "https://visit-micronesia.fm/mountain-and-hiking-trail",
  sourceType:
    "Visit Micronesia publishes hiking-trail descriptions only and its terms prohibit reproduction; Visit Chuuk links Google Maps only; Yap Visitors Bureau sells a guidebook without downloadable tracks; Visit Kosrae links Google Maps under all rights reserved; Visit Pohnpei links out without route data; the Digital Atlas of Micronesia has a Pohnpei hiking-trail layer and roads but no MTB layer and no verified licence on its own site; the FSM Environment Data Portal has no biking or trail dataset; the private Pohnpei Eco-Adventure Guide names 12 MTB routes but links only Google Maps, and its public-domain GPS files cover POIs, coastline and paddling routes, not the biking routes",
  reason:
    "no reusable MTB route-line feed: official tourism and state sites have hiking text or Google Maps links only, the Digital Atlas has hiking trails and roads but no MTB layer or verified licence, the environment portal has no trail dataset, and the private Pohnpei guide's named MTB routes are Google Maps links without downloadable geometry",
};
const BM_CHECK = {
  name: "Bermuda Tourism Authority / Department of Planning GIS / Department of Parks / Government of Bermuda / parish councils / no national open data portal",
  url: "https://gis.planning.gov.bm/arcgis/rest/services/PlanningLayers_BermudaPlan2018/MapServer",
  sourceType:
    "Bermuda Tourism Authority articles describe the Railway Trail and Southlands without route files and its terms limit use to personal non-commercial viewing and prohibit automated downloading; the Department of Planning ArcGIS road layer includes 29 Railway Trail segments but it is incomplete, shared-use rather than MTB-specific, and has no express reuse licence; the National Parks layer is polygons only; the Department of Parks publishes a PDF map series only; parish and municipal sites offer no route files; no official open-data portal exists; Government of Bermuda terms state Crown copyright with no licence unless expressly stated",
  reason:
    "no reusable MTB route-line feed: BTA has articles only under restrictive terms, the Planning GIS Railway Trail is incomplete shared-use road segments with no reuse licence, parks publish a PDF map series, parish sites have no route files, no open-data portal exists, and government terms reserve Crown copyright",
};
const SC_CHECK = {
  name: "Seychelles WebGIS (Centre for GIS) / gis.gov.sc REST services / SPGA / Tourism Seychelles / SNPA / Seychelles Marine Spatial Plan / no national open data portal",
  url: "https://www.webgis.gov.sc/",
  sourceType:
    "Seychelles WebGIS exports PDF/GeoTIFF map images only, has no trail or cycling layer and its disclaimer bars use as official documents; the Centre for GIS REST services list districts, parcels, slopes and bus stops but no trails or routes and carry no licence; the 2020 spatial data sharing policy sets a framework for Creative Commons release but no trail dataset is designated open; SPGA publishes official nature trails as hiking PDF brochures without coordinates or licence; Tourism Seychelles publishes walks-and-trails PDFs and operator listings without geometry; SNPA redirects trail downloads to SPGA; the Marine Spatial Plan is marine zones under restrictive terms; no national open-data portal exists",
  reason:
    "no reusable MTB route-line feed: WebGIS is map-only with no trail layer or licence, GIS REST services have no trail layer, no trail dataset is designated open under the data-sharing policy, SPGA and Tourism Seychelles publish hiking PDFs and operator listings without geometry, SNPA has no files, the marine atlas is restrictive, and no open-data portal exists",
};
const CHECKS = {};
for (const id of REGIONS) {
  const prefix = id.slice(0, 2);
  const base = prefix === "fm" ? FM_CHECK : prefix === "bm" ? BM_CHECK : SC_CHECK;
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
