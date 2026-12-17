#!/usr/bin/env node
/**
 * Official-first checks for the twenty-third queue batch: the next 25 admin-1
 * regions in queue order: the last 4 Vanuatu provinces (completes Vanuatu) and
 * 21 Bahamas districts.
 *
 * Vanuatu: no reusable open MTB route-line feed. Vanuatu Tourism Office
 * publishes static PDF/JPG maps with no licence and a narrative operator
 * listing for the Dog's Neck Cycle Trail without downloadable geometry; the
 * Ministry of Lands GeoNode is hazard-focused and did not expose a trail or
 * cycling dataset; the SPREP-owned Environment Data Portal has no recreation or
 * trail dataset; the Ministry of Lands publishes no recreation routes; DEPC
 * maps show protected-area boundaries only; Port Vila City Council has one PDF
 * map; SPREP PIPAP has protected-area PDFs.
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
  "vu-malampa",
  "vu-sanma",
  "vu-penama",
  "vu-torba",
  "bs-inagua",
  "bs-mayaguana",
  "bs-acklins",
  "bs-crooked-island-and-long-cay",
  "bs-exuma",
  "bs-long-island",
  "bs-rum-cay",
  "bs-black-point",
  "bs-san-salvador",
  "bs-central-andros",
  "bs-mangrove-cay",
  "bs-south-andros",
  "bs-cat-island",
  "bs-new-providence",
  "bs-north-andros",
  "bs-central-eleuthera",
  "bs-north-eleuthera",
  "bs-south-eleuthera",
  "bs-berry-islands",
  "bs-moore-s-island",
  "bs-city-of-freeport",
];

const VU_CHECK = {
  name: "Vanuatu Tourism Office / Ministry of Lands GeoNode / Vanuatu Environment Data Portal (SPREP) / Ministry of Lands / DEPC / Port Vila City Council",
  url: "https://vanuatu.travel/en/plan/planning-tools/planning-downloads",
  sourceType:
    "Vanuatu Tourism Office publishes static PDF/JPG maps with no licence and a narrative operator listing for the Dog's Neck Cycle Trail without downloadable geometry; the Ministry of Lands GeoNode is hazard-focused and did not expose a trail or cycling dataset; the SPREP-owned Environment Data Portal has no recreation or trail dataset; the Ministry of Lands publishes no recreation routes; DEPC maps show protected-area boundaries only; Port Vila City Council has one PDF map; SPREP PIPAP has protected-area PDFs",
  reason:
    "no reusable MTB route-line feed: VTO has static maps and an operator listing with no geometry or licence, the lands GeoNode is hazard-focused with no trail dataset, the environment portal has no recreation dataset, DEPC and PIPAP show boundaries only, and the city council publishes a PDF map",
};
const BS_CHECK = {
  name: "BNGIS Centre / Bahamas Ministry of Tourism / Bahamas National Trust / Clifton Heritage Authority / Bahamas Forestry Unit / Grand Bahama Port Authority GIS / no national open data portal",
  url: "https://www.bngis.gov.bs/map-publication-domain",
  sourceType:
    "BNGIS's map publication page disclaims any right to use and offers on-screen maps only, with no trails layer, and its ArcGIS demo hub has zero datasets and an empty terms link; Bahamas.com lists private bike operators with map markers only; the Bahamas National Trust publishes hiking-only pages and an embedded map under all rights reserved; Clifton Heritage Authority lists hiking and tours without files; the Forestry Unit publishes no trail dataset; no national open-data portal exists; Grand Bahama Port Authority GIS data are CC BY 4.0 but cover roads, parcels and services only, with recreation as 20 point features and no trails; the GFNY Bahamas GPX is a private road event with no licence",
  reason:
    "no reusable MTB route-line feed: BNGIS disclaims reuse and has no trails layer, its demo hub has zero datasets, tourism pages list operators only, BNT and Clifton are hiking-only with all rights reserved, the Forestry Unit publishes no data, GBPA CC BY 4.0 data have no trail lines (points only), no national open-data portal exists, and the only GPX is a private road event",
};
const CHECKS = {};
for (const id of REGIONS) {
  const base = id.startsWith("vu-") ? VU_CHECK : BS_CHECK;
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
