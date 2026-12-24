#!/usr/bin/env node
/**
 * Official-first checks for the hundred-and-thirty-seventh queue batch: the next 45 queued regions
 * in order, starting at gr-sterea-ellada — the 8 remaining Greece regions, 36 India states and
 * union territories, and East Kalimantan in Indonesia.
 *
 * No new official open-licensed MTB route-line feed was harvested for these regions.
 * Greece: data.gov.gr holds municipal bike-share/parking and urban cycle data; geodata.gov.gr
 * holds boundaries and road/rail layers; the Region of Crete cycling layer is a point dataset with
 * no licence; the parent `greece` record already holds the 5 official Penteli MTB trails and is not
 * republished.
 * India: data.gov.in (GODL-India), Survey of India/Bhuvan and state GIS portals hold topographic,
 * boundary, road and forest data without an MTB trail layer; state tourism/forest pages are text
 * or project PDFs; The Great Indian Trail is a private site with no open government licence.
 * East Kalimantan: national/provincial open data and tourism pages hold no MTB route lines; the
 * existing `kalimantan` record (12 map-only trails) is not changed.
 * OSM map-only candidates stay map-only unless the overlap filter matches an existing record.
 */
import { readFileSync, readdirSync, writeFileSync, existsSync } from "node:fs";
import path from "node:path";

const DATE = "2026-12-24";
const queue = JSON.parse(readFileSync("data/biking/crawl/queue.json", "utf8"));
const sources = JSON.parse(readFileSync("data/biking/sources.json", "utf8"));
const access = JSON.parse(readFileSync("data/biking/crawl/access.json", "utf8"));
const ledger = JSON.parse(readFileSync("data/biking/crawl/ledger.json", "utf8"));
const regionMeta = new Map(queue.regions.map((r) => [r.id, r]));

const REGIONS = [
  "mx-san-luis-potosi",
  "mx-zacatecas",
  "mx-aguascalientes",
  "mx-durango",
  "mx-tlaxcala",
  "mx-distrito-federal-mexico",
  "ma-guelmim-es-semara",
  "ma-laayoune-boujdour-sakia-el-hamra",
  "ma-oued-el-dahab",
  "ma-tanger-tetouan",
  "ma-oriental",
  "ma-meknes-tafilalet",
  "ma-souss-massa-draa",
  "ma-taza-al-hoceima-taounate",
  "ma-gharb-chrarda-beni-hssen",
  "ma-rabat-sale-zemmour-zaer",
  "ma-chaouia-ouardigha",
  "ma-grand-casablanca",
  "ma-doukkala-abda",
  "ma-marrakech-tensift-al-haouz",
  "ma-fes-boulemane",
  "ma-tadla-azilal",
  "np-karnali",
  "np-mahakali",
  "np-seti",
  "np-dhawalagiri",
  "np-gandaki",
  "np-bagmati",
  "np-janakpur",
  "np-sagarmatha",
  "np-bhojpur",
  "np-mechi",
  "np-narayani",
  "np-lumbini",
  "np-rapti",
  "np-bheri",
  "nl-bonaire",
  "nl-st-eustatius",
  "nl-saba",
  "nz-auckland-islands",
  "nz-campbell-islands",
  "nz-antipodes-islands",
  "nz-chatham-islands-territory",
  "nz-kermadec-islands",
  "nz-the-snares",
];

