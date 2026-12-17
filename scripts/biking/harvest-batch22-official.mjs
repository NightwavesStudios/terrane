#!/usr/bin/env node
/**
 * Official-first checks for the twenty-second queue batch: the next 25 admin-1
 * regions in queue order: 1 Faroe Islands region, 5 Belize districts, 7 Fiji
 * divisions, 10 Guyana regions and 2 Vanuatu provinces (Tafea, Shefa).
 *
 * Faroe Islands: no reusable open MTB route-line feed. Visit Faroe Islands
 * publishes 9 named cycling-route GPX but they are road/gravel itineraries,
 * not MTB routes, and carry no reuse licence; Føroyakort has an open geodata
 * licence but its vector catalogue contains roads and topographic data, not
 * MTB or trail routes; no national open-data portal publishes recreation
 * routes; municipal tourism sites publish hiking GPX/maps or prose only;
 * Tórshavn prohibits off-road cycling without landowner permission.
 *
 * Belize: no reusable open MTB route-line feed. Belize Tourism Board pages
 * describe mountain biking without named geometry or a reuse licence; BNSDI
 * publishes only a PDF tourist-attractions map, with no exposed MTB route
 * layer; the 2016 data inventory mentions an internal "adventure trails"
 * folder without public download; the Land Information Centre licenses data
 * on request; Forest Department pages carry all rights reserved; the Country
 * Data Hub has no trail dataset; data.gov.bz does not resolve.
 *
 * Fiji: no reusable open MTB route-line feed. Tourism Fiji publishes hiking
 * and operator marketing prose without geometry or an open licence; VanuaGIS
 * is an intranet-style hub without a public open licence or trails layer;
 * FGIMC's 14 fundamental data themes have no recreation or trails theme; the
 * Fiji Environment Data Portal has no trail dataset; National Trust of Fiji's
 * trails are hiking text only; Koroyanitu Heritage Park provides a map image
 * only; Pacific GeoPortal's trail-like lines are OSM-derived; Rotuma sources
 * are non-official PDF maps.
 *
 * Guyana: no reusable open MTB route-line feed. Guyana Tourism Authority
 * publishes operator listings and a print/PDF tourist map with all rights
 * reserved, without route geometry; GLSC's free PDF maps are educational-use
 * only and vector geodata are fee-based on request, with no trails layer;
 * Guyana lacks a national geoportal and has no national open-data route
 * portal; the Country Data Hub has no trail dataset; the Forestry Commission
 * map viewer shows forest allocations only; PAC and Iwokrama publish hiking
 * descriptions without geometry or licence; National Trust booklets are
 * heritage PDFs.
 *
 * Vanuatu: no reusable open MTB route-line feed. Vanuatu Tourism Office
 * publishes static PDF/JPG maps with no licence and a narrative operator
 * listing for the Dog's Neck Cycle Trail without downloadable geometry; the
 * Ministry of Lands GeoNode is hazard-focused with no exposed trail dataset;
 * the SPREP-owned Environment Data Portal has no recreation or trail dataset;
 * the Ministry of Lands publishes no recreation routes; DEPC maps show
 * protected-area boundaries only; Port Vila City Council has one PDF map;
 * SPREP PIPAP has protected-area PDFs.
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
  "fo-eysturoyar",
  "bz-cayo",
  "bz-orange-walk",
  "bz-corozal",
  "bz-toledo",
  "bz-stann-creek",
  "fj-eastern-west",
  "fj-eastern-east",
  "fj-western",
  "fj-central",
  "fj-northern-west",
  "fj-northern-east",
  "fj-rotuma",
  "gy-mahaica-berbice",
  "gy-pomeroon-supenaam",
  "gy-potaro-siparuni",
  "gy-upper-demerara-berbice",
  "gy-barima-waini",
  "gy-demerara-mahaica",
  "gy-cuyuni-mazaruni",
  "gy-upper-takutu-upper-essequibo",
  "gy-east-berbice-corentyne",
  "gy-essequibo-islands-west-demerara",
  "vu-tafea",
  "vu-shefa",
];

const FO_CHECK = {
  name: "Visit Faroe Islands / Føroyakort (Umhvørvisstovan) / municipal tourism sites",
  url: "https://www.foroyakort.fo/tak-datur-nidur",
  sourceType:
    "Visit Faroe Islands publishes 9 named cycling-route GPX but they are road/gravel itineraries (road, gravel and e-bike), not MTB routes, and carry no reuse licence; Føroyakort has an open geodata licence but its vector catalogue contains roads and topographic data, not MTB or trail routes; no national open-data portal publishes recreation routes; municipal tourism sites publish hiking GPX/maps or prose only; Tórshavn prohibits off-road cycling without landowner permission",
  reason:
    "no reusable MTB route-line feed: Visit Faroe Islands GPX are road/gravel cycling routes with no licence, Føroyakort's open catalogue has roads but no trail or MTB layer, no open-data portal publishes routes, and municipal sites offer hiking maps/prose only",
};
const BZ_CHECK = {
  name: "Belize Tourism Board / BNSDI geoportal and Belize Land Information Centre / Forest Department / Belize Country Data Hub / no national open data portal",
  url: "https://portal.bnsdi.gov.bz/geo_portal",
  sourceType:
    "Belize Tourism Board pages describe mountain biking without named geometry or a reuse licence; BNSDI publishes only a PDF tourist-attractions map, with no exposed MTB route layer and only a disclaimer; the 2016 data inventory mentions an internal 'adventure trails' folder without public download or licence; Belize Land Information Centre licenses data on request; Forest Department pages carry all rights reserved; the Belize Country Data Hub has no trail dataset; data.gov.bz does not resolve",
  reason:
    "no reusable MTB route-line feed: BTB has descriptions only, BNSDI offers a PDF map and no route layer, LIC data are licensed on request, the Forest Department reserves all rights, the Country Data Hub has no trail dataset, and no national open-data portal is live",
};
const FJ_CHECK = {
  name: "Tourism Fiji / VanuaGIS (Ministry of Lands) / FGIMC / Fiji Environment Data Portal / National Trust of Fiji / Koroyanitu Heritage Park",
  url: "https://vanuagis.lands.gov.fj/VanuaGIS",
  sourceType:
    "Tourism Fiji publishes hiking and operator marketing prose without geometry or an open licence; VanuaGIS is an intranet-style spatial hub with no public open licence or trails layer; FGIMC's 14 fundamental data themes have no recreation or trails theme; the Fiji Environment Data Portal has no trail dataset; National Trust of Fiji's Sigatoka trails are hiking text only; Koroyanitu Heritage Park provides a map image only; Pacific GeoPortal's trail-like line data are OSM-derived; Rotuma sources are non-official PDF maps",
  reason:
    "no reusable MTB route-line feed: Tourism Fiji has prose only, VanuaGIS is gated without an open licence or trail layer, FGIMC has no recreation theme, the environment portal has no trail dataset, parks publish map images or text only, and Pacific GeoPortal trail lines are OSM-derived",
};
const GY_CHECK = {
  name: "Guyana Tourism Authority / Guyana Lands and Surveys Commission / Guyana Country Data Hub / Guyana Forestry Commission / PAC / Iwokrama",
  url: "https://guyanatourism.com/active-adventure",
  sourceType:
    "Guyana Tourism Authority publishes operator listings and a print/PDF tourist map with all rights reserved, without route geometry; GLSC's free PDF maps are educational-use only and vector geodata are fee-based on request, with no trails layer; Guyana lacks a national geoportal and has no national open-data portal for routes; the Country Data Hub has 29 non-recreation datasets; the Forestry Commission map viewer shows forest allocations only; PAC and Iwokrama publish hiking descriptions without geometry or licence; National Trust booklets are heritage PDFs",
  reason:
    "no reusable MTB route-line feed: GTA has operator listings and a PDF map with all rights reserved, GLSC offers educational-use PDFs or paid requests and no trails layer, no national geoportal or open-data route portal exists, the Country Data Hub has no trail dataset, and parks publish descriptions only",
};
const VU_CHECK = {
  name: "Vanuatu Tourism Office / Ministry of Lands GeoNode / Vanuatu Environment Data Portal (SPREP) / Ministry of Lands / DEPC / Port Vila City Council",
  url: "https://vanuatu.travel/en/plan/planning-tools/planning-downloads",
  sourceType:
    "Vanuatu Tourism Office publishes static PDF/JPG maps with no licence and a narrative operator listing for the Dog's Neck Cycle Trail without downloadable geometry; the Ministry of Lands GeoNode is hazard-focused and did not expose a trail or cycling dataset; the SPREP-owned Environment Data Portal has no recreation or trail dataset; the Ministry of Lands publishes no recreation routes; DEPC maps show protected-area boundaries only; Port Vila City Council has one PDF map; SPREP PIPAP has protected-area PDFs",
  reason:
    "no reusable MTB route-line feed: VTO has static maps and an operator listing with no geometry or licence, the lands GeoNode is hazard-focused with no trail dataset, the environment portal has no recreation dataset, DEPC and PIPAP show boundaries only, and the city council publishes a PDF map",
};
const CHECKS = {};
for (const id of REGIONS) {
  const prefix = id.slice(0, 2);
  const base =
    prefix === "fo" ? FO_CHECK : prefix === "bz" ? BZ_CHECK : prefix === "fj" ? FJ_CHECK : prefix === "gy" ? GY_CHECK : VU_CHECK;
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
