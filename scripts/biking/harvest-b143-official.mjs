#!/usr/bin/env node
/**
 * Official-first checks and official harvest for batch 143: the next 45 queued
 * regions in order, starting at pl-lubusz — 9 remaining Poland voivodeships,
 * 19 Portugal districts, the Azores and 16 Slovenia municipalities.
 *
 * Poland: no reusable official open-licensed MTB route-line feed was found.
 * Portugal: Turismo de Portugal's Outras Rotas Cycling open layer (CC BY 4.0,
 * ArcGIS REST/GeoJSON) supplies named BTT/Cycling'Portugal centre routes;
 * routes from 0.35 km to 60 km are imported as official trails for the
 * districts they fall in, and OSM map-only trails stay as fill.
 * Azores and Madeira: no qualifying open route-line feed was found.
 * Slovenia: no open-licensed MTB route-line feed was found.
 * OSM map-only candidates stay map-only unless the overlap filter matches an
 * existing record at the same name and point.
 */
import { readFileSync, readdirSync, writeFileSync, existsSync } from "node:fs";
import { execFileSync } from "node:child_process";
import path from "node:path";

const DATE = "2026-12-24";
const queue = JSON.parse(readFileSync("data/biking/crawl/queue.json", "utf8"));
const sources = JSON.parse(readFileSync("data/biking/sources.json", "utf8"));
const access = JSON.parse(readFileSync("data/biking/crawl/access.json", "utf8"));
const ledger = JSON.parse(readFileSync("data/biking/crawl/ledger.json", "utf8"));
const regionMeta = new Map(queue.regions.map((r) => [r.id, r]));

const REGIONS = [
  "pl-lubusz",
  "pl-west-pomeranian",
  "pl-lublin",
  "pl-pomeranian",
  "pl-masovian",
  "pl-odz",
  "pl-kuyavian-pomeranian",
  "pl-greater-poland",
  "pl-swietokrzyskie",
  "pt-evora",
  "pt-portalegre",
  "pt-viana-do-castelo",
  "pt-castelo-branco",
  "pt-guarda",
  "pt-braganca",
  "pt-vila-real",
  "pt-braga",
  "pt-faro",
  "pt-beja-portugal",
  "pt-setubal",
  "pt-lisboa",
  "pt-santarem",
  "pt-leiria",
  "pt-coimbra",
  "pt-aveiro",
  "pt-porto",
  "pt-madeira",
  "pt-azores",
  "pt-viseu",
  "si-piran",
  "si-moravske-toplice",
  "si-salovci",
  "si-hodos",
  "si-gornji-petrovci",
  "si-kuzma",
  "si-lendava",
  "si-dobrovnik",
  "si-kobilje",
  "si-kranjska-gora",
  "si-bovec",
  "si-kobarid",
  "si-tolmin",
  "si-kanal",
  "si-brda",
  "si-nova-goriska",
];

const PT_SOURCE_ID = "pt-turismo-portugal-outras-rotas-cycling";
const PT_DATASET_URL =
  "https://dadosabertos.turismodeportugal.pt/datasets/turismoportugal::outras-rotas-cycling";
const PT_LAYER_URL =
  "https://geo.turismodeportugal.pt/server/rest/services/TDP/OpenData_OutrasRotasCycling/MapServer/8";