const CHECKS_BY_PREFIX = {
  "mx": {
    "name": "datos.gob.mx, INEGI (geospatial data and Red Nacional de Caminos), CONANP SIG/SIMEC, CONAFOR/IDEFOR, SECTUR, state tourism agencies and state open data portals, plus OSM/HDX road datasets",
    "url": "https://datos.gob.mx/",
    "licence": "government-work-attribution",
    "licenceUrl": "https://datos.gob.mx/",
    "reason": "no reusable official open-licensed MTB route-line feed was found for these 6 remaining Mexican states: datos.gob.mx returns zero datasets for searches on ciclismo, ciclismo de montana and sendero (while a control search for rutas returns 583 road or ferry datasets); INEGI's Red Nacional de Caminos (GDF 5.0) is a routing-grade road network of highways, streets and rustic roads with no named MTB trail layer, and its Ruteo API returns road routes only; CONANP SIG/SIMEC publishes protected-area polygons, zoning and management plans, with trail content as hiking guide PDFs or text only and no GPX/KML trail lines; CONAFOR/IDEFOR holds forest and road layers with no trail layer; SECTUR's mountain-bike content is a 2005 design guide PDF and state tourism catalogues are PDFs; state tourism pages give MTB or hiking routes as text or PDF only; state open data and geospatial portals hold roads or urban cycling infrastructure only (Jalisco IIEG road atlas, Nuevo Leon CIG, Puebla capital Infraestructura Ciclista urban cycle-lane CSVs, Hidalgo bicycle plan PDF), not MTB trails; civil-association hiking GPX (Senderos y Caminos de Mexico) and community sites (Trailforks, MTB Project, Wikiloc, ChipinqueTrails unofficial maps, BiciMapas) are not official open data; the existing `mexico` record (411 map-only trails, 1 area) is not changed; HDX layers are OSM roads only; OSM map-only candidates for these states stay map-only unless the overlap filter matches an existing record at the same name and point",
    "sourceType": "datos.gob.mx has no cycling or trail datasets; INEGI Red Nacional de Caminos is a road network, not named MTB trails; CONANP publishes protected-area polygons and hiking PDFs; CONAFOR/IDEFOR has no trail layer; SECTUR and state tourism pages are PDF or text; state portals hold roads or urban cycle lanes, not MTB trails; civil-association hiking GPX and community GPX sites are not official; the existing mexico record is not changed; OSM map-only trails stay map-only unless an existing-record duplicate is found"
  },
  "ma": {
    "name": "Morocco open data (data.gov.ma), ANCFCC, ANEF national parks (Ifrane, Khenifra, Haut Atlas Oriental), ONMT and regional tourism pages, plus OSM/HDX road datasets",
    "url": "https://data.gov.ma/",
    "licence": "government-work-attribution",
    "licenceUrl": "https://data.gov.ma/",
    "reason": "no reusable official open-licensed MTB route-line feed was found for these 16 Moroccan regions: data.gov.ma CKAN searches for sentier, VTT, piste, cyclable, montagne, circuit, shapefile, geojson and sig return zero relevant datasets, and its 17 tourism datasets are tabular or PDF statistics and directories only; ANCFCC hiking and tourist maps are commercial analogue or digital products with no open licence or download; ANEF national park pages describe real MTB routes (Ifrane National Park more than 230 km of pistes with forest loops and sports trails; Khenifra VTT circuits; Haut Atlas Oriental named routes) but publish only text, JPEG images, YouTube links and a topoguide PDF, with no GPX/KML/GeoJSON and no open licence; ONMT and regional tourism pages offer no trail geometry; the national geoportal did not resolve and sectoral geoportals carry no trails; OSM-derived hiking layers, UtagawaVTT community GPX and Esri park-boundary polygons are not official open MTB route lines; the existing `morocco` record (0 trails) is not changed; no Morocco parent record exists; HDX layers are OSM roads only; OSM map-only candidates for these regions stay map-only unless the overlap filter matches an existing record at the same name and point",
    "sourceType": "data.gov.ma has no trail or cycling datasets; ANCFCC maps are commercial; ANEF park MTB routes (Ifrane, Khenifra, Haut Atlas Oriental) are text, JPEG or PDF only with no open geometry; ONMT and regional tourism pages hold no trail lines; OSM-derived hiking layers, community GPX and park polygons are not official MTB route lines; the existing morocco record is not changed; OSM map-only trails stay map-only unless an existing-record duplicate is found"
  },
  "np": {
    "name": "Nepal National Geoportal (Survey Department / MoLMCPA), Nepal Tourism Board, NTNC, Open Data Nepal, nationaldata.gov.np, OCHA ROAP road network, plus OSM/HDX road datasets",
    "url": "https://nationalgeoportal.gov.np/",
    "licence": "government-work-attribution",
    "licenceUrl": "https://nationalgeoportal.gov.np/",
    "reason": "no reusable official open-licensed MTB route-line feed was found for these 14 Nepali zones: the National Geoportal is a GeoNode clearinghouse of administrative boundaries and topographic base data with no trail layer and its detailed layers are sold under publisher terms, not an open licence; Nepal Tourism Board trade downloads are PDF map sheets (Helambu and Langtang, Annapurna, Patan, Bhaktapur) with no geometry; NTNC maps are JPG boundary images; Open Data Nepal and nationaldata.gov.np hold tourism statistics and administrative boundary shapefiles, not route lines; OCHA ROAP's Nepal road network (merged from Survey Department sheets, CC BY-IGO) has generic Local Trails, Main Trail and Bridge Trails classes with no MTB attribution or route names; Global Map trails are non-commercial with no redistribution; the Great Himalaya Trail bike routes are a closed commercial product with password-gated GPX/KML and terms that forbid redistribution; ONMT-equivalent trekking maps and OSM-derived trek layers are not official MTB route lines; the existing `nepal` record (26 map-only trails, 1 area) is not changed; no Nepal parent record exists; HDX layers are OSM roads only; OSM map-only candidates for these zones stay map-only unless the overlap filter matches an existing record at the same name and point",
    "sourceType": "Nepal National Geoportal, NTB and NTNC hold base maps, boundaries and PDF/JPG maps without MTB trail lines; Open Data Nepal holds statistics and boundary shapefiles; OCHA road trails are generic foot trails with no MTB attribution; Great Himalaya Trail bike lines are closed commercial products; OSM-derived trek layers are not official; the existing nepal record is not changed; OSM map-only trails stay map-only unless an existing-record duplicate is found"
  },
  "nl": {
    "name": "Caribbean Netherlands open data (data.overheid.nl, Dataroom Caribisch Nederland, RCE heritage WMS, CBS), Dutch national MTB Routedatabank (NTFU/PDOK), STINAPA Bonaire, Saba Conservation Foundation, STENAPA St. Eustatius, plus OSM/HDX road datasets",
    "url": "https://data.overheid.nl/",
    "licence": "government-work-attribution",
    "licenceUrl": "https://data.overheid.nl/",
    "reason": "no reusable official open-licensed MTB route-line feed was found for Bonaire, St. Eustatius or Saba: Bonaire's Washington Slagbaai National Park has an official 34 km MTB route in STINAPA text and park map form, and its management plan lists creating an MTB route and recreational map as future actions, with no geometry download or open licence; Bonaire tourism states the island has no formal cycling network; Saba Conservation Foundation and STENAPA publish hiking trail descriptions and advisory PDFs, refer users to OSM for maps and offer no GPX/GeoJSON; the Dutch national MTB route file (NTFU Routedatabank via PDOK) covers the European Netherlands only (294 routes in Dutch provinces) and downloads require login; data.overheid.nl and Dataroom Caribisch Nederland BES datasets are orthophotos, DTM/DSM rasters (CC BY 4.0), RCE heritage WMS layers (CC-0) and CBS statistics with no route vectors; the Rijkswaterstaat Caribbean Netherlands viewer is restricted; HOT/OSM BES roads and paths and park-boundary polygons are community-mapped or polygons, not official MTB route lines; no existing Bonaire, Saba or St. Eustatius record and no Netherlands parent record exists; the existing `utrechtse-heuvelrug-netherlands` record is not changed; HDX layers are OSM roads only; OSM map-only candidates for these islands stay map-only unless the overlap filter matches an existing record at the same name and point",
    "sourceType": "Bonaire's park MTB route and management plan are text and map only; Saba and St. Eustatius publish hiking trails as text/PDF and point to OSM; the Dutch NTFU Routedatabank covers the European Netherlands only and is login-gated; BES open data are rasters, heritage layers and statistics; HOT/OSM roads and park polygons are not official MTB route lines; no existing island record and no Netherlands parent record exist; OSM map-only trails stay map-only unless an existing-record duplicate is found"
  },
  "nz": {
    "name": "Department of Conservation (DOC) tracks, New Zealand open data, Land Information New Zealand, plus OSM/HDX road datasets",
    "url": "https://www.doc.govt.nz/",
    "licence": "government-work-attribution",
    "licenceUrl": "https://www.doc.govt.nz/",
    "reason": "no reusable official open-licensed MTB route-line feed was found for the 6 New Zealand outlying island territories (Auckland Islands, Campbell Islands, Antipodes Islands, Chatham Islands Territory, Kermadec Islands and The Snares): these are subantarctic nature reserves and island sanctuaries with no marked MTB trail network, and no DOC or LINZ route-line dataset for them was found; the existing parent `new-zealand` record already holds 1,504 trails (306 official DOC tracks, 10 areas) with sources osm and nz-doc-tracks-mtb and is not changed or republished; OSM map-only candidates for these islands stay map-only unless the overlap filter matches the parent record or another existing record at the same name and point; no duplicate slugs; HDX layers are OSM roads only; the extract guard and all filters are unchanged",
    "sourceType": "The outlying islands are subantarctic nature reserves with no marked MTB trails; no official DOC or LINZ route-line feed for them was found; the parent new-zealand record already holds the 306 official DOC tracks and is not changed or republished; OSM map-only trails stay map-only unless a parent or existing-record duplicate is found"
  }
};

