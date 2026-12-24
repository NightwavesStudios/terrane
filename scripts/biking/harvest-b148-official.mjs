#!/usr/bin/env node
/**
 * Official-first checks and harvest for batch 148: the next 45 queued
 * regions in order, starting at za-eastern-cape — 6 South Africa provinces,
 * 17 South Korea provinces and 22 Spain provinces. CNIG/IGN Rutas IMBA para
 * bicicleta (CC BY 4.0) route lines are imported as official trails in the
 * Spanish provinces they fall in; other candidates stay map-only.
 *
 * Slovenia: no reusable official open-licensed MTB route-line feed was found.
 * OPSI/podatki.gov.si cycling datasets in these municipalities (Koper cycle
 * paths, Maribor cycle lanes/tourist routes/corridors/TRIBUTE alternatives)
 * are WMS-only or carry no licence and hold street cycle infrastructure or
 * road touring routes, not named MTB trails. PZS maPZS/STKP, Slovenia Outdoor,
 * GURS/eProstor, DRSI and municipal/tourism portals publish no open-licensed
 * MTB route-line feed. OSM map-only candidates stay map-only unless the
 * overlap filter matches an existing record at the same name and point.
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
  "za-eastern-cape",
  "za-limpopo",
  "za-north-west-south-africa",
  "za-mpumalanga",
  "za-western-cape",
  "za-gauteng",
  "kr-gangwon",
  "kr-gyeonggi",
  "kr-south-chungcheong",
  "kr-incheon",
  "kr-north-jeolla",
  "kr-south-jeolla",
  "kr-south-gyeongsang",
  "kr-busan",
  "kr-ulsan",
  "kr-north-gyeongsang",
  "kr-jeju",
  "kr-seoul",
  "kr-daejeon",
  "kr-sejong",
  "kr-north-chungcheong",
  "kr-gwangju",
  "kr-daegu",
  "es-gipuzkoa",
  "es-huesca",
  "es-lerida",
  "es-gerona",
  "es-badajoz",
  "es-cadiz",
  "es-orense",
  "es-caceres",
  "es-salamanca",
  "es-zamora",
  "es-pontevedra",
  "es-huelva",
  "es-barcelona",
  "es-tarragona",
  "es-castellon",
  "es-alicante",
  "es-almeria",
  "es-granada-spain",
  "es-malaga",
  "es-sevilla",
  "es-la-coruna",
  "es-lugo",
];

const SI_CHECK = {
  name: "Slovenia open data portal (OPSI/podatki.gov.si) municipal cycling datasets, PZS maPZS trail register and Slovenska turnokolesarska pot (STKP), Slovenia Outdoor / slovenia.info, GURS eProstor/geoportal.gov.si/INSPIRE, DRSI state cycling connections (DKP), municipal and regional tourism portals, plus OSM/HDX road datasets",
  url: "https://podatki.gov.si/",
  licence: "government-work-attribution",
  licenceUrl: "https://podatki.gov.si/",
  reason:
    "no reusable official open-licensed MTB route-line feed was found for these 42 Slovenian municipalities (Bled, Ajdovscina, Divaca, Idrija, Vipava, Bloke, Sentjur pri Celju, Kozje, Smarje pri Jelsah, Sevnica, Mirna Pec, Trebnje, Zuzemberk, Turnisce, Radenci, Sveti Jurij, Velika Polana, Beltinci, Verzej, Odranci, Grosuplje, Skofjica, Hrastnik, Zalec, Trbovlje, Braslovce, Tabor, Krsko, Hajdina, Ptuj, Majsperk, Slovenska Bistrica, Markovci, Kidricevo, Dornava, Krizevci, Jursinci, Semic, Dolenjske Toplice, Sodrazica, Ribnica, Skocjan): OPSI/podatki.gov.si has 21 cycling datasets, 15 open; in these municipalities the only one is Idrija's 'Kolesarske poti v obcini Idrija' (CSV and KMZ with no licence stated; described as a list of municipal cycle paths with links to Google My Maps), which is a cycle-path registry, not a named MTB trail feed; no turnokolesarska MTB dataset exists on OPSI for any of these municipalities; PZS maPZS trail register has an official Turnokolesarska pot MTB category and per-track GPX/KML download including STKP, and STKP publishes 43 stage GPX files, but no open licence or documented bulk API is stated; Slovenia Outdoor / slovenia.info uses Outdooractive and its terms forbid reuse beyond personal non-commercial use; GURS eProstor/geoportal.gov.si and INSPIRE WFS cover cadastre, spatial units, addresses, public infrastructure and RoadLink with no recreation/MTB route layer; DRSI state cycling connection register (DKP) is a statutory road-cycling network, not an MTB trail feed; regional and municipal tourism portals publish GPX or JPG maps without a stated open licence; community GPX sites (skritepoti.com) and Trailforks are not official; no existing Slovenia parent record exists; OSM map-only candidates for these municipalities stay map-only unless the overlap filter matches an existing record at the same name and point; no duplicate slugs; HDX layers are OSM roads only; the extract guard and all filters are unchanged",
  sourceType:
    "OPSI municipal cycling data in these municipalities is only Idrija's cycle-path list (CSV/KMZ, no licence stated), not named MTB trails; PZS maPZS and STKP publish official MTB GPX without an open licence or bulk API; Slovenia Outdoor terms forbid reuse; GURS/eProstor and DRSI hold base or road-cycling data with no MTB route layer; regional and municipal portals publish GPX/maps without open licences; OSM map-only trails stay map-only unless an existing-record duplicate is found",
};
const ZA_CHECK = {
  name: "South African National Parks (SANParks) park pages and terms, Ezemvelo KZN Wildlife, Western Cape Government open data portal and CapeFarmMapper, City of Cape Town open data, CapeNature, Gauteng provincial GIS/TMRG, City of Johannesburg and City of Tshwane open data, Mpumalanga Tourism and Parks Agency, Limpopo tourism, Eastern Cape Parks and Tourism Agency, North West Parks and Tourism Board, SANBI and data.gov.za, plus OSM/HDX road datasets",
  url: "https://www.sanparks.org/legal/terms-conditions",
  licence: "government-work-attribution",
  licenceUrl: "https://www.sanparks.org/legal/terms-conditions",
  reason:
    "no reusable official open-licensed MTB route-line feed was found for Eastern Cape, Limpopo, North West, Mpumalanga, Western Cape and Gauteng: SANParks website terms require prior written consent to reproduce or distribute website content and data, and its Garden Route MTB KMZ files and Table Mountain maps are not openly reusable; SANParks GIS data are request-based under a data-user agreement; the Western Cape Government open data portal contains open datasets but no named MTB or cycling route dataset, and CapeFarmMapper has no route feed; City of Cape Town open data offers road and transport layers (a road layer has a bicycle attribute) and cycle maps as PDFs under custom licences, not a named MTB route feed; CapeNature describes and maps MTB trails in web pages and reserve PDFs only; Gauteng provincial GIS and TMRG do not publish a named MTB route dataset; City of Johannesburg ISDP/GIS has no route feed; City of Tshwane publishes a Groenkloof MTB route as a PDF map under City copyright only; Mpumalanga Tourism and Parks Agency ArcGIS and tourism pages hold activity pages, tourist maps and PDFs; Limpopo tourism lists routes as web pages only; Eastern Cape Parks and Tourism Agency describes MTB routes and its provincial GIS offers general WFS/download capabilities without a verified MTB layer; North West Parks and Tourism Board lists no route dataset; SANBI metadata and data.gov.za have no matching route dataset; the existing south-africa parent record holds 166 map-only trails and is not changed or republished; OSM map-only candidates stay map-only unless the overlap filter matches an existing record at the same name and point; no duplicate slugs; HDX layers are OSM roads only; the extract guard and all filters are unchanged",
  sourceType:
    "SANParks terms forbid reuse without written consent; Western Cape open data and CapeFarmMapper have no named route dataset; City of Cape Town and CapeNature publish PDF maps under their own terms; Gauteng and Johannesburg GIS portals have no route feed; Tshwane publishes a PDF map; Mpumalanga, Limpopo, Eastern Cape and North West portals publish pages/maps/PDFs without open route lines; SANBI and data.gov.za have no matching dataset; OSM map-only trails stay map-only unless an existing-record duplicate is found",
};
const ES_CHECK = {
  name: "CNIG/IGN Rutas IMBA para bicicleta (CC BY 4.0, KML/GPX/SHP) and other CNIG/IGN route products (Camino del Cid BTT-MTB, Caminos de Pasion BTT), Aragon senderosturisticos.turismodearagon.com and Aragon Open Data, Open Data Euskadi and Gipuzkoa open data, Cataluna IDEC and tourism portals, Extremadura open data, Andalucia open data, Galicia cicloturismo viewer, Castilla y Leon open data, Comunitat Valenciana XINM, plus OSM/HDX road datasets",
  url: "https://centrodedescargas.cnig.es/CentroDescargas/rutas-imba-bicicleta",
  licence: "CC-BY-4.0",
  licenceUrl: "https://creativecommons.org/licenses/by/4.0/",
  reason:
    "official open route-line feed found and harvested: CNIG/IGN publishes 'Rutas IMBA para bicicleta' (RutasIMBA 2022-2025, CC BY 4.0, KML/GPX/SHP) with 655 KML route files nationally from IMBA Espana; 271 unique route files are listed for these provinces (cross-border routes are listed under more than one province); each route is assigned once to the province containing its first point, 254 routes of 0.35–60 km are imported as official trails in 16 provinces, and 17 routes longer than 60 km are withheld by the 60 km guard; other CNIG products (Camino del Cid BTT-MTB and Caminos de Pasion BTT, also CC BY 4.0) are not separately imported in this batch (the Camino del Cid route included in the IMBA files is over 60 km and withheld); other sources: Aragon's senderosturisticos.turismodearagon.com publishes named BTT GPX/KML per route but states no explicit open licence on the download portal, and Aragon Open Data 'Senderos de Aragon' (CC BY 4.0) lists CSV/JSON/XML/XLSX resources without line GIS formats; Open Data Euskadi has 'Rutas y paseos de Euskadi' (general walking routes, not BTT) and 'Centros BTT de Euskadi' (centre metadata, no confirmed line geometry) while Gipuzkoa open data has hiking GPX; Cataluna (IDEC, tourism and Ara Lleida) publishes no open-licensed bulk BTT line dataset; Extremadura publishes no qualifying BTT route dataset; Andalucia open data 'Equipamientos de uso publico' (CC BY 4.0) holds signposted footpaths and cycle-touring lanes, not named BTT routes; Galicia's cicloturismo viewer offers tracks without a confirmed BTT-specific bulk open feed; Castilla y Leon open data has no BTT route dataset; Comunitat Valenciana XINM non-motorised itineraries (CC BY) are not MTB-specific; community GPX sites, Trailforks and tourism pages are not official; OSM map-only candidates stay map-only unless the overlap filter matches an existing record at the same name and point; no duplicate slugs; the extract guard and all filters are unchanged",
  sourceType:
    "CNIG/IGN Rutas IMBA para bicicleta (CC BY 4.0) supplies named IMBA Espana mountain-bike route lines imported as official trails where they fall in a province; routes over 60 km are withheld; other CNIG products are not separately imported; regional open-data portals hold walking routes, cycle-tourism lanes, hiking GPX or metadata without named BTT route lines and open licences; OSM map-only trails stay map-only unless an existing-record duplicate is found",
};
const KR_CHECK = {
  name: "South Korea public data portal (data.go.kr): MOLIT hiking/spatial API, Korea Forest Service hiking trails and forest-road network, MOIS national bicycle routes and SafeMap bicycle-route API, Korea Tourism Organization Tour API/VISITKOREA, Korea National Park Service trail/linear-facility SHP, provincial and local portals (Seoul, Busan, etc.), Korea Transport Institute and Korea National Railway Authority, plus OSM/HDX road datasets",
  url: "https://www.data.go.kr/",
  licence: "government-work-attribution",
  licenceUrl: "https://www.data.go.kr/",
  reason:
    "no reusable official open-licensed MTB route-line feed was found for these 17 South Korean provinces: MOLIT's hiking/spatial API record offers OGC WMS/WFS under KOGL Type 1 but describes hiking trails and general bicycle-path features, not named MTB courses; Korea Forest Service publishes named hiking trails (GPX/SHP/JSON, unrestricted) and a forest-road network SHP (infrastructure, not a named MTB trail feed and not evidence that roads are open to cycling); MOIS publishes national bicycle route CSV data and a bicycle-route line API (unrestricted/JSON) covering ordinary national and local cycling routes, while SafeMap's line display is WMS-only under KOGL Type 4 (non-commercial, no modification), none designated as MTB; Korea Tourism Organization Tour API returns tourism listings with point coordinates and descriptions, not MTB track geometry; Korea National Park Service SHP trail and linear-facility data (unrestricted) covers park hiking features, not MTB courses; provincial/local portals publish adjacent walking or bicycle-infrastructure data only (for example Busan bicycle-road API endpoints and lengths, Seoul walking-trail course information); no official MTB route-line download or API was found from Korea Transport Institute or Korea National Railway Authority; community GPX sites, Trailforks and tourism pages are not official; no existing South Korea parent record exists; OSM map-only candidates stay map-only unless the overlap filter matches an existing record at the same name and point; no duplicate slugs; HDX layers are OSM roads only; the extract guard and all filters are unchanged",
  sourceType:
    "data.go.kr open datasets hold hiking trails, forest roads, national/local bicycle routes or park trail lines, not named MTB courses; SafeMap bicycle lines are WMS-only under KOGL Type 4; Tour API gives point listings only; provincial portals hold walking or bicycle-infrastructure data; no MTB route-line feed found; OSM map-only trails stay map-only unless an existing-record duplicate is found",
};
const CHECKS_BY_PREFIX = { si: SI_CHECK, za: ZA_CHECK, kr: KR_CHECK, es: ES_CHECK };
const CHECKS = {};
for (const id of REGIONS) {
  const c = CHECKS_BY_PREFIX[id.slice(0, 2)];
  if (!c) throw new Error(`unexpected country for ${id}`);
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

const ES_SOURCE_ID = "es-cnig-ign-rutas-imba-bicicleta";
const ES_PRODUCT_URL = "https://centrodedescargas.cnig.es/CentroDescargas/rutas-imba-bicicleta";
const ES_INDEX_URL = "https://centrodedescargas.cnig.es/CentroDescargas/rutas-imba-bicicleta-kml";
const ES_DL_BASE = "https://centrodedescargas.cnig.es/CentroDescargasRWS/rest/descargarArchivo/usuarioMovil/";
const ES_PROV_CODES = {
  "03": "es-alicante", "12": "es-castellon", "46": "es-valencia", "20": "es-gipuzkoa",
  "22": "es-huesca", "25": "es-lerida", "17": "es-gerona", "08": "es-barcelona",
  "43": "es-tarragona", "06": "es-badajoz", "10": "es-caceres", "11": "es-cadiz",
  "21": "es-huelva", "04": "es-almeria", "18": "es-granada-spain", "29": "es-malaga",
  "41": "es-sevilla", "32": "es-orense", "36": "es-pontevedra", "15": "es-la-coruna",
  "27": "es-lugo", "37": "es-salamanca", "49": "es-zamora",
};
const ES_WITH_ROUTES = new Set();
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
    if (d > maxD) { maxD = d; idx = i; }
  }
  if (maxD > eps) {
    const left = simplifyRdp(pts.slice(0, idx + 1), eps);
    const right = simplifyRdp(pts.slice(idx), eps);
    return left.slice(0, -1).concat(right);
  }
  return [a, b];
}
function slugify(s) {
  return String(s ?? "").normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
    .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80).replace(/-+$/g, "");
}
function unhtml(s) {
  return String(s)
    .replace(/&Aacute;/g, "Á").replace(/&Eacute;/g, "É").replace(/&Iacute;/g, "Í")
    .replace(/&Oacute;/g, "Ó").replace(/&Uacute;/g, "Ú").replace(/&Ntilde;/g, "Ñ")
    .replace(/&Egrave;/g, "È").replace(/&Ouml;/g, "Ö").replace(/&amp;/g, "&")
    .replace(/&nbsp;/g, " ").replace(/&#39;|&apos;/g, "'").trim();
}
async function fetchImbaKmls(items) {
  const out = new Map();
  let i = 0;
  async function worker() {
    while (i < items.length) {
      const it = items[i++];
      const res = await fetch(ES_DL_BASE + it.sec, {
        headers: { "User-Agent": "Mozilla/5.0 (X11; Linux x86_64) Chrome/120" },
      });
      if (!res.ok) throw new Error(`IMBA download failed for ${it.file}: HTTP ${res.status}`);
      out.set(it.sec, await res.text());
    }
  }
  await Promise.all(Array.from({ length: 8 }, () => worker()));
  return out;
}
async function harvestSpain() {
  const esReady = REGIONS.filter((id) => id.startsWith("es-") && existsSync(`data/biking/records/${id}.json`));
  if (!esReady.length) return;
  const readySet = new Set(esReady);
  const html = await (
    await fetch(ES_INDEX_URL, { headers: { "User-Agent": "Mozilla/5.0 (X11; Linux x86_64) Chrome/120" } })
  ).text();
  const parts = html.split(/id="mostrarDatosRutasImba_(\d+)"/);
  const bySec = new Map();
  for (let i = 1; i < parts.length; i += 2) {
    const code = parts[i];
    const region = ES_PROV_CODES[code];
    if (!region || !readySet.has(region)) continue;
    const seg = parts[i + 1];
    const rows = [...seg.matchAll(/<td\s+data-th="Archivo"[^>]*>\s*([^<]+?)\s*<\/td>[\s\S]*?descargarArchivo\/usuarioMovil\/(\d+)/g)];
    for (const m of rows) {
      const file = m[1].trim();
      const sec = m[2];
      if (!/\.kml$/i.test(file)) continue;
      if (!bySec.has(sec)) bySec.set(sec, { sec, file, candidates: [] });
      const e = bySec.get(sec);
      if (!e.candidates.includes(region)) e.candidates.push(region);
    }
  }
  const items = [...bySec.values()];
  console.log(`Spain IMBA unique route files for batch provinces: ${items.length}`);
  const kmls = await fetchImbaKmls(items);
  const byRegion = new Map();
  for (const it of items) {
    const raw = kmls.get(it.sec);
    const pms = [...raw.matchAll(/<Placemark[\s\S]*?<\/Placemark>/g)].map((m) => m[0]);
    const lines = [];
    let meta = {};
    for (const p of pms) {
      const d = p.match(/<description><!\[CDATA\[([\s\S]*?)\]\]><\/description>/);
      if (d && !Object.keys(meta).length) {
        const t = d[1].replace(/<[^>]+>/g, "\n").replace(/&nbsp;/g, " ");
        const get = (k) => {
          const m = t.match(new RegExp(k + ":\\s*\\n+([^\\n]+)"));
          return m ? m[1].trim() : "";
        };
        meta = {
          group: get("Nombre del grupo"),
          name: get("Nombre de la ruta"),
          level: get("Nivel"),
        };
      }
      for (const m of p.matchAll(/<coordinates>([\s\S]*?)<\/coordinates>/g)) {
        const pts = m[1].trim().split(/\s+/).map((s) => s.split(",").map(Number))
          .filter((a) => isFinite(a[0]) && isFinite(a[1]))
          .map((a) => [Number(a[0].toFixed(5)), Number(a[1].toFixed(5))]);
        const clean = [];
        for (const pt of pts) {
          const last = clean[clean.length - 1];
          if (!last || last[0] !== pt[0] || last[1] !== pt[1]) clean.push(pt);
        }
        if (clean.length >= 2) lines.push(clean);
      }
    }
    if (!lines.length) continue;
    const inBox = (pt, r) => pt[0] >= r.bbox[1] && pt[0] <= r.bbox[3] && pt[1] >= r.bbox[0] && pt[1] <= r.bbox[2];
    let region = null;
    for (const cand of it.candidates) {
      const r = regionMeta.get(cand);
      if (r && inBox(lines[0][0], r)) { region = cand; break; }
    }
    if (!region) {
      const midLine = lines[0];
      const mid = midLine[Math.floor(midLine.length / 2)];
      for (const cand of it.candidates) {
        const r = regionMeta.get(cand);
        if (r && inBox(mid, r)) { region = cand; break; }
      }
    }
    if (!region) region = it.candidates[0];
    const longest = lines.reduce((a, b) => (b.length > a.length ? b : a));
    const line = simplifyRdp(longest, 0.00005);
    const km = geoLineKm(line.length >= 2 ? line : longest);
    const rawName = meta.name || it.file.replace(/\.kml$/i, "");
    const group = meta.group || "";
    const name = group && nameKey(group) !== nameKey(rawName) ? `${rawName} — ${group}` : rawName;
    if (!byRegion.has(region)) byRegion.set(region, []);
    byRegion.get(region).push({ name, line, km, file: it.file });
  }
  for (const [regionId, routes] of byRegion) mergeSpain(regionId, routes);
}
function mergeSpain(regionId, routes) {
  const recFile = `data/biking/records/${regionId}.json`;
  const geoFile = `data/biking/geometry/${regionId}.json`;
  if (!existsSync(recFile)) throw new Error(`${regionId}: record missing; run the crawl first`);
  const rec = JSON.parse(readFileSync(recFile, "utf8"));
  const geo = JSON.parse(readFileSync(geoFile, "utf8"));
  geo.lines ??= {};
  const meta = regionMeta.get(regionId);
  const areaId = `${regionId}-cnig-imba-btt`;
  if (rec.areas.some((a) => a.id === areaId)) {
    console.log(`${regionId}: IMBA routes already merged`);
    ES_WITH_ROUTES.add(regionId);
    return;
  }
  const sourceObj = sources[ES_SOURCE_ID];
  const areaName = `Rutas IMBA para bicicleta — ${meta.region}`;
  const baseAreaSlug = slugify(areaName);
  let areaSlug = baseAreaSlug;
  let k = 1;
  const usedAreaSlugs = new Set(rec.areas.map((a) => a.slug));
  while (usedAreaSlugs.has(areaSlug)) areaSlug = `${baseAreaSlug}-${++k}`;
  const area = {
    id: areaId,
    slug: areaSlug,
    name: areaName,
    kind: "riding-area",
    activities: ["mountain-biking"],
    accessKind: "official",
    status: "open",
    statusBasis:
      "CNIG/IGN Rutas IMBA para bicicleta publishes this IMBA Espana route as a mountain-bike (BTT/MTB) route under CC BY 4.0.",
    accessNote:
      "Official IMBA Espana mountain-bike route published by CNIG/IGN. Follow signs and land access rules.",
    trails: 0,
    source: {
      name: sourceObj.name,
      url: sourceObj.url,
      tier: sourceObj.tier,
      licence: sourceObj.licence,
      retrieved: DATE,
    },
    sourceLine: `Source: ${sourceObj.name} — ${sourceObj.url} (retrieved ${DATE}).`,
    licenceLine: `Licence: ${sourceObj.licence} — ${sourceObj.licenceUrl}. ${sourceObj.attribution}.`,
  };
  const usedIds = new Set(rec.trails.map((t) => t.id));
  const usedNames = new Map(rec.trails.map((t) => [nameKey(t.name), t]));
  const usedSlugs = new Set(rec.trails.map((t) => t.slug));
  let added = 0;
  let upgraded = 0;
  const rejected = [];
  for (const route of routes) {
    const name = route.name;
    if (!name || nameKey(name).length < 2) {
      rejected.push({ name: name || "(unnamed)", reason: "no usable official route name" });
      continue;
    }
    const km = route.km;
    if (km < 0.35) {
      rejected.push({ name, lengthKm: Number(km.toFixed(2)), reason: "official line is shorter than 0.35 km minimum" });
      continue;
    }
    if (km > 60) {
      rejected.push({ name, lengthKm: Number(km.toFixed(2)), reason: "official route longer than 60 km maximum for one trail record" });
      continue;
    }
    const existing = usedNames.get(nameKey(name));
    if (existing) {
      if (existing.accessKind !== "official") {
        existing.accessKind = "official";
        existing.accessSourceId = ES_SOURCE_ID;
        existing.sourceId = ES_SOURCE_ID;
        existing.status = "open";
        existing.statusBasis = "CNIG/IGN Rutas IMBA para bicicleta lists this route as an IMBA Espana mountain-bike route.";
        existing.accessNote = area.accessNote;
        existing.summary = `${existing.name}, ${Number(existing.lengthKm).toFixed(1)} km official IMBA mountain-bike route in ${meta.region}.`;
        existing.sourceLine = `Source: CNIG/IGN — Rutas IMBA para bicicleta — ${ES_PRODUCT_URL} (retrieved ${DATE}); file ${route.file}. Map geometry remains OpenStreetMap.`;
        existing.licenceLine = `Map geometry licence: ODbL-1.0 — https://www.openstreetmap.org/copyright. Access source licence: ${sourceObj.licence} — ${sourceObj.licenceUrl}. ${sourceObj.attribution}.`;
        upgraded += 1;
      }
      continue;
    }
    const base = slugify(name) || `route-${added + 1}`;
    let slug = base;
    let n = 1;
    while (usedSlugs.has(slug) || usedIds.has(`${regionId}-${slug}`)) slug = `${base}-${++n}`;
    usedSlugs.add(slug);
    const id = `${regionId}-${slug}`;
    usedIds.add(id);
    const trail = {
      id, slug, name, kind: "trail", activities: ["mountain-biking"],
      parentArea: areaName, parentAreaId: areaId, routes: [], trailType: "mountain-bike",
      lengthKm: Number(km.toFixed(2)), ascentM: null, descentM: null, surface: null, direction: null,
      accessKind: "official", status: "open",
      statusBasis: "CNIG/IGN Rutas IMBA para bicicleta publishes this IMBA Espana mountain-bike route under CC BY 4.0.",
      accessNote: area.accessNote,
      summary: `${name}, ${km.toFixed(1)} km official IMBA mountain-bike route in ${meta.region}.`.slice(0, 180),
      accessSourceId: ES_SOURCE_ID, sourceId: ES_SOURCE_ID,
      sourceLine: `Source: CNIG/IGN — Rutas IMBA para bicicleta — ${ES_PRODUCT_URL} (retrieved ${DATE}); file ${route.file}.`,
      licenceLine: `Licence: ${sourceObj.licence} — ${sourceObj.licenceUrl}. ${sourceObj.attribution}.`,
    };
    usedNames.set(nameKey(name), trail);
    rec.trails.push(trail);
    geo.lines[id] = route.line;
    added += 1;
  }
  if (added) rec.areas.push(area);
  if (rejected.length) rec.rejected.push(...rejected);
  for (const a of rec.areas) a.trails = rec.trails.filter((t) => t.parentAreaId === a.id).length;
  rec.generated = DATE;
  const note = `Official harvest: ${routes.length} IMBA Espana routes from CNIG/IGN Rutas IMBA para bicicleta (${added} added, ${upgraded} mapped trails upgraded official, ${rejected.length} withheld by the 0.35–60 km limits); OpenStreetMap map fallback keeps all other mapped trails.`;
  if (!rec.method.includes(note)) rec.method = `${rec.method} ${note}`;
  writeJson(recFile, rec);
  writeJson(geoFile, geo);
  ES_WITH_ROUTES.add(regionId);
  console.log(`${regionId}: IMBA routes ${routes.length}, added ${added}, upgraded ${upgraded}, withheld ${rejected.length}, total ${rec.trails.length}`);
}
const OFFICIAL_LEDGER = {};
for (const id of REGIONS) {
  if (!id.startsWith("es-")) continue;
  OFFICIAL_LEDGER[id] = {
    sourceId: ES_SOURCE_ID,
    sourceType:
      "official CNIG/IGN Rutas IMBA para bicicleta (CC BY 4.0) mountain-bike route lines plus OpenStreetMap map-only fallback for gaps",
    scope: (count) =>
      `Official CNIG/IGN Rutas IMBA para bicicleta (CC BY 4.0) route lines cover ${count} published trails in this province; other mapped OpenStreetMap trails stay map-only.`,
  };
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

async function main() {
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

  sources[ES_SOURCE_ID] = {
    name: "CNIG/IGN — Rutas IMBA para bicicleta (RutasIMBA 2022-2025, CC BY 4.0)",
    url: ES_PRODUCT_URL,
    tier: 3,
    licence: "CC-BY-4.0",
    licenceUrl: "https://creativecommons.org/licenses/by/4.0/",
    attribution: "RutasIMBA 2022-2025 CC-BY 4.0 IMBA / CNIG-IGN",
    retrieved: DATE,
    reusable: true,
    note: `CNIG/IGN Centro de Descargas product Rutas IMBA para bicicleta (RutasIMBA 2022-2025, CC BY 4.0, KML/GPX/SHP), routes from IMBA Espana. KML route files are indexed at ${ES_INDEX_URL} and downloaded from ${ES_DL_BASE}<sec>; each route is assigned once to the province containing its first point, routes from 0.35 km to 60 km are imported as official trails, and routes over 60 km are withheld by the 60 km guard; retrieved ${DATE}.`,
  };

  if (READY.some((id) => id.startsWith("es-"))) await harvestSpain();

  overlapFilter();

  for (const regionId of READY) {
    const rec = JSON.parse(readFileSync(`data/biking/records/${regionId}.json`, "utf8"));
    const officialCount = rec.trails.filter((t) => t.accessKind === "official").length;
    const mapOnly = rec.trails.length - officialCount;
    const entry = ledger.done.find((e) => e.id === regionId);
    if (!entry) throw new Error(`ledger has no done entry for ${regionId}`);
    const c = CHECKS[regionId];
    const off = officialCount > 0 && ES_WITH_ROUTES.has(regionId) ? OFFICIAL_LEDGER[regionId] : null;
    const scope = off
      ? off.scope(officialCount)
      : rec.trails.length === 0
        ? `${c.reason}. No map-data trails were found.`
        : `${c.reason}. Map fallback: ${rec.trails.length} mapped trails stay map-only.`;
    const sourceType = off ? off.sourceType : c.sourceType;
    const accessKind = off ? "official" : "map-only";
    const accessSource = off ? off.sourceId : null;
    access.regions[regionId] = {
      access: accessKind,
      source: accessSource,
      sourceType,
      scope,
    };
    entry.batch = DATE;
    entry.finished = DATE;
    entry.access = accessKind;
    entry.accessScope = scope;
    entry.source = accessSource;
    entry.sourceType = sourceType;
    entry.trails = rec.trails.length;
    entry.official = officialCount;
    entry.mapOnly = mapOnly;
    entry.withheld = rec.rejected.length;
    entry.areas = rec.areas.length;
    entry.note = scope;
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
await main();