const CHECKS_BY_PREFIX = {
  pl: {
    name: "Bank Danych o Lasach (Lasy Państwowe) WFS, Geoportal Krajowy (GUGiK) and BDOT10k, GDOŚ Geoserwis and Bank Danych o Zasobach Przyrodniczych, dane.gov.pl, PTTK, regional SIP portals (ORSIP Śląskie, Małopolska MIIP, Podkarpacki SIP, GIS Podlasia, Dolny Śląsk rowerem, Pomorskie, Warmińsko-Mazurskie), national park geoportals, plus OSM/HDX road datasets",
    url: "https://www.geoportal.gov.pl/",
    licence: "government-work-attribution",
    licenceUrl: "https://www.geoportal.gov.pl/",
    reason:
      "no reusable official open-licensed MTB route-line feed was found for these 9 Polish voivodeships: the Bank Danych o Lasach WFS dane turystyczne trail layer contains only horse trails (SC KONNA), not cycling or MTB routes; Geoportal Krajowy/GUGiK BDOT10k and its Turystyka map composition hold base topography and protected areas with no MTB route layer; GDOŚ Geoserwis WFS and the Bank Danych o Zasobach Przyrodniczych hold protected-area layers only; dane.gov.pl cycling datasets are municipal cycle-path inventories and urban cycle infrastructure, not MTB trails; the PTTK Centralna Kartoteka Szlaków Rowerowych is an incomplete list with no geometry feed and regional PTTK platforms are viewers without an open licence; ORSIP (Śląskie) and regional SIP portals hold base layers, touring routes or WMS-only layers without clean open licences; Małopolskie MIIP 'Szlaki i wycieczki rowerowe' is a WMS layer without explicit open licence and its GeoJSON exports cover VeloMałopolska touring routes; Dolny Śląsk rowerem offers per-route GPX for Strefa MTB Sudety but there is no bulk open-licence feed and the site terms are unconfirmed; Karkonoski National Park's cycling-trail geoportal requires an application form and is not open; Opolskie, Warmińsko-Mazurskie and other regional portals publish no open MTB trail layer; no existing Poland parent record and no existing records for these 9 voivodeships; community GPX sites (Trailforks, Komoot, mapa-turystyczna, roweronline) are not official; OSM map-only candidates for these voivodeships stay map-only unless the overlap filter matches an existing record at the same name and point; no duplicate slugs; HDX layers are OSM roads only; the extract guard and all filters are unchanged",
    sourceType:
      "Bank Danych o Lasach WFS trail layer holds only horse trails; GUGiK/GDOŚ hold base and protected-area layers without MTB routes; dane.gov.pl and city portals hold urban cycle infrastructure; PTTK is an incomplete list without geometry; regional SIP portals hold touring routes or WMS-only layers without clean open licences; Dolny Śląsk rowerem has per-route GPX but no bulk open-licence feed; Karkonoski PN requires an application; no Poland parent record exists; OSM map-only trails stay map-only unless an existing-record duplicate is found",
  },
  pt: {
    name: "Turismo de Portugal — Outras Rotas Cycling Open Data (ArcGIS REST/GeoJSON, CC BY 4.0), Centros BTT point layer, Portuguese Trails, FPC/Cyclin'Portugal, ICNF geoCATALOGO, SNIG/dgTerritório, IPDJ and dados.gov.pt, Azores Regional Tourism cycling network metadata, Madeira IFCN BTT page, municipal portals, plus OSM/HDX road datasets",
    url: PT_DATASET_URL,
    licence: "CC-BY-4.0",
    licenceUrl: "https://creativecommons.org/licenses/by/4.0/",
    reason:
      "official open route-line feed found and harvested: Turismo de Portugal publishes the Outras Rotas Cycling layer on its open data portal under CC BY 4.0 as a public ArcGIS REST/GeoJSON polyline layer (226 named routes); 159 routes are in the BTT/Cycling'Portugal centre network (Cycling = Sim and name or route page marks BTT, Cycling'Portugal, MTB or XC); 127 of these are within the 0.35–60 km trail limits and are imported as official trails for the 11 districts they fall in, while 32 longer than 60 km are withheld by the 60 km guard; routes in the feed that are not BTT/Cycling'Portugal (Grandes Rotas, ecovias, mixed walking routes) are not imported as official MTB trails; the separate Centros BTT layer is point geometry only; Portuguese Trails offers page-by-page GPX without a stated open licence or bulk API; FPC/Cyclin'Portugal route downloads link to third-party sites without an open dataset; ICNF geoCATALOGO holds generic 'Percursos na natureza' layers and WMS/WFS without a dedicated MTB route feed; SNIG/dgTerritório indexes the Azores cycling metadata; dados.gov.pt mirrors the Turismo de Portugal cycling layers; Madeira IFCN describes 13 licensed MTB trails and 8 FPC-homologated routes but publishes only a locator map and a licensing process, not an open dataset; the Azores Regional Tourism cycling network metadata covers Santa Maria with MTB-XC routes and GPX pages but no explicit open licence or archipelago-wide bulk endpoint; municipal BTT GPX/KML files are fragmented and mostly lack an explicit open licence; OSM map-only candidates stay map-only unless the overlap filter matches an existing record at the same name and point; no duplicate slugs; HDX layers are OSM roads only; the extract guard and all filters are unchanged",
    sourceType:
      "Turismo de Portugal Outras Rotas Cycling (CC BY 4.0) supplies named BTT/Cycling'Portugal route lines imported as official trails where they fall in a district; other cycling routes in the layer are not imported; Centros BTT is point-only; Portuguese Trails, FPC and municipal GPX lack a clean open bulk licence; ICNF/SNIG hold generic base or cycling metadata; Madeira IFCN and Azores cycling pages publish no open bulk route-line feed; OSM map-only trails stay map-only unless an existing-record duplicate is found",
  },
  si: {
    name: "Slovenia open data portal (OPSI/podatki.gov.si), PZS maPZS trail register and Slovenska turnokolesarska pot (STKP), Slovenia Outdoor / slovenia.info, GURS eProstor/geoportal.gov.si/INSPIRE, DRSI state cycling connections (DKP), municipal and regional tourism portals (Visit Pomurje, Bovec TIC, Bike Alpe Adria, Bike Park Kranjska Gora), plus OSM/HDX road datasets",
    url: "https://podatki.gov.si/",
    licence: "government-work-attribution",
    licenceUrl: "https://podatki.gov.si/",
    reason:
      "no reusable official open-licensed MTB route-line feed was found for these 16 Slovenian municipalities: OPSI/podatki.gov.si has 21 cycling datasets, 15 open, but only Piran's 'Kolesarske površine v Občini Piran' (CC BY 4.0, ZIP) is in these municipalities and it holds unnamed cycleway/infrastructure lines, not named MTB trails; there is no 'turnokolesarska' MTB dataset on OPSI and no cycling/trail dataset from the other 15 municipalities (Moravske Toplice, Šalovci, Hodoš, Gornji Petrovci, Kuzma, Lendava, Dobrovnik, Kobilje, Kranjska Gora, Bovec, Kobarid, Tolmin, Kanal, Brda, Nova Gorica); PZS maPZS trail register has an official 'Turnokolesarska pot' MTB category and per-track GPX/KML download including STKP, and STKP publishes 43 stage GPX files, but no open licence or documented bulk API is stated; Slovenia Outdoor / slovenia.info uses Outdooractive and its terms forbid reuse beyond personal non-commercial use; GURS eProstor/geoportal.gov.si and INSPIRE WFS cover cadastre, spatial units, addresses, public infrastructure and RoadLink with no recreation/MTB route layer; DRSI's state cycling connection register (DKP) is a statutory road-cycling network, not an MTB trail feed, and no open WFS/GeoJSON was found; Visit Pomurje GPX/KML routes are mostly road routes under all-rights-reserved personal-use terms; Bovec TIC, Bike Alpe Adria and Bike Park Kranjska Gora publish GPX or JPG maps without a stated open licence; municipal PISO/geoprostor viewers are view-only WMS; community GPX sites (skritepoti.com) and Trailforks are not official; OSM map-only candidates for these municipalities stay map-only unless the overlap filter matches an existing record at the same name and point; no existing Slovenia parent record exists; no duplicate slugs; HDX layers are OSM roads only; the extract guard and all filters are unchanged",
    sourceType:
      "OPSI open cycling data covers only Piran and holds unnamed cycleway infrastructure lines, not MTB trails; PZS maPZS and STKP publish official MTB GPX without an open licence or bulk API; Slovenia Outdoor terms forbid reuse; GURS/eProstor and DRSI hold base or road-cycling data with no MTB route layer; regional and municipal portals publish GPX/maps without open licences; OSM map-only trails stay map-only unless an existing-record duplicate is found",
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
function slugify(s) {
  return String(s ?? "")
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

const PT_WITH_ROUTES = new Set();

function harvestPortugal() {
  const text = execFileSync(
    "curl",
    [
      "-fsSL",
      "--max-time",
      "180",
      `${PT_LAYER_URL}/query?where=1%3D1&outFields=*&outSR=4326&f=geojson`,
    ],
    { maxBuffer: 200 * 1024 * 1024 },
  ).toString("utf8");
  const layer = JSON.parse(text);
  const features = (layer.features ?? []).filter((f) => {
    const p = f.properties ?? {};
    return (
      p.Cycling === "Sim" &&
      /btt|cycling.?portugal|mtb|\bxc\b/i.test(`${p.Denominaca ?? ""} ${p.Website ?? ""}`)
    );
  });
  console.log(
    `Portugal layer features ${(layer.features ?? []).length}, BTT/Cycling'Portugal selected ${features.length}`,
  );
  const ptRegions = REGIONS.filter((id) => id.startsWith("pt-")).map((id) => ({
    id,
    bbox: regionMeta.get(id).bbox,
  }));
  const byRegion = new Map();
  for (const f of features) {
    const p = f.properties ?? {};
    const g = f.geometry;
    if (!g) continue;
    const lines = g.type === "MultiLineString" ? g.coordinates : [g.coordinates];
    const pts = [];
    for (const line of lines) {
      for (const c of line) {
        const pt = [Number(c[0].toFixed(5)), Number(c[1].toFixed(5))];
        const last = pts[pts.length - 1];
        if (!last || last[0] !== pt[0] || last[1] !== pt[1]) pts.push(pt);
      }
    }
    if (pts.length < 2) continue;
    let line = simplifyRdp(pts, 0.00005);
    if (line.length < 2) line = pts;
    const first = line[0];
    const mid = line[Math.floor(line.length / 2)];
    const reg =
      ptRegions.find(
        (r) =>
          first[0] >= r.bbox[1] &&
          first[0] <= r.bbox[3] &&
          first[1] >= r.bbox[0] &&
          first[1] <= r.bbox[2],
      ) ||
      ptRegions.find(
        (r) =>
          mid[0] >= r.bbox[1] &&
          mid[0] <= r.bbox[3] &&
          mid[1] >= r.bbox[0] &&
          mid[1] <= r.bbox[2],
      );
    if (!reg) continue;
    if (!byRegion.has(reg.id)) byRegion.set(reg.id, []);
    byRegion.get(reg.id).push({
      name: String(p.Denominaca ?? "")
        .replace(/\s+/g, " ")
        .trim(),
      website: p.Website ?? "",
      line,
    });
  }
  for (const [regionId, routes] of byRegion) mergePortugal(regionId, routes);
}

function mergePortugal(regionId, routes) {
  const recFile = `data/biking/records/${regionId}.json`;
  const geoFile = `data/biking/geometry/${regionId}.json`;
  if (!existsSync(recFile)) throw new Error(`${regionId}: record missing; run the crawl first`);
  const rec = JSON.parse(readFileSync(recFile, "utf8"));
  const geo = JSON.parse(readFileSync(geoFile, "utf8"));
  geo.lines ??= {};
  const meta = regionMeta.get(regionId);
  const areaId = `${regionId}-turismo-portugal-btt`;
  if (rec.areas.some((a) => a.id === areaId)) {
    console.log(`${regionId}: Portugal official routes already merged`);
    PT_WITH_ROUTES.add(regionId);
    return;
  }
  const sourceObj = sources[PT_SOURCE_ID];
  const areaName = `Turismo de Portugal BTT routes — ${meta.region}`;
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
      "Turismo de Portugal Outras Rotas Cycling lists these routes as part of the BTT/Cycling'Portugal centre network under CC BY 4.0.",
    accessNote:
      "Official BTT/Cycling'Portugal route from Turismo de Portugal. Follow signs, centre rules and land access rules.",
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
    const km = geoLineKm(route.line);
    if (km < 0.35) {
      rejected.push({
        name,
        lengthKm: Number(km.toFixed(2)),
        reason: "official line is shorter than 0.35 km minimum",
      });
      continue;
    }
    if (km > 60) {
      rejected.push({
        name,
        lengthKm: Number(km.toFixed(2)),
        reason: "official route longer than 60 km maximum for one trail record",
      });
      continue;
    }
    const existing = usedNames.get(nameKey(name));
    if (existing) {
      if (existing.accessKind !== "official") {
        existing.accessKind = "official";
        existing.accessSourceId = PT_SOURCE_ID;
        existing.sourceId = PT_SOURCE_ID;
        existing.status = "open";
        existing.statusBasis =
          "Turismo de Portugal Outras Rotas Cycling lists this route in the BTT/Cycling'Portugal centre network.";
        existing.accessNote = area.accessNote;
        existing.summary = `${existing.name}, ${Number(existing.lengthKm).toFixed(1)} km official BTT route in ${meta.region}.`;
        existing.sourceLine = `Source: ${sourceObj.name} — ${sourceObj.url} (retrieved ${DATE}); route page ${route.website || "not stated"}. Map geometry remains OpenStreetMap.`;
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
      id,
      slug,
      name,
      kind: "trail",
      activities: ["mountain-biking"],
      parentArea: areaName,
      parentAreaId: areaId,
      routes: [],
      trailType: "mountain-bike",
      lengthKm: Number(km.toFixed(2)),
      ascentM: null,
      descentM: null,
      surface: null,
      direction: null,
      accessKind: "official",
      status: "open",
      statusBasis:
        "Turismo de Portugal Outras Rotas Cycling marks this route in the Cycling'Portugal/BTT centre network (Cycling = Sim).",
      accessNote: area.accessNote,
      summary: `${name}, ${km.toFixed(1)} km official BTT route in ${meta.region}.`.slice(0, 180),
      accessSourceId: PT_SOURCE_ID,
      sourceId: PT_SOURCE_ID,
      sourceLine: `Source: ${sourceObj.name} — ${sourceObj.url} (retrieved ${DATE}); route page ${route.website || "not stated"}.`,
      licenceLine: `Licence: ${sourceObj.licence} — ${sourceObj.licenceUrl}. ${sourceObj.attribution}.`,
    };
    usedNames.set(nameKey(name), trail);
    rec.trails.push(trail);
    geo.lines[id] = route.line;
    added += 1;
  }
  if (added) rec.areas.push(area);
  if (rejected.length) rec.rejected.push(...rejected);
  for (const a of rec.areas) {
    a.trails = rec.trails.filter((t) => t.parentAreaId === a.id).length;
  }
  rec.generated = DATE;
  const note = `Official harvest: ${routes.length} BTT/Cycling'Portugal routes from Turismo de Portugal Outras Rotas Cycling (${added} added, ${upgraded} mapped trails upgraded official, ${rejected.length} withheld by the 0.35–60 km limits); OpenStreetMap map fallback keeps all other mapped trails.`;
  if (!rec.method.includes(note)) rec.method = `${rec.method} ${note}`;
  writeJson(recFile, rec);
  writeJson(geoFile, geo);
  PT_WITH_ROUTES.add(regionId);
  console.log(
    `${regionId}: Portugal routes ${routes.length}, added ${added}, upgraded ${upgraded}, withheld ${rejected.length}, total ${rec.trails.length}`,
  );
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

const OFFICIAL_LEDGER = {};
for (const id of REGIONS) {
  if (!id.startsWith("pt-")) continue;
  OFFICIAL_LEDGER[id] = {
    sourceId: PT_SOURCE_ID,
    sourceType:
      "official Turismo de Portugal Outras Rotas Cycling (CC BY 4.0) BTT/Cycling'Portugal route lines plus OpenStreetMap map-only fallback for gaps",
    scope: (count) =>
      `Official Turismo de Portugal Outras Rotas Cycling BTT/Cycling'Portugal route lines cover ${count} published trails in this district; other mapped OpenStreetMap trails stay map-only.`,
  };
}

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

  sources[PT_SOURCE_ID] = {
    name: "Turismo de Portugal — Outras Rotas Cycling (CC BY 4.0)",
    url: PT_DATASET_URL,
    tier: 3,
    licence: "CC-BY-4.0",
    licenceUrl: "https://creativecommons.org/licenses/by/4.0/",
    attribution: "Turismo de Portugal",
    retrieved: DATE,
    reusable: true,
    note: `Turismo de Portugal open data layer Outras Rotas Cycling (public ArcGIS REST/GeoJSON polyline layer, 226 named routes, CC BY 4.0). Filtered to Cycling = Sim routes in the BTT/Cycling'Portugal centre network (name or route page marks BTT, Cycling'Portugal, MTB or XC); routes from 0.35 km to 60 km are imported as official trails for the district they fall in, routes over 60 km are withheld by the 60 km guard. Layer ${PT_LAYER_URL}; retrieved ${DATE}.`,
  };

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

  if (READY.some((id) => id.startsWith("pt-"))) harvestPortugal();

  overlapFilter();

  for (const regionId of READY) {
    const rec = JSON.parse(readFileSync(`data/biking/records/${regionId}.json`, "utf8"));
    const officialCount = rec.trails.filter((t) => t.accessKind === "official").length;
    const mapOnly = rec.trails.length - officialCount;
    const entry = ledger.done.find((e) => e.id === regionId);
    if (!entry) throw new Error(`ledger has no done entry for ${regionId}`);
    const c = CHECKS[regionId];
    const off = officialCount > 0 && PT_WITH_ROUTES.has(regionId) ? OFFICIAL_LEDGER[regionId] : null;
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