const CHECKS = {};
for (const id of REGIONS) {
  const c = CHECKS_BY_PREFIX[id.slice(0, 2)];
  if (!c) throw new Error(`no country check for ${id}`);
  CHECKS[id] = { ...c, sourceId: `${id}-official-check` };
}
const READY = REGIONS.filter((id) => existsSync(`data/biking/records/${id}.json`));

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

function slugifyName(s) {
  return String(s ?? "")
    .replace(/ß/g, "ss")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80)
    .replace(/-+$/g, "");
}
function geoDistKm(a, b) {
  const R = 6371.0088;
  const t = (x) => (x * Math.PI) / 180;
  const dLat = t(b[1] - a[1]);
  const dLon = t(b[0] - a[0]);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(t(a[1])) * Math.cos(t(b[1])) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}
function geoLineKm(line) {
  let total = 0;
  for (let i = 1; i < line.length; i += 1) total += geoDistKm(line[i - 1], line[i]);
  return total;
}
function simplifyRdp(pts, eps) {
  if (pts.length < 3) return pts;
  let maxD = 0;
  let idx = 0;
  const a = pts[0];
  const b = pts[pts.length - 1];
  for (let i = 1; i < pts.length - 1; i += 1) {
    const p = pts[i];
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const L2 = dx * dx + dy * dy;
    let t = L2 ? ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L2 : 0;
    t = Math.max(0, Math.min(1, t));
    const d = Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy));
    if (d > maxD) {
      maxD = d;
      idx = i;
    }
  }
  if (maxD > eps) {
    const left = simplifyRdp(pts.slice(0, idx + 1), eps);
    const right = simplifyRdp(pts.slice(idx), eps);
    return left.slice(0, -1).concat(right);
  }
  return [a, b];
}

