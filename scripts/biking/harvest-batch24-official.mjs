#!/usr/bin/env node
/**
 * Official-first checks for the twenty-fourth queue batch: the next 25 admin-1
 * regions in queue order: the last 9 Bahamas districts (completes The
 * Bahamas), 13 East Timor municipalities (completes East Timor) and 3 French
 * Polynesia divisions (Tuamotu-Gambier, Windward Islands, Leeward Islands).
 *
 * Bahamas: no reusable open MTB route-line feed. BNGIS's map publication page
 * disclaims any right to use and offers on-screen maps only, with no trails
 * layer, and its ArcGIS demo hub has zero datasets and an empty terms link;
 * Bahamas.com lists private bike operators with map markers only; the Bahamas
 * National Trust publishes hiking-only pages and an embedded map under all
 * rights reserved; Clifton Heritage Authority lists hiking and tours without
 * files; the Forestry Unit publishes no trail dataset; no national open-data
 * portal exists; Grand Bahama Port Authority GIS data are CC BY 4.0 but cover
 * roads, parcels and services only, with recreation as 20 point features and
 * no trails; the GFNY Bahamas GPX is a private road event with no licence.
 *
 * East Timor: no reusable open MTB route-line feed. The official tourism
 * portal describes mountain-biking highlights without named route geometry and
 * its footer says all rights reserved; Atauro Tourism/ATKOMA lists four rides
 * as text without files or licence; Trekking East Timor lists four cycle rides
 * as descriptions and sells maps without an open licence; SEFlorestal publishes
 * park pages without route files; SNAP itineraries are driving and walking
 * only under all rights reserved; CNDG/DGOT exposes no accessible geoportal or
 * MTB layer; the municipal/MOP open-data portals have no trail dataset.
 *
 * French Polynesia: no reusable open MTB route-line feed. Tefenua's default
 * Licence Ouverte Etalab 2.0 covers a road network with unnamed sentier and
 * pedestrian-way segments but no named MTB itineraries and no VTT/cycling
 * dataset; BD TOPO's sentier class is explicitly pedestrian; data.gouv.fr's
 * BD CARTO PF under CC-BY is road/voirie axes; Tahiti Tourisme's hiking pages
 * have no geometry or open licence and its cycling maps are JPG images;
 * fm27's hiking programme publishes PDFs only; DTT publishes cycle-lane JPG
 * maps; the VTT federation publishes no GPX or licence; environment and
 * agriculture themes have no trails.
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
  "bs-west-grand-bahama",
  "bs-east-grand-bahama",
  "bs-central-abaco",
  "bs-south-abaco",
  "bs-north-abaco",
  "bs-bimini",
  "bs-ragged-island",
  "bs-harbour-island",
  "bs-spanish-wells",
  "tl-ambeno",
  "tl-bobonaro",
  "tl-cova-lima",
  "tl-ainaro",
  "tl-manufahi",
  "tl-manatuto",
  "tl-viqueque",
  "tl-lautem",
  "tl-baucau",
  "tl-dili",
  "tl-liquica",
  "tl-ermera",
  "tl-aileu",
  "pf-tuamotu-gambier",
  "pf-windward-islands",
  "pf-leeward-islands",
];

const BS_CHECK = {
  name: "BNGIS Centre / Bahamas Ministry of Tourism / Bahamas National Trust / Clifton Heritage Authority / Bahamas Forestry Unit / Grand Bahama Port Authority GIS / no national open data portal",
  url: "https://www.bngis.gov.bs/map-publication-domain",
  sourceType:
    "BNGIS's map publication page disclaims any right to use and offers on-screen maps only, with no trails layer, and its ArcGIS demo hub has zero datasets and an empty terms link; Bahamas.com lists private bike operators with map markers only; the Bahamas National Trust publishes hiking-only pages and an embedded map under all rights reserved; Clifton Heritage Authority lists hiking and tours without files; the Forestry Unit publishes no trail dataset; no national open-data portal exists; Grand Bahama Port Authority GIS data are CC BY 4.0 but cover roads, parcels and services only, with recreation as 20 point features and no trails; the GFNY Bahamas GPX is a private road event with no licence",
  reason:
    "no reusable MTB route-line feed: BNGIS disclaims reuse and has no trails layer, its demo hub has zero datasets, tourism pages list operators only, BNT and Clifton are hiking-only with all rights reserved, the Forestry Unit publishes no data, GBPA CC BY 4.0 data have no trail lines (points only), no national open-data portal exists, and the only GPX is a private road event",
};
const TL_CHECK = {
  name: "Timor-Leste tourism portal / Atauro Tourism (ATKOMA) / Trekking East Timor / SEFloresta / SNAP / CNDG-DGOT / municipal and MOP open data portals",
  url: "https://timorleste.tl/experiences/mountain-biking",
  sourceType:
    "the official tourism portal describes mountain-biking highlights without named route geometry and its footer says all rights reserved; Atauro Tourism/ATKOMA lists four rides as text without files or licence; Trekking East Timor lists four cycle rides as descriptions and sells maps without an open licence; SEFloresta publishes park pages without route files; SNAP itineraries are driving and walking only under all rights reserved; CNDG/DGOT exposes no accessible geoportal or MTB layer; the municipal and MOP open-data portals have no trail dataset",
  reason:
    "no reusable MTB route-line feed: the tourism portal has descriptions only and all rights reserved, Atauro and Trekking East Timor publish text without GPX or licence, SEFloresta and SNAP have no route files, CNDG/DGOT has no accessible trail layer, and the open-data portals have no trail dataset",
};
const PF_CHECK = {
  name: "Tefenua open data portal / BD TOPO PF / data.gouv.fr BD CARTO PF / Tahiti Tourisme / fm27 / DTT / Tahiti cycling federation",
  url: "https://www.tefenua.data.gov.pf/pages/opendata",
  sourceType:
    "Tefenua's default Licence Ouverte Etalab 2.0 covers a road network with unnamed sentier and pedestrian-way segments but no named MTB itineraries and no VTT/cycling dataset; BD TOPO's sentier class is explicitly pedestrian; data.gouv.fr's BD CARTO PF under CC-BY is road/voirie axes; Tahiti Tourisme's hiking pages have no geometry or open licence and its cycling maps are JPG images; fm27's hiking programme publishes PDFs only; DTT publishes cycle-lane JPG maps; the VTT federation publishes no GPX or licence; environment and agriculture themes have no trails",
  reason:
    "no reusable MTB route-line feed: Tefenua has open road data with unnamed path segments but no named MTB routes, BD TOPO paths are pedestrian, BD CARTO is road axes, tourism pages and maps have no geometry or open licence, and the VTT federation publishes no files",
};
const CHECKS = {};
for (const id of REGIONS) {
  const prefix = id.slice(0, 2);
  const base = prefix === "bs" ? BS_CHECK : prefix === "tl" ? TL_CHECK : PF_CHECK;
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
