#!/usr/bin/env node
/**
 * Official-first checks for the hundred-and-thirty-fourth queue batch: the next 45 queued regions
 * in order, starting at br-santa-catarina-brazil — 20 more Brazil states, 16 Chile regions,
 * 5 China regions and 4 Colombia departments.
 *
 * No reusable official open-licensed MTB route-line feed was found for these regions.
 * Brazil: ICMBio geospatial data has no recreational trail layer; MMA RedeTrilhas/SinTrilhas
 * publishes CSV tables only; the ICMBio cicloturismo and mountain-bike signage guide is a PDF;
 * IEMA/ES GEOIEMA publishes park walking-trail KML/SHP without a stated open licence and not as
 * MTB routes; GeoSampa (CC BY-SA 4.0) and DATA.RIO hold no MTB trail layer; São Paulo's Rede
 * Estadual de Trilhas is a PDF guide only; Pedala Paraná has no stated licence and covers rural
 * road routes. Chile: Sendero de Chile is a long-distance hiking trail, SERNATUR tourist circuits
 * are road-based tourist routes, MBN Rutas Patrimoniales are heritage walking circuits, SECTRA
 * Ciclovías are urban cycleways, and CONAF park pages give text/PDF trail lists. China: no
 * national or provincial open-data portal publishes MTB trail lines; Tianditu platforms are base
 * maps, and official cycling-route pages are text or navigation-app listings. Colombia: the PNNC
 * open-data hub (CC BY-SA 4.0) has no trail layer, and datos.gov.co/ICDE hold no MTB route layer.
 * OSM map-only candidates stay map-only unless the overlap filter matches an existing record.
 */
import { readFileSync, readdirSync, writeFileSync, existsSync } from "node:fs";
import path from "node:path";

const DATE = "2026-12-23";
const queue = JSON.parse(readFileSync("data/biking/crawl/queue.json", "utf8"));
const sources = JSON.parse(readFileSync("data/biking/sources.json", "utf8"));
const access = JSON.parse(readFileSync("data/biking/crawl/access.json", "utf8"));
const ledger = JSON.parse(readFileSync("data/biking/crawl/ledger.json", "utf8"));
const regionMeta = new Map(queue.regions.map((r) => [r.id, r]));

const REGIONS = [
  "br-santa-catarina-brazil",
  "br-amazonas-brazil",
  "br-rondonia",
  "br-mato-grosso",
  "br-maranhao",
  "br-piaui",
  "br-ceara",
  "br-rio-grande-do-norte",
  "br-paraiba",
  "br-pernambuco",
  "br-alagoas",
  "br-sergipe",
  "br-bahia",
  "br-espirito-santo",
  "br-rio-de-janeiro",
  "br-sao-paulo",
  "br-goias",
  "br-distrito-federal",
  "br-minas-gerais",
  "br-tocantins",
  "cl-arica-y-parinacota",
  "cl-tarapaca",
  "cl-antofagasta",
  "cl-atacama",
  "cl-coquimbo",
  "cl-region-metropolitana-de-santiago",
  "cl-valparaiso",
  "cl-maule",
  "cl-libertador-general-bernardo-o-higgins",
  "cl-nuble",
  "cl-la-araucania",
  "cl-bio-bio",
  "cl-los-rios-chile",
  "cl-los-lagos",
  "cl-aisen-del-general-carlos-ibanez-del-campo",
  "cl-magallanes-y-antartica-chilena",
  "cn-xizang",
  "cn-inner-mongol",
  "cn-guangdong",
  "cn-hebei",
  "cn-paracel-islands",
  "co-narino",
  "co-putumayo",
  "co-choco",
  "co-guainia",
];

