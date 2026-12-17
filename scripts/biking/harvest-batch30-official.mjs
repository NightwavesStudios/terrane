#!/usr/bin/env node
/**
 * Official-first checks for the thirtieth queue batch: the next 25 admin-1
 * regions in queue order: the last 4 Guinea-Bissau regions (completes
 * Guinea-Bissau), all 10 Solomon Islands provinces (completes Solomon
 * Islands), all 10 Suriname districts (completes Suriname) and 1 Bhutan
 * district (Tashi Yangtse).
 *
 * Guinea-Bissau: no reusable open MTB route-line feed (see batch 29 check).
 *
 * Solomon Islands: no reusable open MTB route-line feed. Tourism Solomons has
 * no mountain-biking section and its 2023-24 visitors guide mentions push bikes
 * on Rennell and Bellona only as general transport with no named routes, under
 * terms that prohibit copying or redistribution; the Ministry of Culture and
 * Tourism publishes mandate and service text only; the Ministry of Lands,
 * Housing and Survey NGIC sells maps and supplies digital GIS data only to
 * ministries and NGOs for national projects at the Surveyor General's
 * discretion with no public geoportal or open licence; the Solomon Islands
 * Country Data Hub shows no trail, cycling or route layer; the SPREP-hosted
 * environment portal offers open terms but its only transport or trail layer is
 * an OpenStreetMap extract; provincial government pages are static profiles;
 * the SolGeo-FIMS forestry geoportal has no identified tourism, cycling or MTB
 * dataset.
 *
 * Suriname: no reusable open MTB route-line feed. the Suriname Tourism Board
 * cycling page is prose about the East-West link with no route, map or licence;
 * the SurinameOnline open data portal has 3 datasets (districts, ressorts,
 * rivers) with no trails, roads or cycling data and no open licence; the
 * GONINI/SLMS national geoportal is a viewer of land cover, forestry and
 * species layers with PDF export only and no licence; the ministry's
 * Geospatial Intelligence Hub is internal with no public catalogue or terms;
 * STINASU describes Brownsberg trail names in a research report without
 * coordinates or published GIS data; ABS holds roads internally without
 * download or licence; the Country Data Hub has statistics and no trail layer;
 * MapBiomas has CC BY-SA raster land cover only.
 *
 * Bhutan: no reusable MTB route-line feed for Tashi Yangtse. Bhutan NSDI
 * publishes a Trek routes polyline dataset classed Open without a named CC
 * licence, surveyed by handheld GPS and validated by the Department of Tourism,
 * that says it serves hikers and mountain bikers but is a nationwide trekking
 * inventory of 64 lines (including one Kuenselphodrang Cycling Track in Thimphu
 * and the Trans Bhutan Trail) with no mountain-bike route named in Tashi
 * Yangtse; the NSDI road network is roads only; Tourism Council of Bhutan and
 * Department of Tourism adventure pages have narrative text and approved
 * trekking route tables without GPX or geometry and no reuse licence; the 2026
 * Thimphu cycling trail network has no published geometry; the national road
 * register PDF has text endpoints only; the Bhutan Data Sharing Platform has no
 * trail or MTB dataset; park documents describe planned bike trails without
 * released geometry.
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
  "gw-biombo",
  "gw-bissau",
  "gw-quinara",
  "gw-bolama",
  "sb-rennell-and-bellona",
  "sb-makira",
  "sb-temotu",
  "sb-malaita",
  "sb-capital-territory-honiara",
  "sb-guadalcanal",
  "sb-central-solomon-islands",
  "sb-western-solomon-islands",
  "sb-isabel",
  "sb-choiseul",
  "sr-sipaliwini",
  "sr-nickerie",
  "sr-marowijne",
  "sr-coronie",
  "sr-saramacca",
  "sr-wanica",
  "sr-paramaribo",
  "sr-commewijne",
  "sr-para",
  "sr-brokopondo",
  "bt-tashi-yangtse",
];

const GW_CHECK = {
  name: "EU-funded Discovering Guinea-Bissau guide / IBAP ecotourism portal / Guinea-Bissau Country Data Hub / INEC roads via HDX / no national open data portal",
  url: "https://ecoturismo.ibapgbissau.org/",
  sourceType:
    "the EU-funded Discovering Guinea-Bissau tourist guide with the Ministry of Tourism names on-road and track cycling circuits in prose waypoints without geometry under all rights reserved; IBAP's ecotourism portal describes named discovery trails and publishes low-definition PDF guides and JPG posters without vector files or licence; the Guinea-Bissau Country Data Hub has five statistical files and global reference layers with no road, trail or cycling dataset; the INEC road shapefile hosted by HDX is an archived 2006 general road network with no licence and not named MTB routes; no national geoportal or open-data licence exists",
  reason:
    "no reusable MTB route-line feed: the EU tourism guide has prose circuits under all rights reserved, IBAP publishes PDF guides and JPG posters, the Country Data Hub has no trail dataset, the INEC roads layer is an unlicensed archived road network, and no geoportal exists",
};
const SB_CHECK = {
  name: "Tourism Solomons / Ministry of Culture and Tourism / Ministry of Lands Housing and Survey NGIC / Solomon Islands Country Data Hub / Solomon Islands Environment Data Portal / provincial governments / SolGeo-FIMS",
  url: "https://www.visitsolomons.com.sb/",
  sourceType:
    "Tourism Solomons has no mountain-biking section and its 2023-24 visitors guide mentions push bikes on Rennell and Bellona only as general transport with no named routes, under terms that prohibit copying or redistribution; the Ministry of Culture and Tourism publishes mandate and service text only; the Ministry of Lands, Housing and Survey NGIC sells maps and supplies digital GIS data only to ministries and NGOs for national projects at the Surveyor General's discretion with no public geoportal or open licence; the Solomon Islands Country Data Hub shows no trail, cycling or route layer; the SPREP-hosted environment portal offers open terms but its only transport or trail layer is an OpenStreetMap extract; provincial government pages are static profiles; the SolGeo-FIMS forestry geoportal has no identified tourism, cycling or MTB dataset",
  reason:
    "no reusable MTB route-line feed: Tourism Solomons has general prose only under restrictive terms, NGIC supplies data only on request with no open licence or trail layer, the Country Data Hub has no trail layer, the environment portal's trail layer is an OpenStreetMap extract, provincial pages are static and the forestry geoportal has no MTB dataset",
};
const SR_CHECK = {
  name: "Suriname Tourism Board / Ministry of Spatial Planning and Environment / GONINI SLMS geoportal / STINASU / ABS Cartography / SurinameOnline Open Data / Suriname Country Data Hub",
  url: "https://data-surinameonline.opendata.arcgis.com/search?collection=dataset",
  sourceType:
    "the Suriname Tourism Board cycling page is prose about the East-West link with no route, map or licence; the SurinameOnline open data portal has 3 datasets (districts, ressorts, rivers) with no trails, roads or cycling data and no open licence; the GONINI/SLMS national geoportal is a viewer of land cover, forestry and species layers with PDF export only and no licence; the ministry's Geospatial Intelligence Hub is internal with no public catalogue or terms; STINASU describes Brownsberg trail names in a research report without coordinates or published GIS data; ABS holds roads internally without download or licence; the Country Data Hub has statistics and no trail layer; MapBiomas has CC BY-SA raster land cover only",
  reason:
    "no reusable MTB route-line feed: tourism has prose only, the open data portal has 3 non-trail datasets without an open licence, GONINI is a map viewer without trail layers or licence, the intelligence hub is internal, STINASU describes trails without coordinates, ABS roads are not downloadable and MapBiomas is raster land cover",
};
const BT_CHECK = {
  name: "Bhutan NSDI (National Land Commission) / Tourism Council of Bhutan / Department of Tourism / Ministry of Infrastructure and Transport / Bhutan Data Sharing Platform / DoFPS",
  url: "https://nsdi.systems.gov.bt/data/Location",
  sourceType:
    "Bhutan NSDI publishes a Trek routes polyline dataset classed Open without a named CC licence, surveyed by handheld GPS and validated by the Department of Tourism, that says it serves hikers and mountain bikers but is a nationwide trekking inventory of 64 lines (including one Kuenselphodrang Cycling Track in Thimphu and the Trans Bhutan Trail) with no mountain-bike route named in Tashi Yangtse; the NSDI road network is roads only; Tourism Council of Bhutan and Department of Tourism adventure pages have narrative text and approved trekking route tables without GPX or geometry and no reuse licence; the 2026 Thimphu cycling trail network has no published geometry; the national road register PDF has text endpoints only; the Bhutan Data Sharing Platform has no trail or MTB dataset; park documents describe planned bike trails without released geometry",
  reason:
    "no reusable MTB route-line feed for Tashi Yangtse: NSDI's Open Trek routes dataset is a hiking and trekking inventory with one Thimphu cycling track and no named MTB route in the district, the road layer is roads only, tourism pages have prose and text tables without files, and the national data portal and parks publish no trail geometry",
};
const CHECKS = {};
for (const id of REGIONS) {
  const prefix = id.slice(0, 2);
  const base =
    prefix === "gw" ? GW_CHECK
    : prefix === "sb" ? SB_CHECK
    : prefix === "sr" ? SR_CHECK
    : BT_CHECK;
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
