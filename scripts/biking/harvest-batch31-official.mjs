#!/usr/bin/env node
/**
 * Official-first checks for the thirty-first queue batch: the next 25 admin-1
 * regions in queue order: the remaining 19 Bhutan districts (completes Bhutan
 * with 20 districts), all 5 Turkmenistan regions (completes Turkmenistan) and
 * Gabon's Wouleu-Ntem province.
 *
 * Bhutan: no reusable MTB route-line feed for these districts. Bhutan NSDI
 * publishes a Trek routes polyline dataset classed Open without a named CC
 * licence, surveyed by handheld GPS and validated by the Department of Tourism,
 * that says it serves hikers and mountain bikers but is a nationwide trekking
 * inventory of 64 lines (including one Kuenselphodrang Cycling Track in Thimphu
 * and the Trans Bhutan Trail); no mountain-bike trail network is named for the
 * districts in this batch; the NSDI road network is roads only; Tourism Council
 * of Bhutan and Department of Tourism adventure pages have narrative text and
 * approved trekking route tables without GPX or geometry and no reuse licence;
 * the 2026 Thimphu cycling trail network has no published geometry; the
 * national road register PDF has text endpoints only; the Bhutan Data Sharing
 * Platform has no trail or MTB dataset; park documents describe planned bike
 * trails without released geometry.
 *
 * Turkmenistan: no reusable open MTB route-line feed. the State Committee for
 * Tourism site was unreachable from outside and embassy pages describe more
 * than 200 hiking trails in prose with no names, coordinates, files or licence;
 * the Ministry of Construction and Architecture publishes no cartographic
 * downloads; Turkmenistan has no national geoportal or open data portal; the
 * Academy of Sciences GIS Laboratory produces navigation and archaeological
 * maps announced in news only with no download or open licence; protected-area
 * GIS holds reserve boundary polygons only and the SIC ICSD database publishes
 * assessment PDFs; tourism promotion sites are foreign or NGO and carry
 * descriptions only; state media cover mass bike rides and a highway marathon
 * without route files.
 *
 * Gabon: no reusable open MTB route-line feed. ANPN park pages could not be
 * retrieved and park trails appear as named walks in reports without coordinate
 * files, while Minkebe's management plan lists trail geometry as a data gap;
 * AGEOS publishes news and service descriptions for an imagery geoportal with
 * no public vector catalogue or licence; no national geoportal or open data
 * portal exists and Gabon Eco offers statistical indicators only; UGEO is a
 * university GeoNode whose 12 layers are OSM and GADM derivatives; tourism
 * sites are promotional or a hobby Vercel map with point markers only; the WRI
 * Atlas Forestier roads and park boundaries are unlicensed for redistribution
 * and not MTB routes; Gabon VTT and Nomad coverage is journalistic with no
 * geometry.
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
  "bt-lhuntshi",
  "bt-bumthang",
  "bt-ha",
  "bt-samchi",
  "bt-chhukha",
  "bt-geylegphug",
  "bt-shemgang",
  "bt-samdrup-jongkhar",
  "bt-tashigang",
  "bt-thimphu",
  "bt-paro",
  "bt-gasa",
  "bt-chirang",
  "bt-wangdi-phodrang",
  "bt-daga",
  "bt-punakha",
  "bt-mongar",
  "bt-tongsa",
  "bt-pemagatsel",
  "tm-chardzhou",
  "tm-mary",
  "tm-ahal",
  "tm-balkan",
  "tm-tashauz",
  "ga-wouleu-ntem",
];

const BT_CHECK = {
  name: "Bhutan NSDI (National Land Commission) / Tourism Council of Bhutan / Department of Tourism / Ministry of Infrastructure and Transport / Bhutan Data Sharing Platform / DoFPS",
  url: "https://nsdi.systems.gov.bt/data/Location",
  sourceType:
    "Bhutan NSDI publishes a Trek routes polyline dataset classed Open without a named CC licence, surveyed by handheld GPS and validated by the Department of Tourism, that says it serves hikers and mountain bikers but is a nationwide trekking inventory of 64 lines (including one Kuenselphodrang Cycling Track in Thimphu and the Trans Bhutan Trail); no mountain-bike trail network is named for this district; the NSDI road network is roads only; Tourism Council of Bhutan and Department of Tourism adventure pages have narrative text and approved trekking route tables without GPX or geometry and no reuse licence; the 2026 Thimphu cycling trail network has no published geometry; the national road register PDF has text endpoints only; the Bhutan Data Sharing Platform has no trail or MTB dataset; park documents describe planned bike trails without released geometry",
  reason:
    "no reusable MTB route-line feed for this district: NSDI's Open Trek routes dataset is a hiking and trekking inventory with at most the Thimphu Kuenselphodrang Cycling Track and no named MTB network, the road layer is roads only, tourism pages have prose and text tables without files, and the national data portal and parks publish no trail geometry",
};
const TM_CHECK = {
  name: "State Committee for Tourism / Ministry of Construction and Architecture / Academy of Sciences GIS Laboratory / Ministry of Environmental Protection / state media",
  url: "http://tourism.gov.tm",
  sourceType:
    "the State Committee for Tourism site was unreachable from outside and embassy pages describe more than 200 hiking trails in prose with no names, coordinates, files or licence; the Ministry of Construction and Architecture publishes no cartographic downloads; Turkmenistan has no national geoportal or open data portal; the Academy of Sciences GIS Laboratory produces navigation and archaeological maps announced in news only with no download or open licence; protected-area GIS holds reserve boundary polygons only and the SIC ICSD database publishes assessment PDFs; tourism promotion sites are foreign or NGO and carry descriptions only; state media cover mass bike rides and a highway marathon without route files",
  reason:
    "no reusable MTB route-line feed: tourism is unreachable or prose only, no national geoportal or open-data portal exists, the Academy GIS products are proprietary and not published, protected areas have boundary polygons only, and event coverage has no geometry",
};
const GA_CHECK = {
  name: "ANPN / AGEOS / Gabon Tourism / Gabon Eco / UGEO / WRI Atlas Forestier",
  url: "https://ageos.ga/",
  sourceType:
    "ANPN park pages could not be retrieved and park trails appear as named walks in reports without coordinate files, while Minkebe's management plan lists trail geometry as a data gap; AGEOS publishes news and service descriptions for an imagery geoportal with no public vector catalogue or licence; no national geoportal or open data portal exists and Gabon Eco offers statistical indicators only; UGEO is a university GeoNode whose 12 layers are OSM and GADM derivatives; tourism sites are promotional or a hobby Vercel map with point markers only; the WRI Atlas Forestier roads and park boundaries are unlicensed for redistribution and not MTB routes; Gabon VTT and Nomad coverage is journalistic with no geometry",
  reason:
    "no reusable MTB route-line feed: ANPN has no public trail geometry, AGEOS is imagery only, no national geoportal or open-data portal exists, UGEO is OSM-derived, tourism content is promotional, and the Atlas Forestier layers are roads and boundaries under restrictive terms",
};
const CHECKS = {};
for (const id of REGIONS) {
  const prefix = id.slice(0, 2);
  const base = prefix === "bt" ? BT_CHECK : prefix === "tm" ? TM_CHECK : GA_CHECK;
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