const CHECKS_BY_PREFIX = {
  br: {
    name: "ICMBio geospatial data (gov.br/icmbio), MMA RedeTrilhas/SinTrilhas open data (dados.mma.gov.br), Ministério do Turismo Trilhas do Brasil, IEMA Espírito Santo GEOIEMA, GeoSampa (São Paulo), DATA.RIO, SIGeo Niterói, São Paulo state Rede Estadual de Trilhas, Paraná Pedala Paraná, state open data portals and OSM/HDX road datasets",
    url: "https://www.gov.br/icmbio/pt-br/dados_geoespaciais",
    licence: "government-work-attribution",
    licenceUrl: "https://www.gov.br/",
    reason:
      "no reusable official MTB route-line feed with a stated open licence was found for these Brazil states: ICMBio geospatial data publishes conservation-unit boundaries, caves, embargoed areas and regional offices with no recreational cycling or MTB trail layer; the MMA RedeTrilhas open dataset (CC BY) and the Programa Parque + RedeTrilhas dataset are CSV tables with no geometry or route lines, and the SinTrilhas programme has no geospatial route service; the ICMBio Guia de Sinalização para rotas de cicloturismo e trilhas de ciclismo de montanha (2025) is a PDF guidance manual with no route data; the Ministério do Turismo Trilhas do Brasil programme publishes trail information sheets as PDF with no GPX, KML or GeoJSON; Espírito Santo IEMA GEOIEMA publishes KML/SHP downloads and WMS for walking trails in state parks (Parque Estadual Paulo César Vinha, Pedra Azul, Cachoeira da Fumaça, Forno Grande, Itaúnas), but GEOIEMA states no open reuse licence for them and these are walking trails (including an aquatic trail and a restinga boardwalk), not MTB routes; São Paulo GeoSampa (CC BY-SA 4.0) holds urban cycle infrastructure and park boundaries with no MTB trail layer; São Paulo's Rede Estadual de Trilhas (2025-2026) is published as a PDF guide only; DATA.RIO's Tijuca park map and Niterói SIGeo's trails layer are walking or shared-use trails, the latter with no licence; the Guia de Áreas Protegidas page 'Trilha de Mountain Bike' (Parque Estadual Cantareira) gives trail text only with no GPX or KML download; Paraná's Pedala Paraná programme publishes official GPX for rural road ciclorrotas without any stated open reuse licence, and these are road-based cycling routes, not MTB trails; Rio Grande do Sul's Rota Romântica GPX has no stated open licence and is a road route; the IEDE/RS Trilha_picada_linha layer is 1:50,000 base-mapping trails from the 1970s; open data portals for these states hold no cycling or MTB route layer found; CicloMapa is an NGO platform built on OpenStreetMap and community GPX on Wikiloc, Komoot and Trailforks is not official; HDX layers are OSM roads only; there is no parent `brazil` record, so OSM map-only candidates for these states stay map-only unless the overlap filter matches an existing region record at the same name and point",
    sourceType:
      "ICMBio geospatial data has no recreational cycling or MTB trail layer; MMA RedeTrilhas/SinTrilhas data is CSV without geometry; Ministério do Turismo and ICMBio cicloturismo/MTB guidance are PDFs without routes; IEMA/ES GEOIEMA walking-trail KML/SHP has no stated open licence and is not MTB; GeoSampa, DATA.RIO and Niterói SIGeo hold no licensed MTB trail layer; São Paulo Rede Estadual de Trilhas is a PDF guide; Pedala Paraná GPX has no stated licence and is rural road cycling; no state portal holds an MTB route layer; community GPX sites are not official; HDX layers are OSM roads; OSM map-only trails stay map-only unless an existing-record duplicate is found",
  },
  cl: {
    name: "IDE Chile / Geoportal de Chile (MMA, SERNATUR, MBN, MTT/SECTRA), CONAF, Subsecretaría de Turismo, datos.gob.cl and regional open data portals",
    url: "https://geoportal.cl/",
    licence: "government-work-attribution",
    licenceUrl: "https://www.geoportal.cl/",
    reason:
      "no reusable official MTB route-line feed with a stated open licence was found for these Chile regions: the Geoportal de Chile / IDE Chile layers were checked; Sendero de Chile (MMA, WFS layer sendero_de_chile, 2013) is a long-distance hiking trail network, not an MTB route feed; SERNATUR Circuitos Turísticos de Chile (lineasdebasepublicas.mma.gob.cl, GeoJSON CC0, 51 MultiLineString features) describes road-based tourist circuits and macro-routes (for example Ruta Carretera Austral), not mountain-bike trails; the Subsecretaría de Turismo 'Rutas de Chile' shapefiles are scenic road tourist routes; the Ministerio de Bienes Nacionales Rutas Patrimoniales circuitos shapefile covers heritage walking circuits; SECTRA / MTT Ciclovías (Geoportal 36392) shows urban cycleways and planned cycle infrastructure across regions, not MTB trails; CONAF national-park pages list walking trails as text with distances and durations (for example Conguillío and Huerquehue) and give no GPX/KML/GeoJSON MTB route feed; datos.gob.cl, IDE Chile and regional tourism pages hold no cycling or MTB route layer found; the parent `chile` record holds 107 map-only trails and 0 official trails; community GPX on Trailforks, Wikiloc and Komoot is not official; HDX layers are OSM roads only; OSM map-only candidates for these regions stay map-only unless the overlap filter matches a parent record at the same name and point",
    sourceType:
      "Geoportal de Chile / IDE Chile holds no MTB route-line feed: Sendero de Chile is a hiking trail WFS, SERNATUR Circuitos Turísticos and Rutas de Chile are road tourist routes, MBN Rutas Patrimoniales are walking circuits, and SECTRA Ciclovías are urban cycleways; CONAF park pages give text/PDF trail lists without route files; datos.gob.cl and regional portals hold no MTB layer found; community GPX sites are not official; HDX layers are OSM roads; the parent chile record holds 107 map-only trails and OSM map-only trails stay map-only unless a parent-record duplicate is found",
  },
  cn: {
    name: "Tianditu national and provincial geospatial service platforms (Xizang, Inner Mongolia, Guangdong, Hebei), provincial sports and tourism bureaus, China Open Data and OSM/HDX road datasets",
    url: "https://www.tianditu.gov.cn/",
    licence: "government-work-attribution",
    licenceUrl: "https://www.gov.cn/",
    reason:
      "no reusable official MTB route-line feed with a stated open licence was found for these China regions: no national or provincial open-data portal publishes mountain-bike trail route lines for Xizang (Tibet), Inner Mongolia, Guangdong, Hebei or the Paracel Islands; Tianditu and provincial geospatial service platforms (for example hebei.tianditu.gov.cn, guangdong.tianditu.gov.cn) publish base maps, imagery, terrain and standard cartographic services, not MTB trail data; government sports and tourism pages describe cycling routes and events in text only, for example the Guangzhou 520 km cycling corridor launched in Amap and Baidu navigation without an open dataset or reuse licence, Xingtai cycling routes in Hebei articles, and the 2023 Chinese MTB league race course in Nyingchi, Tibet; Hebei bike parks (Fulong, Genting) are commercial operators listed on Trailforks with no official open route feed; there is no parent `china` record; community GPX on Trailforks, Wikiloc and Komoot is not official; HDX layers are OSM roads only; OSM map-only candidates for these regions stay map-only unless the overlap filter matches an existing region record at the same name and point",
    sourceType:
      "No national or provincial open-data portal publishes MTB trail route lines for these China regions; Tianditu platforms are base-map services; official cycling-route pages are text or navigation-app listings without open route data; bike parks are commercial private operators; community GPX sites are not official; HDX layers are OSM roads; OSM map-only trails stay map-only unless an existing-record duplicate is found",
  },
  co: {
    name: "Parques Nacionales Naturales de Colombia open data hub (CC BY-SA 4.0), ICDE, datos.gov.co, FONTUR, RAP-E Región Central, departmental tourism portals and OSM/HDX road datasets",
    url: "https://portaldatosabiertos-pnnc.hub.arcgis.com/",
    licence: "government-work-attribution",
    licenceUrl: "https://www.gov.co/",
    reason:
      "no reusable official MTB route-line feed with a stated open licence was found for these Colombia departments: the Parques Nacionales Naturales de Colombia open data hub (licensed CC BY-SA 4.0) publishes categories for RUNAP, zonificación, coberturas de la tierra, límites and applications, with no trail or ciclomontañismo route layer; the PNNC Ciclomontañismo page names only two parks with that activity (Área Natural Única Los Estoraques and Parque Nacional Natural Chingaza), both outside Nariño, Putumayo, Chocó and Guainía, and gives no route geometry; datos.gov.co and ICDE open data portals were searched with no MTB or recreational trail route layer found; Bogotá open data covers urban ciclorrutas, park sports tracks and environmental interpretation trails in Bogotá, not these departments; FONTUR and RAP-E Región Central publish '38 rutas para recorrer Colombia en bicicleta' as text lists of road cycling itineraries without an open dataset or geometry; departmental tourism portals for Nariño and Putumayo describe routes as text pages with no GPX/KML/GeoJSON; the parent `colombia` record holds 83 map-only trails and 0 official trails; community GPX on Trailforks, Wikiloc and Komoot is not official; HDX layers are OSM roads only; OSM map-only candidates for these departments stay map-only unless the overlap filter matches a parent record at the same name and point",
    sourceType:
      "The PNNC open data hub (CC BY-SA 4.0) has no trail or MTB route layer; the PNNC Ciclomontañismo page lists two parks outside these departments without geometry; datos.gov.co and ICDE hold no MTB route layer found; Bogotá open data covers urban cycle routes and interpretation trails in Bogotá only; FONTUR and RAP-E cycling route lists are text without open geometry; departmental tourism portals are text; community GPX sites are not official; HDX layers are OSM roads; the parent colombia record holds 83 map-only trails and OSM map-only trails stay map-only unless a parent-record duplicate is found",
  },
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
