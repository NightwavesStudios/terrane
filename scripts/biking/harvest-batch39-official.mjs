#!/usr/bin/env node
/**
 * Official-first checks for the thirty-ninth queue batch: the last 6 Burundi
 * provinces, all 4 Sierra Leone regions and 15 Azerbaijan districts.
 *
 * Burundi: no reusable MTB route-line feed, unchanged from batch 38 (Ministry
 * of Tourism / ONT has no map or download, OBPE and park plans publish prose
 * and schematic maps without coordinates, IGEBU products are paid with no open
 * licence or shapefiles, BCG shares by convention only, INSBU open data are
 * statistics only, and the World Bank roads layer is a general road inventory).
 *
 * Sierra Leone: no reusable MTB route-line feed. The National Tourist Board
 * pages and E-Tourism portal describe biking and destinations in prose without
 * geometry, downloads or a reuse licence; the SLEDP tourism strategy commits to
 * mapping adventure circuits including mountain-bike trails in future but
 * publishes no dataset; NPAA's Interactive GIS Map link is dead and its pages
 * have no data files; Forestry Division's GIS Data column is blank and reserve
 * layers would be boundaries only; the DSTI iGIS portal is unreachable and
 * covers facilities and statistics; the Ministry of Lands GIS directorate
 * publishes no data portal; Statistics Sierra Leone points to IGIS and open
 * data dashboards with health and statistical tables and no geospatial route
 * layer; Gola Rainforest and Tacugama describe guided hiking trails in prose
 * without GPX or coordinates; Outamba-Kilimi has no geometry; UNESCO Tiwai
 * material publishes boundary polygons and a site KML, not trail lines; the
 * World Bank road network is CC BY road line geometry, not named MTB routes.
 *
 * Azerbaijan: no reusable MTB route-line feed. Azerbaijan Tourism Board trail
 * pages offer image/PDF maps without GPX/KML/GeoJSON and its terms prohibit
 * reuse without written consent; the tourism digital map is a Baku trip planner
 * with no route export; Ministry of Ecology and Natural Resources and national
 * park route lists describe hiking/riding routes by name and length without
 * coordinates or track files; opendata.az has CC0 statistical tourism tables
 * and CC BY park coordinate points, not trails; AYNA publishes a CC0 KMZ of
 * Baku urban bicycle lanes, not mountain-bike trails and outside these
 * districts; the national geoportal has no public download/WFS endpoint and
 * the cadastre portal is paid; Shahdag and Tufandag resort pages are commercial
 * with no open trail data.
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
  "bi-bujumbura-mairie",
  "bi-bururi",
  "bi-gitega",
  "bi-muramvya",
  "bi-mwaro",
  "bi-karuzi",
  "sl-northern",
  "sl-eastern-sierra-leone",
  "sl-southern-sierra-leone",
  "sl-western-sierra-leone",
  "az-qazax",
  "az-agstafa",
  "az-tovuz",
  "az-g-d-b-y",
  "az-dask-s-n",
  "az-k-lb-c-r",
  "az-lankaran",
  "az-qubadli",
  "az-z-ngilan",
  "az-s-rur",
  "az-s-d-r-k",
  "az-kangarli",
  "az-bab-k",
  "az-sahbuz",
  "az-culfa",
];

const BI_CHECK = {
  name: "Ministry of Tourism / ONT Burundi / OBPE / IGEBU / BCG / INSBU Open Data",
  url: "https://tourisme.gov.bi/",
  sourceType:
    "the Ministry of Tourism / ONT site has an empty documentation page, no interactive map, no VTT/MTB content and no GPX/KML/GeoJSON; OBPE publishes news and a 2016 Kibira prose guide with schematic maps and no coordinates, and Kibira and Ruvubu park plans list trail names and lengths only with a georeferenced park map still to be produced; IGEBU's price list marks every product paid, leaves the shapefile/GeoTIFF column blank and offers no free download or open licence; the Bureau de Centralisation Geomatique (BCG) shares data by signed convention only and its tourist-map viewer exposes no retrievable export or licence; INSBU Burundi Open Data has an open licence but statistics only with no geospatial or route layers; the World Bank Burundi Roads layer is a 2009 national road inventory, not named MTB routes",
  reason:
    "no reusable MTB route-line feed: Ministry of Tourism/ONT has no map or download, OBPE and park plans publish prose and schematic maps without coordinates, IGEBU products are paid with no open licence or shapefiles, BCG shares by convention only, INSBU open data is statistics only, and the World Bank roads layer is a general road inventory",
};
const SL_CHECK = {
  name: "National Tourist Board Sierra Leone / NPAA / Forestry Division / Ministry of Lands GIS Directorate / Statistics Sierra Leone / Gola Rainforest / Tacugama",
  url: "https://tourismsierraleone.com/explore/best-adventures",
  sourceType:
    "the National Tourist Board pages and E-Tourism portal describe biking and destinations in prose without geometry, downloads or a reuse licence; the SLEDP tourism strategy commits to mapping adventure circuits including mountain-bike trails in future but publishes no dataset; NPAA's Interactive GIS Map link is dead and its pages have no data files; Forestry Division's GIS Data column is blank and reserve layers would be boundaries only; the DSTI iGIS portal is unreachable and covers facilities and statistics; the Ministry of Lands GIS directorate publishes no data portal; Statistics Sierra Leone points to IGIS and open data dashboards with statistical tables only; Gola Rainforest and Tacugama describe guided hiking trails in prose without GPX or coordinates; Outamba-Kilimi has no geometry; UNESCO Tiwai material publishes boundary polygons and a site KML, not trail lines; the World Bank road network is CC BY road geometry, not named MTB routes",
  reason:
    "no reusable MTB route-line feed: National Tourist Board pages are prose without geometry or licence, the SLEDP strategy only plans future trail mapping, NPAA and Forestry have no trail data downloads, the GIS portals are unreachable or statistics only, park and sanctuary trails are guided prose, UNESCO geometry is boundary polygons, and the World Bank layer is a road network",
};
const AZ_CHECK = {
  name: "Azerbaijan Tourism Board / Ministry of Ecology and Natural Resources / State Statistics Committee / Geodesy and Cartography Agency / AYNA / National Geoportal",
  url: "https://nationalparks.az/marsrutlar",
  sourceType:
    "Azerbaijan Tourism Board trail pages offer image/PDF maps without GPX/KML/GeoJSON and its terms prohibit reuse without written consent; the tourism digital map is a Baku trip planner with no route export; Ministry of Ecology and Natural Resources and national park route lists describe hiking/riding routes by name and length without coordinates or track files; opendata.az has CC0 statistical tourism tables and CC BY park coordinate points, not trails; AYNA publishes a CC0 KMZ of Baku urban bicycle lanes, not mountain-bike trails and outside these districts; the national geoportal has no public download or WFS endpoint and the cadastre portal is paid; Shahdag and Tufandag resort pages are commercial with no open trail data",
  reason:
    "no reusable MTB route-line feed: Tourism Board pages have no line downloads and forbid reuse, park route lists are text only without coordinates, opendata.az has statistics and park points but no trails, AYNA cycle lanes are urban Baku only, the national geoportal has no public endpoint, and resort pages have no open data",
};
const CHECKS = {};
for (const id of REGIONS) {
  const base = id.startsWith("bi-") ? BI_CHECK : id.startsWith("sl-") ? SL_CHECK : AZ_CHECK;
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