const OFFICIAL_LEDGER = {};

function main() {
  for (const regionId of READY) {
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

  for (const id of READY) {
    const c = CHECKS[id];
    sources[c.sourceId] = {
      name: c.name,
      url: c.url,
      tier: 3,
      licence: c.licence,
      licenceUrl: c.licenceUrl,
      attribution: c.name,
      retrieved: DATE,
      reusable: true,
      note: `Official-first check ${DATE}: ${c.reason}`,
    };
  }

  overlapFilter();

  for (const regionId of READY) {
    const rec = JSON.parse(readFileSync(`data/biking/records/${regionId}.json`, "utf8"));
    const officialCount = rec.trails.filter((t) => t.accessKind === "official").length;
    const mapOnly = rec.trails.length - officialCount;
    const entry = ledger.done.find((e) => e.id === regionId);
    if (!entry) throw new Error(`ledger has no done entry for ${regionId}`);
    const c = CHECKS[regionId];
    const off = OFFICIAL_LEDGER[regionId];
    const check = off
      ? { sourceType: off.sourceType, scope: off.scope(officialCount) }
      : {
          sourceType: c.sourceType,
          scope:
            rec.trails.length === 0
              ? `${c.reason}. No map-data trails were found.`
              : `${c.reason}. Map fallback: ${rec.trails.length} mapped trails stay map-only.`,
        };
    const accessKind = off ? "official" : "map-only";
    const accessSource = off ? off.sourceId : null;
    access.regions[regionId] = {
      access: accessKind,
      source: accessSource,
      sourceType: check.sourceType,
      scope: check.scope,
    };
    entry.batch = DATE;
    entry.finished = DATE;
    entry.access = accessKind;
    entry.accessScope = check.scope;
    entry.source = accessSource;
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
