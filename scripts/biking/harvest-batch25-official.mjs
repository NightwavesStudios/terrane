#!/usr/bin/env node
/**
 * Official-first checks for the twenty-fifth queue batch: the next 25 admin-1
 * regions in queue order: the last 2 French Polynesia divisions (completes
 * French Polynesia), all 14 Jamaica parishes, all 7 Costa Rica provinces and
 * both São Tomé and Príncipe provinces.
 *
 * French Polynesia: no reusable open MTB route-line feed. Tefenua's default
 * Licence Ouverte Etalab 2.0 covers a road network with unnamed sentier and
 * pedestrian-way segments but no named MTB itineraries and no VTT/cycling
 * dataset; BD TOPO's sentier class is explicitly pedestrian; data.gouv.fr's
 * BD CARTO PF under CC-BY is road/voirie axes; Tahiti Tourisme's hiking pages
 * have no geometry or open licence and its cycling maps are JPG images;
 * fm27's hiking programme publishes PDFs only; DTT publishes cycle-lane JPG
 * maps; the VTT federation publishes no GPX or licence.
 *
 * Jamaica: no reusable open MTB route-line feed. Jamaica Tourist Board cycling
 * pages describe operator rides without route geometry and its terms prohibit
 * reproduction without permission; JCDT's Blue Mountain pages list hiking
 * trails only with guide PDFs and no open licence; Forestry Department's
 * recreational trails are available only by calling its PR team and public
 * data are forest reserves/LULC; NEPA publishes protected-area polygons only;
 * NSPIT metadata shows no trail layer and restricts reuse; NLA maps are paid
 * or on request; the Jamaica Open Data Portal's 59 datasets contain no cycling
 * or trail dataset; parish pages publish no route files.
 *
 * Costa Rica: no reusable open MTB route-line feed. ICT publishes regional
 * maps and brochures as PDFs and brochure text, with reuse restricted to
 * certified tourism businesses; SNIT's IGN and MOPT nodes publish geodesy,
 * cadastral and road layers with no tourism, trail or cycling layer; MOPT's
 * road network bars redistribution; datos.go.cr returns zero datasets for
 * ciclismo, turismo and rutas; SINAC publishes park trail lists and JPG maps
 * without line geometry; the Isla del Coco geoportal's trail lines are
 * hiking-only on an uninhabited island and use a restrictive licence;
 * municipal cycle-lane PDFs and tourism maps show no downloadable MTB geometry.
 *
 * São Tomé and Príncipe: no reusable open MTB route-line feed. The national
 * tourism board and visitsaotomeprincipe.st list hiking and trekking routes as
 * text only with no cycling section or licence; the parks agency catalogs
 * named hiking trails with duration and distance, an interactive map and
 * ticketed guide-mandatory access but no GPX/KML/GeoJSON or reuse terms;
 * Príncipe regional tourism lists attractions without routes or files; STP
 * Dados is a statistics warehouse with no geospatial trail layer; the ArcGIS
 * Country Data Hub returns zero trail results; DGRNE's MapStore viewer has no
 * route download; the only MTB mention is the private Roças de São Tomé
 * Marathon Bike event without published geometry or licence.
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
  "pf-austral-islands",
  "pf-marquesas-islands",
  "jm-saint-ann",
  "jm-trelawny",
  "jm-saint-james",
  "jm-hanover",
  "jm-westmoreland",
  "jm-saint-elizabeth",
  "jm-manchester",
  "jm-clarendon",
  "jm-saint-catherine",
  "jm-saint-andrew",
  "jm-kingston",
  "jm-saint-thomas",
  "jm-portland",
  "jm-saint-mary",
  "cr-alajuela",
  "cr-guanacaste",
  "cr-limon",
  "cr-puntarenas",
  "cr-heredia",
  "cr-san-jose",
  "cr-cartago",
  "st-sao-tome",
  "st-principe",
];

const PF_CHECK = {
  name: "Tefenua open data portal / BD TOPO PF / data.gouv.fr BD CARTO PF / Tahiti Tourisme / fm27 / DTT / Tahiti cycling federation",
  url: "https://www.tefenua.data.gov.pf/pages/opendata",
  sourceType:
    "Tefenua's default Licence Ouverte Etalab 2.0 covers a road network with unnamed sentier and pedestrian-way segments but no named MTB itineraries and no VTT/cycling dataset; BD TOPO's sentier class is explicitly pedestrian; data.gouv.fr's BD CARTO PF under CC-BY is road/voirie axes; Tahiti Tourisme's hiking pages have no geometry or open licence and its cycling maps are JPG images; fm27's hiking programme publishes PDFs only; DTT publishes cycle-lane JPG maps; the VTT federation publishes no GPX or licence; environment and agriculture themes have no trails",
  reason:
    "no reusable MTB route-line feed: Tefenua has open road data with unnamed path segments but no named MTB routes, BD TOPO paths are pedestrian, BD CARTO is road axes, tourism pages and maps have no geometry or open licence, and the VTT federation publishes no files",
};
const JM_CHECK = {
  name: "Jamaica Tourist Board / Blue and John Crow Mountains National Park (JCDT) / Forestry Department / NEPA / NSPIT-NSDMB / National Land Agency / Jamaica Open Data Portal / parish councils",
  url: "https://www.visitjamaica.com/cycling-in-jamaica",
  sourceType:
    "Jamaica Tourist Board cycling pages describe operator rides without route geometry and its terms prohibit reproduction without permission; JCDT's Blue Mountain pages list hiking trails only with guide PDFs and no open licence; Forestry Department's recreational trails are available only by calling its PR team and public data are forest reserves/LULC; NEPA publishes protected-area polygons only; NSPIT metadata shows no trail layer and restricts reuse; NLA maps are paid or on request; the Jamaica Open Data Portal's 59 datasets contain no cycling or trail dataset; parish pages publish no route files",
  reason:
    "no reusable MTB route-line feed: JTB has descriptions only and restricted terms, JCDT lists hiking trails with PDF guides, Forestry trails are request-only, NEPA has polygons only, NSPIT restricts reuse and has no trail layer, the open data portal has no trail dataset, and NLA maps are paid or on request",
};
const CR_CHECK = {
  name: "Costa Rica Tourism Board (ICT) / SNIT-IGN geoportal / MOPT / datos.go.cr / SINAC / Isla del Coco geoportal / municipalities",
  url: "https://www.snitcr.go.cr/",
  sourceType:
    "ICT publishes regional maps and brochures as PDFs and brochure text, with reuse restricted to certified tourism businesses; SNIT's IGN and MOPT nodes publish geodesy, cadastral and road layers with no tourism, trail or cycling layer; MOPT's road network bars redistribution; datos.go.cr returns zero datasets for ciclismo, turismo and rutas; SINAC publishes park trail lists and JPG maps without line geometry; the Isla del Coco geoportal's trail lines are hiking-only on an uninhabited island and use a restrictive licence; Cartago's cycle-lane PDF, Heredia's route magazine and San Ramón's Google My Maps show no downloadable MTB geometry",
  reason:
    "no reusable MTB route-line feed: ICT has PDF maps and brochure text under restrictive terms, SNIT has no trail layer, MOPT roads cannot be redistributed, datos.go.cr has no route datasets, SINAC has no line geometry, and Isla del Coco trails are non-MTB under a restrictive licence",
};
const ST_CHECK = {
  name: "Turismo de São Tomé e Príncipe / visitsaotomeprincipe.st / Parque Natural Obô / Príncipe regional tourism / STP Dados / Country Data Hub / DGRNE",
  url: "https://turismo.gov.st/pt/atividades-de-natureza-e-aventura",
  sourceType:
    "the national tourism board and visitsaotomeprincipe.st list hiking and trekking routes as text only with no cycling section or licence; the parks agency catalogs named hiking trails with duration and distance, an interactive map and ticketed guide-mandatory access but no GPX/KML/GeoJSON or reuse terms; Príncipe regional tourism lists attractions without routes or files; STP Dados is a statistics warehouse with no geospatial trail layer; the ArcGIS Country Data Hub returns zero trail results; DGRNE's MapStore viewer has no route download; the only MTB mention is the private Roças de São Tomé Marathon Bike event without published geometry or licence",
  reason:
    "no reusable MTB route-line feed: the tourism boards and parks agency publish hiking text with no geometry or licence, Príncipe lists attractions only, STP Dados and the Country Data Hub have no trail dataset, DGRNE is a map viewer, and the only MTB event is private with no geometry",
};
const CHECKS = {};
for (const id of REGIONS) {
  const prefix = id.slice(0, 2);
  const base = prefix === "pf" ? PF_CHECK : prefix === "jm" ? JM_CHECK : prefix === "cr" ? CR_CHECK : ST_CHECK;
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
