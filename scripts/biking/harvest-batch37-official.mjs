#!/usr/bin/env node
/**
 * Official-first checks for the thirty-seventh queue batch: the remaining 18
 * Cambodia provinces and 7 Yemen governorates.
 *
 * Cambodia: no reusable MTB route-line feed. The Ministry of Tourism tourism
 * map is an interactive viewer with no route export or reuse licence and
 * provincial destination pages list points only; the DataEF open-data portal
 * (data.mef.gov.kh) publishes administrative boundaries and tourism statistics
 * without cycling or trail layers and does not state an express open licence;
 * Open Development Cambodia road lines are an OpenStreetMap-derived general
 * road extract and its protected-area and tourism layers are polygons or
 * points; no public Ministry of Environment route layer; the Mekong Discovery
 * Trail is a defunct UNWTO/Ministry project with PDF/JPG sheets only;
 * provincial spatial plans mention planned mountain-bike circuits without
 * geometry.
 *
 * Yemen: no reusable MTB route-line feed. The Yemen Remote Sensing and GIS
 * Centre (YRSGISC) and the General Authority for Lands, Survey and Urban
 * Planning (GASUP) publish no geodata download area, web service or trail layer
 * and reserve all rights; the Central Statistical Organization GIS Center's
 * interactive maps are coming soon and its OCHA-released COD-AB geometry is
 * administrative boundaries only under CC BY 3.0 IGO; the Ministry of Water
 * and Environment / CBD Clearing-House and the Socotra World Heritage
 * nomination publish protected-area polygons and PDF maps without routes or an
 * open licence; the Yemen Tourism Promotion Board adventure pages and National
 * Information Centre maps are prose or raster images without GPS lines or MTB
 * products; no national open-data portal or official geoportal exists.
 *
 * Each region records its check and keeps OpenStreetMap map-only fill where
 * present; the overlap filter keeps existing country and admin-1 records
 * unchanged.
 */
import { readFileSync, readdirSync, writeFileSync, existsSync } from "node:fs";
import path from "node:path";

const DATE = "2026-12-18";
const queue = JSON.parse(readFileSync("data/biking/crawl/queue.json", "utf8"));
const sources = JSON.parse(readFileSync("data/biking/sources.json", "utf8"));
const access = JSON.parse(readFileSync("data/biking/crawl/access.json", "utf8"));
const ledger = JSON.parse(readFileSync("data/biking/crawl/ledger.json", "utf8"));
const regionMeta = new Map(queue.regions.map((r) => [r.id, r]));

const REGIONS = [
  "kh-kandal",
  "kh-takev",
  "kh-kampot",
  "kh-otdar-mean-chey",
  "kh-preah-vihear",
  "kh-siemreab",
  "kh-banteay-meanchey",
  "kh-kaoh-kong",
  "kh-pouthisat",
  "kh-batdambang",
  "kh-krong-pailin",
  "kh-st-ng-treng",
  "kh-krong-preah-sihanouk",
  "kh-kep",
  "kh-kampong-chhnang",
  "kh-kampong-thum",
  "kh-kampong-sp",
  "kh-phnom-penh",
  "ye-hadramawt",
  "ye-al-mahrah",
  "ye-sa-dah",
  "ye-hajjah",
  "ye-al-jawf",
  "ye-al-hudaydah",
  "ye-ta-izz",
];

const KH_CHECK = {
  name: "Ministry of Tourism Cambodia / DataEF (data.mef.gov.kh) / Open Development Cambodia / Ministry of Environment",
  url: "https://tourism.gov.kh/tourism-map",
  sourceType:
    "the Ministry of Tourism tourism map is an interactive viewer with no route export or reuse licence and provincial destination pages list points only; the DataEF open-data portal (data.mef.gov.kh) publishes administrative boundaries and tourism statistics without cycling or trail layers and does not state an express open licence; Open Development Cambodia road lines are an OpenStreetMap-derived general road extract and its protected-area and tourism layers are polygons or points; no public Ministry of Environment route layer; the Mekong Discovery Trail is a defunct UNWTO/Ministry project with PDF/JPG sheets only; provincial spatial plans mention planned mountain-bike circuits without geometry",
  reason:
    "no reusable MTB route-line feed: tourism pages are point listings or viewers without exports, DataEF has boundaries and statistics only, Open Development Cambodia roads are OSM-derived and other layers are polygons or points, the Mekong Discovery Trail is defunct with PDF/JPG sheets, and provincial plans have no route geometry",
};
const YE_CHECK = {
  name: "Yemen Remote Sensing and GIS Centre / GASUP / CSO GIS Center / Ministry of Water and Environment / Yemen Tourism Promotion Board / National Information Centre",
  url: "https://yrsgisc.gov.ye/",
  sourceType:
    "the Yemen Remote Sensing and GIS Centre (YRSGISC) and the General Authority for Lands, Survey and Urban Planning (GASUP) publish no geodata download area, web service or trail layer and reserve all rights; the Central Statistical Organization GIS Center interactive maps are coming soon and its OCHA-released COD-AB geometry is administrative boundaries only under CC BY 3.0 IGO; the Ministry of Water and Environment / CBD Clearing-House and the Socotra World Heritage nomination publish protected-area polygons and PDF maps without routes or an open licence; the Yemen Tourism Promotion Board adventure pages and National Information Centre maps are prose or raster images without GPS lines or MTB products; no national open-data portal or official geoportal exists",
  reason:
    "no reusable MTB route-line feed: YRSGISC and GASUP publish no geodata downloads and reserve all rights, CSO/OCHA layers are administrative polygons only, environment and Socotra sources publish protected-area polygons and PDF maps without routes, tourism pages are prose or raster maps without MTB products, and no national open-data portal or geoportal exists",
};
const CHECKS = {};
for (const id of REGIONS) {
  const base = id.startsWith("kh-") ? KH_CHECK : YE_CHECK;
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
