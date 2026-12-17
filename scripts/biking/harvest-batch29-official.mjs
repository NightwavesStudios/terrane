#!/usr/bin/env node
/**
 * Official-first checks for the twenty-ninth queue batch: the next 25 admin-1
 * regions in queue order: the last Maldives atoll (Haa Alifu, completes
 * Maldives), all 5 Tonga divisions (completes Tonga), both Marshall Islands
 * chains (completes Marshall Islands), all 7 Equatorial Guinea provinces
 * (completes Equatorial Guinea), all 5 Djibouti regions (completes Djibouti)
 * and 5 Guinea-Bissau regions.
 *
 * Maldives: no reusable open MTB route-line feed (see batch 28 check).
 *
 * Tonga: no reusable open MTB route-line feed. Tonga Tourism Authority
 * highlights maps for Vava'u and 'Eua and its getting-around pages are
 * print-style PDFs and narrative text without vector geometry or reuse
 * licence; the Ministry of Lands and Natural Resources Land & GIS division
 * publishes no public geoportal and no cycling or trail dataset; the Tonga
 * Country Data Hub has national statistics and Living Atlas layers but no trail
 * or cycling dataset; the SPREP-hosted environment portal offers open terms but
 * its only transport or trail data are OpenStreetMap extracts; the 2026
 * Tongatapu walking and cycling plan is a proposal diagram without released
 * geometry; local guide sites are commercial and unofficial.
 *
 * Marshall Islands: no reusable open MTB route-line feed. Visit Marshall Islands
 * mentions walking and cycling around islands in general prose with no routes
 * or files under all rights reserved; the Ministry of Public Works publishes
 * projects, tenders and permits but no GIS or trail data; the Marshall Islands
 * Country Data Hub returns zero results for bike, trail and roads; the
 * SPREP-hosted environment portal has SPREP licences but its only transport
 * layer is an obsolete 1988 roads dataset to be removed and not named MTB
 * routes; RMIEPA publishes environmental regulation material only; Kwajalein
 * Atoll local government has no route or GIS downloads; no national public GIS
 * or open-data portal exists.
 *
 * Equatorial Guinea: no reusable open MTB route-line feed. the Ministry of
 * Tourism publishes prose about Pico Basilé, Monte Alén, Annobón and other
 * places without route or cycling files and with copyright reserved; the Forest
 * Atlas of Equatorial Guinea has a CC BY 4.0 licence but its dataset search has
 * zero datasets and its ArcGIS service holds only community forest and logging
 * concession polygons; INDEFOR-AP publishes cartography and protected-area
 * information without downloads under all rights reserved; no national
 * open-data portal or government geoportal exists; a 2025 tender covers
 * orthophoto imagery only.
 *
 * Djibouti: no reusable open MTB route-line feed. the Agence Nationale du
 * Tourisme describes circuits and nature sites in prose without downloads, maps
 * or licence; the Institut National de Cartographie et Topographie releases
 * data only by counter request with a no-redistribution undertaking; the Office
 * National de l'Environnement holds only forest and mangrove data not published
 * online; DECAN Djibouti manages Djalélo and Assamo trails with named hiking
 * paths published as PNG and PDF maps only without vector files or licence; the
 * Tour de Djibouti à Bicyclette event GPX is an association event itinerary
 * without licence and is not a maintained MTB network; no national geoportal or
 * open-data portal exists.
 *
 * Guinea-Bissau: no reusable open MTB route-line feed. the EU-funded Discovering
 * Guinea-Bissau tourist guide with the Ministry of Tourism names on-road and
 * track cycling circuits in prose waypoints without geometry under all rights
 * reserved; IBAP's ecotourism portal describes named discovery trails and
 * publishes low-definition PDF guides and JPG posters without vector files or
 * licence; the Guinea-Bissau Country Data Hub has five statistical files and
 * global reference layers with no road, trail or cycling dataset; the INEC road
 * shapefile hosted by HDX is an archived 2006 general road network with no
 * licence and not named MTB routes; no national geoportal or open-data licence
 * exists.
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
  "mv-haa-alifu",
  "to-vava-u",
  "to-eua",
  "to-tongatapu",
  "to-ha-apai",
  "to-niuas",
  "mh-railik-chain",
  "mh-ratak-chain",
  "gq-litoral",
  "gq-kie-ntem",
  "gq-centro-sur",
  "gq-wele-nzas",
  "gq-annobon",
  "gq-bioko-norte",
  "gq-bioko-sur",
  "dj-ali-sabieh",
  "dj-arta",
  "dj-dikhil",
  "dj-tadjourah",
  "dj-obock",
  "gw-gabu",
  "gw-tombali",
  "gw-bafata",
  "gw-oio",
  "gw-cacheu",
];

const MV_CHECK = {
  name: "OneMap Geomatics Department / HDC GIS Portal / Visit Maldives / Addu City Council / EPA protected areas / national open data portal / Malé City",
  url: "https://readme.onemap.mv/",
  sourceType:
    "OneMap publishes island, reef, lagoon, control point and protected-area layers under its Data Usage License but no road, trail, cycleway or route layer; the HDC GIS portal's Hulhumalé Road Centerline is a plain urban road layer with no cycle attribute and no licence, and marked bicycle lanes on Malé and Hulhumalé roads are not published as a named network layer; Visit Maldives and atoll sites describe scenic cycling in prose without maps or geometry under all rights reserved; Addu City Council's land-use plan shows a proposed bicycle route as a map-only PDF without digital geometry or licence; the EPA protected-areas portal uses JPG maps only; data.gov.mv is statistical with no transport-line data; Malé City's ESCAP guidelines propose cycling infrastructure as text only",
  reason:
    "no reusable MTB route-line feed: OneMap has an open licence but no road or trail layers, HDC's Road Centerline is unlicensed plain urban roads, official tourism and councils describe cycling in prose or map-only planning PDFs, and the national open-data portal is statistical only",
};
const TO_CHECK = {
  name: "Tonga Tourism Authority / Ministry of Lands and Natural Resources Land & GIS / Tonga Country Data Hub / Tonga Environment Data Portal",
  url: "https://www.tongatourism.travel/plan/getting-around",
  sourceType:
    "Tonga Tourism Authority highlights maps for Vava'u and 'Eua and its getting-around pages are print-style PDFs and narrative text without vector geometry or reuse licence; the Ministry of Lands and Natural Resources Land & GIS division publishes no public geoportal and no cycling or trail dataset; the Tonga Country Data Hub has national statistics and Living Atlas layers but no trail or cycling dataset; the SPREP-hosted environment portal offers open terms but its only transport or trail data are OpenStreetMap extracts; the 2026 Tongatapu walking and cycling plan is a proposal diagram without released geometry; local guide sites are commercial and unofficial",
  reason:
    "no reusable MTB route-line feed: Tonga Tourism has highlight PDFs and prose only, MLNR has no public dataset, the Country Data Hub has no trail data, the environment portal's trail layers are OpenStreetMap extracts, and the walking and cycling plan is a proposal without geometry",
};
const MH_CHECK = {
  name: "Visit Marshall Islands / Ministry of Public Works / Marshall Islands Country Data Hub / RMI Environment Data Portal / RMIEPA / Kwajalein Atoll local government",
  url: "https://www.visitmarshallislands.mh/things-to-do",
  sourceType:
    "Visit Marshall Islands mentions walking and cycling around islands in general prose with no routes or files under all rights reserved; the Ministry of Public Works publishes projects, tenders and permits but no GIS or trail data; the Marshall Islands Country Data Hub returns zero results for bike, trail and roads; the SPREP-hosted environment portal has SPREP licences but its only transport layer is an obsolete 1988 roads dataset to be removed and not named MTB routes; RMIEPA publishes environmental regulation material only; Kwajalein Atoll local government has no route or GIS downloads; no national public GIS or open-data portal exists",
  reason:
    "no reusable MTB route-line feed: tourism has general prose only, Public Works publishes no GIS data, Country Data Hub has zero trail or road results, the environment portal has only an obsolete 1988 roads layer, RMIEPA and the atoll council publish no routes, and no public GIS portal exists",
};
const GQ_CHECK = {
  name: "Ministerio de Turismo e Infraestructuras Turísticas / Forest Atlas of Equatorial Guinea / INDEFOR-AP / no national open data portal",
  url: "https://gnq.forest-atlas.org/",
  sourceType:
    "the Ministry of Tourism publishes prose about Pico Basilé, Monte Alén, Annobón and other places without route or cycling files and with copyright reserved; the Forest Atlas of Equatorial Guinea has a CC BY 4.0 licence but its dataset search has zero datasets and its ArcGIS service holds only community forest and logging concession polygons; INDEFOR-AP publishes cartography and protected-area information without downloads under all rights reserved; no national open-data portal or government geoportal exists; a 2025 tender covers orthophoto imagery only",
  reason:
    "no reusable MTB route-line feed: the tourism ministry has prose only under copyright, the CC BY Forest Atlas holds only forest and concession polygons, INDEFOR-AP has no downloads, and no national open-data portal or geoportal exists",
};
const DJ_CHECK = {
  name: "Agence Nationale du Tourisme de Djibouti / Institut National de Cartographie et Topographie / Office National de l'Environnement / DECAN Djibouti / no national open data portal",
  url: "http://www.ant.dj/",
  sourceType:
    "the Agence Nationale du Tourisme describes circuits and nature sites in prose without downloads, maps or licence; the Institut National de Cartographie et Topographie releases data only by counter request with a no-redistribution undertaking; the Office National de l'Environnement holds only forest and mangrove data not published online; DECAN Djibouti manages Djalélo and Assamo trails with named hiking paths published as PNG and PDF maps only without vector files or licence; the Tour de Djibouti à Bicyclette event GPX is an association event itinerary without licence and is not a maintained MTB network; no national geoportal or open-data portal exists",
  reason:
    "no reusable MTB route-line feed: ANT has prose only, INCT releases data only by counter request with no-redistribution terms, environment data are unpublished, DECAN trails are hiking maps in PNG and PDF, the event GPX has no licence, and no geoportal or open-data portal exists",
};
const GW_CHECK = {
  name: "EU-funded Discovering Guinea-Bissau guide / IBAP ecotourism portal / Guinea-Bissau Country Data Hub / INEC roads via HDX / no national open data portal",
  url: "https://ecoturismo.ibapgbissau.org/",
  sourceType:
    "the EU-funded Discovering Guinea-Bissau tourist guide with the Ministry of Tourism names on-road and track cycling circuits in prose waypoints without geometry under all rights reserved; IBAP's ecotourism portal describes named discovery trails and publishes low-definition PDF guides and JPG posters without vector files or licence; the Guinea-Bissau Country Data Hub has five statistical files and global reference layers with no road, trail or cycling dataset; the INEC road shapefile hosted by HDX is an archived 2006 general road network with no licence and not named MTB routes; no national geoportal or open-data licence exists",
  reason:
    "no reusable MTB route-line feed: the EU tourism guide has prose circuits under all rights reserved, IBAP publishes PDF guides and JPG posters, the Country Data Hub has no trail dataset, the INEC roads layer is an unlicensed archived road network, and no geoportal exists",
};
const CHECKS = {};
for (const id of REGIONS) {
  const prefix = id.slice(0, 2);
  const base =
    prefix === "mv" ? MV_CHECK
    : prefix === "to" ? TO_CHECK
    : prefix === "mh" ? MH_CHECK
    : prefix === "gq" ? GQ_CHECK
    : prefix === "dj" ? DJ_CHECK
    : GW_CHECK;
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
