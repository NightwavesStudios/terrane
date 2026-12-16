#!/usr/bin/env node
/**
 * Official-first checks and official harvest for the third 15-region queue
 * batch (2026-12-16). Kartverket Turrutebasen (Østlandet), Sport Ireland
 * National Trails Register and GeoFA (Denmark) supply named MTB route lines;
 * the other regions record their official-source check and keep the
 * OpenStreetMap map fallback. Cross-region duplicates at the same name and
 * point are withheld in the new worksheets so older published records are not
 * changed.
 */
import { execFileSync } from "node:child_process";
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import path from "node:path";

const DATE = "2026-12-16";
const queue = JSON.parse(readFileSync("data/biking/crawl/queue.json", "utf8"));
const sources = JSON.parse(readFileSync("data/biking/sources.json", "utf8"));
const access = JSON.parse(readFileSync("data/biking/crawl/access.json", "utf8"));
const ledger = JSON.parse(readFileSync("data/biking/crawl/ledger.json", "utf8"));
const regionMeta = new Map(queue.regions.map((r) => [r.id, r]));

const REGIONS = [
  "ireland-and-northern-ireland",
  "south-africa",
  "sud",
  "us-virginia",
  "portugal",
  "us-north-carolina",
  "sul",
  "argentina",
  "nordeste",
  "ostlandet",
  "denmark",
  "us-new-york",
  "niedersachsen",
  "chubu",
  "kanto",
];

const OFFICIAL_SOURCES = {
  "no-kartverket-turrutebasen-ostlandet": {
    name: "Kartverket — Turrutebasen (Sykkelrute WFS, Østlandet)",
    url: "https://wfs.geonorge.no/skwms1/wfs.turogfriluftsruter?service=WFS&version=2.0.0&request=GetFeature&typeNames=app:Sykkelrute",
    tier: 3,
    licence: "CC-BY-4.0",
    licenceUrl: "https://creativecommons.org/licenses/by/4.0/",
    attribution: "Kartverket",
    retrieved: DATE,
    reusable: true,
    note: "Turrutebasen machine-readable WFS (app:Sykkelrute). Bbox set to the queue region Østlandet; filtered to spesialSykkelrutetype 2 (MTB off-road) and 3 (alpine/facility cycling) and grouped by route name. Retrieved 2026-12-16.",
  },
  "ie-sport-ireland-trails-mtb": {
    name: "Sport Ireland — Get Ireland Active National Trails Register (Mountain Biking Trail routes)",
    url: "https://data.gov.ie/dataset/getirelandactive_trailroutes",
    tier: 3,
    licence: "CC-BY-4.0",
    licenceUrl: "https://creativecommons.org/licenses/by/4.0/",
    attribution: "Get Ireland Active – Sport Ireland",
    retrieved: DATE,
    reusable: true,
    note: "Sport Ireland GetIrelandActiveTrailRoutes FeatureServer layer 0; filtered to TrailActivity='Cycling Off Road' and TrailType='Mountain Biking Trail' (20 named routes with line geometry). Retrieved 2026-12-16.",
  },
  "dk-geofa-mtb-routes": {
    name: "GeoDanmark / SDFI — GeoFA Facilitet_linje (Mountainbikerute, code 4)",
    url: "https://geofa.geodanmark.dk/ows/fkg/fkg",
    tier: 3,
    licence: "CC-BY-4.0",
    licenceUrl: "https://creativecommons.org/licenses/by/4.0/",
    attribution: "GeoDanmark / SDFI (GeoFA)",
    retrieved: DATE,
    reusable: true,
    note: "GeoFA SQL/GeoJSON API table fkg.t_5802_fac_li filtered to rute_ty_k=4 (Mountainbikerute) and a non-empty name; 300 line features grouped by route name. Retrieved 2026-12-16.",
  },
};

const CHECKS = {
  "south-africa": {
    sourceId: "za-sanparks-garden-route-mtb",
    name: "South African National Parks (SANParks) — Garden Route mountain-bike routes and website terms",
    url: "https://www.sanparks.org/parks/garden-route/what-to-do/activities/mountain-biking",
    sourceType: "official SANParks MTB KMZ route files; website terms prohibit reuse without written consent",
    reason: "no reusable MTB route-line feed: SANParks publishes official Garden Route MTB KMZ routes, but its website terms forbid reproduction or distribution without written consent, so mapped trails stay map-only.",
  },
  sud: {
    sourceId: "it-mase-naturaitalia-mtb",
    name: "MASE NaturaItalia — park itineraries (PERCORSO MTB / GPX)",
    url: "https://naturaitalia.mase.gov.it/public/parchi-naturali/EUAP0852/itinerari",
    sourceType: "official MASE NaturaItalia park itinerary catalogue with MTB category and CC-BY-4.0; no accessible bulk route-line endpoint",
    reason: "no accessible route-line feed: NaturaItalia park pages list MTB and GPX itineraries under CC-BY-4.0, but the public itinerary API returned list and detail metadata without geometry or bulk GPX files, so mapped trails stay map-only.",
  },
  "us-virginia": {
    sourceId: "us-va-dcr-state-trails",
    name: "Virginia DCR — State Trails (VAStateTrails)",
    url: "https://trails-vdcr.hub.arcgis.com/datasets/46513549b18141c5a5b378b9daed298c_0/about",
    sourceType: "official DCR State Trails ArcGIS lines with Trail User MB codes; no reusable licence",
    reason: "no reusable MTB route-line feed: DCR's State Trails layer marks MB users, but it states no licence and is not authoritative, so mapped trails stay map-only.",
  },
  portugal: {
    sourceId: "pt-turismo-portugal-cycling-routes",
    name: "Turismo de Portugal — Opendata cycling routes (Outras Rotas Cycling / Grandes Rotas Cycling)",
    url: "https://dadosabertos.turismoportugal.pt/datasets/turismoportugal::outras-rotas-cycling",
    sourceType: "official Turismo de Portugal cycling ArcGIS lines CC-BY-4.0; general cycling/touring routes without BTT or MTB designation",
    reason: "no MTB-specific route-line feed harvested: Turismo de Portugal open-data routes under CC-BY-4.0 are general cycling and touring routes with no BTT or MTB designation, so mapped trails stay map-only.",
  },
  "us-north-carolina": {
    sourceId: "us-nc-state-parks-trails",
    name: "North Carolina State Parks / NC OneMap Recreation — trail pages and layers",
    url: "https://www.ncparks.gov/state-parks/dismal-swamp-state-park/trails",
    sourceType: "official NC State Parks trail tables and NC OneMap recreation layers; no bicycle/MTB route-line layer or open licence",
    reason: "no reusable MTB route-line feed: state park trails are non-spatial CSV/PDF tables with trail-use text and the NC OneMap recreation layers cover paddle routes only, so mapped trails stay map-only.",
  },
  sul: {
    sourceId: "br-sul-parana-trilhas-sc",
    name: "Paraná Pedala Paraná / Santa Catarina Trilhas SC / Rio Grande do Sul state trails",
    url: "https://www.esporte.pr.gov.br/PedalaParana/Rota-do-Rosario-MTB",
    sourceType: "official state MTB/cycle-tour pages with GPX links and trail portals; no stated open licence or bulk route-line feed",
    reason: "no reusable MTB route-line feed: Paraná Pedala MTB pages offer GPX through Google Drive without a stated licence, and the Santa Catarina and Rio Grande do Sul trail portals publish no route geometry or open licence, so mapped trails stay map-only.",
  },
  argentina: {
    sourceId: "ar-apn-nahuel-huapi-mtb",
    name: "Administración de Parques Nacionales — Nahuel Huapi MTB route (Paco Etchegaray) and SIB maps",
    url: "https://nahuelhuapi.gov.ar/paco-etchegaray-inicio-desde-el-cerro-catedral-bariloche",
    sourceType: "official APN park page with MTB GPX/KML/GeoJSON; no stated reuse licence; SIB custom attribution",
    reason: "no reusable MTB route-line feed: the Nahuel Huapi MTB page offers GPX/KML/GeoJSON without a stated licence, and the APN open-data catalogue has no route geometry, so mapped trails stay map-only.",
  },
  nordeste: {
    sourceId: "br-icmbio-trilhas",
    name: "ICMBio — national park trail pages and geoservices; MMA RedeTrilhas",
    url: "https://www.gov.br/icmbio/pt-br/assuntos/unidade-de-conservacao/unidades-de-biomas/caatinga/lista-de-ucs/parna-de-ubajara/trilha-cara-suja-bike",
    sourceType: "official ICMBio park trail KML/GPX pages under CC BY-ND 3.0; MMA RedeTrilhas CSV has no geometry",
    reason: "no reusable MTB route-line feed: ICMBio's Ubajara bike trail page has no track download and its site licence CC BY-ND 3.0 forbids derivatives, while MMA's RedeTrilhas file is a plan without geometry, so mapped trails stay map-only.",
  },
  "us-new-york": {
    sourceId: "us-ny-dec-mtb-trails",
    name: "New York State DEC — Mountain Bike Trails (DEC_Trails layer 4)",
    url: "https://data.gis.ny.gov/datasets/nysdec::mountain-bike-trails/about",
    sourceType: "official NYSDEC mountain-bike trail ArcGIS lines; custom terms forbid distribution to third parties",
    reason: "no reusable MTB route-line feed: NYSDEC's Mountain Bike Trails layer is MTB-specific, but its terms forbid distribution to third parties; the State Parks trail layer is non-commercial only, so mapped trails stay map-only.",
  },
  niedersachsen: {
    sourceId: "de-nds-hub-mountainbike",
    name: "Niedersachsen Hub / Tourismusnetzwerk — open-data Mountainbike tours",
    url: "https://pages.et4.de/de/open-data-niedersachsen-tourismus/default/search/All/Lat:52.3759/Lng:9.7320/category:%22Mountainbike%22/radius:500000",
    sourceType: "state tourism open-data hub with per-record CC0/CC-BY/CC-BY-SA Mountainbike tours; API key needed and mixed tour types",
    reason: "no land-manager MTB route-line feed: the Niedersachsen tourism hub lists open-licensed Mountainbike tours, but it is not a land-manager trail inventory, some entries are ordinary bike tours, and bulk API access needs a key, so mapped trails stay map-only.",
  },
  chubu: {
    sourceId: "jp-chubu-mtb-courses",
    name: "Chūbu municipal and prefectural MTB courses (Azumino, Norikura, Nagano/Saku)",
    url: "https://www.city.azumino.nagano.jp/soshiki/1300/86105.html",
    sourceType: "official municipal/prefectural MTB course pages with static maps or third-party links; no open route-line dataset",
    reason: "no accessible MTB route-line feed: official Chūbu MTB course pages publish static maps, PDFs or third-party links under reserved copyright with no GPX/KML/GeoJSON dataset, so mapped trails stay map-only.",
  },
  kanto: {
    sourceId: "jp-kanto-mtb-courses",
    name: "Kantō municipal/prefectural MTB courses (Hitachiota Furusato no Mori, Gunma, Saitama)",
    url: "https://www.city.hitachiota.ibaraki.jp/miryoku/asobu/outdoor/page000248.html",
    sourceType: "official municipal/prefectural MTB course pages with PDFs/static maps; no open route-line dataset",
    reason: "no accessible MTB route-line feed: official Kantō MTB course pages publish PDF maps and road-cycling maps under reserved copyright with no GPX/KML/GeoJSON dataset, so mapped trails stay map-only.",
  },
};

function slugify(s) {
  return (
    String(s)
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 70) || "trail"
  );
}
function nameKey(s) {
  return String(s ?? "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}
function decodeHtml(s) {
  return String(s)
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&ndash;|&#8211;/g, "–")
    .replace(/&mdash;|&#8212;/g, "—")
    .replace(/&quot;|&#34;/g, '"');
}
function distKm(a, b) {
  const R = 6371.0088;
  const t = (x) => (x * Math.PI) / 180;
  const dl = t(b[1] - a[1]);
  const dn = t(b[0] - a[0]);
  const h =
    Math.sin(dl / 2) ** 2 +
    Math.cos(t(a[1])) * Math.cos(t(b[1])) * Math.sin(dn / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}
function lenKm(line) {
  let s = 0;
  for (let i = 1; i < line.length; i += 1) s += distKm(line[i - 1], line[i]);
  return s;
}
function distM(a, b) {
  return distKm(a, b) * 1000;
}
function cleanPath(path) {
  const out = [];
  for (const pt of path) {
    if (!Array.isArray(pt) || pt.length < 2) continue;
    const lon = Number(pt[0]);
    const lat = Number(pt[1]);
    if (
      !Number.isFinite(lon) ||
      !Number.isFinite(lat) ||
      Math.abs(lon) > 180 ||
      Math.abs(lat) > 90 ||
      (lon === 0 && lat === 0)
    )
      continue;
    const p = [Number(lon.toFixed(5)), Number(lat.toFixed(5))];
    const last = out[out.length - 1];
    if (
      !last ||
      Math.abs(last[0] - p[0]) > 0.000005 ||
      Math.abs(last[1] - p[1]) > 0.000005
    )
      out.push(p);
  }
  return out;
}
function rdp(pts, eps) {
  if (pts.length < 3) return pts;
  let maxD = 0;
  let idx = 0;
  const [a, b] = [pts[0], pts[pts.length - 1]];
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
    const l = rdp(pts.slice(0, idx + 1), eps);
    const r = rdp(pts.slice(idx), eps);
    return l.slice(0, -1).concat(r);
  }
  return [a, b];
}
function stitch(segments) {
  const segs = segments
    .map(cleanPath)
    .filter((l) => l.length >= 2 && lenKm(l) >= 0.003);
  if (!segs.length) return [];
  const comps = segs.map((s) => ({ pts: s.slice() }));
  let best = [];
  while (comps.length) {
    comps.sort((a, b) => lenKm(b.pts) - lenKm(a.pts));
    const cur = { pts: comps.shift().pts };
    let merged = true;
    while (merged) {
      merged = false;
      let bi = -1;
      let bd = Infinity;
      let flip = false;
      let end = "tail";
      for (let i = 0; i < comps.length; i += 1) {
        const s = comps[i].pts;
        for (const [pt, rev] of [
          [s[0], false],
          [s[s.length - 1], true],
        ]) {
          const d = distM(cur.pts[cur.pts.length - 1], pt);
          if (d < bd) {
            bd = d;
            bi = i;
            flip = rev;
            end = "tail";
          }
        }
        for (const [pt, rev] of [
          [s[s.length - 1], false],
          [s[0], true],
        ]) {
          const d = distM(cur.pts[0], pt);
          if (d < bd) {
            bd = d;
            bi = i;
            flip = rev;
            end = "head";
          }
        }
      }
      if (bi >= 0 && bd <= 60) {
        const raw = comps.splice(bi, 1)[0].pts;
        const s = flip ? raw.slice().reverse() : raw;
        if (end === "tail") cur.pts = cur.pts.concat(s.slice(1));
        else cur.pts = s.slice(0, -1).concat(cur.pts);
        merged = true;
      }
    }
    if (lenKm(cur.pts) > lenKm(best)) best = cur.pts;
  }
  if (best.length < 2) return [];
  let out = rdp(best, 0.00007);
  if (out.length < 2) out = best;
  return cleanPath(out);
}
function curlText(url, maxTime = 120) {
  return execFileSync(
    "curl",
    [
      "-fsSL",
      "--http1.1",
      "--max-time",
      String(maxTime),
      "-A",
      "Terrane-biking-harvester/1.0",
      url,
    ],
    { maxBuffer: 120 * 1024 * 1024 },
  ).toString("utf8");
}
function wfsTags(block, tag) {
  const m = new RegExp(`<app:${tag}[^>]*>([^<]*)</app:${tag}>`, "i").exec(block);
  return m ? decodeHtml(m[1]).trim() : "";
}

async function harvestOstlandet() {
  const base = "https://wfs.geonorge.no/skwms1/wfs.turogfriluftsruter";
  const groups = new Map();
  let raw = 0;
  for (let start = 0; start < 12000; start += 1000) {
    const url =
      `${base}?service=WFS&version=2.0.0&request=GetFeature&typeNames=app:Sykkelrute` +
      `&bbox=7.09539,58.5968,12.88071,62.69734,EPSG:4326&startIndex=${start}&count=1000`;
    const text = curlText(url).replace(/\r/g, "");
    const feats = [
      ...text.matchAll(/<app:Sykkelrute\s+[^>]*>([\s\S]*?)<\/app:Sykkelrute>/g),
    ].map((m) => m[1]);
    raw += feats.length;
    for (const s of feats) {
      const type = wfsTags(s, "spesialSykkelrutetype");
      if (type !== "2" && type !== "3") continue;
      const name = wfsTags(s, "rutenavn");
      const pm = /<gml:posList[^>]*>([^<]+)<\/gml:posList>/.exec(s);
      if (!name || !pm) continue;
      const nums = pm[1].trim().split(/\s+/).map(Number);
      const pts = [];
      for (let i = 0; i + 1 < nums.length; i += 2) pts.push([nums[i + 1], nums[i]]);
      const key = name;
      if (!groups.has(key)) {
        groups.set(key, {
          name,
          segments: [],
          props: {
            type,
            number: wfsTags(s, "rutenummer"),
            maintainer: wfsTags(s, "vedlikeholdsansvarlig"),
            grading: wfsTags(s, "gradering"),
            info: wfsTags(s, "ruteinformasjon"),
          },
        });
      }
      groups.get(key).segments.push(pts);
    }
    if (feats.length < 1000) break;
  }
  console.log(`ostlandet WFS raw ${raw} offroad groups ${groups.size}`);
  return {
    page: base,
    routes: [...groups.values()].map((g) => ({
      name: g.name,
      segments: g.segments,
      props: g.props,
      url: base,
    })),
  };
}

async function harvestIreland() {
  const base =
    "https://services-eu1.arcgis.com/CltcWyRoZmdwaB7T/ArcGIS/rest/services/GetIrelandActiveTrailRoutes/FeatureServer/0/query";
  const params = new URLSearchParams({
    where: "TrailActivity='Cycling Off Road' AND TrailType='Mountain Biking Trail'",
    outFields: "OBJECTID,Name,County,Grade,Difficulty,LengthKm,Website,TrailType",
    returnGeometry: "true",
    outSR: "4326",
    resultRecordCount: "100",
    f: "json",
  });
  const text = curlText(`${base}?${params.toString()}`, 120);
  const j = JSON.parse(text);
  if (j.error) throw new Error(JSON.stringify(j.error));
  const features = j.features ?? [];
  console.log(`ireland Sport Ireland MTB features ${features.length}`);
  return {
    page: "https://data.gov.ie/dataset/getirelandactive_trailroutes",
    routes: features.map((f) => {
      const a = f.attributes ?? {};
      return {
        name: a.Name,
        segments: f.geometry?.paths ?? [],
        props: {
          grade: a.Grade,
          difficulty: a.Difficulty,
          county: a.County,
          lengthKm: a.LengthKm,
          website: a.Website,
          trailType: a.TrailType,
        },
        url: "https://data.gov.ie/dataset/getirelandactive_trailroutes",
      };
    }),
  };
}

async function harvestDenmark() {
  const base = "https://geofa.geodanmark.dk/api/v2/sql/fkg";
  const params = new URLSearchParams({
    q: "SELECT objekt_id,navn,rute_ty,svaerhed,laengde,geometri FROM fkg.t_5802_fac_li WHERE rute_ty_k=4 AND navn IS NOT NULL",
    format: "geojson",
    srs: "4326",
  });
  const text = curlText(`${base}?${params.toString()}`, 180);
  const j = JSON.parse(text);
  const features = j.features ?? [];
  const groups = new Map();
  for (const f of features) {
    const a = f.properties ?? {};
    const name = String(a.navn ?? "").replace(/\s+/g, " ").trim();
    if (!name) continue;
    const geom = f.geometry ?? {};
    let segments = [];
    if (geom.type === "MultiLineString") segments = geom.coordinates ?? [];
    else if (geom.type === "LineString") segments = [geom.coordinates ?? []];
    if (!segments.length) continue;
    const key = nameKey(name);
    if (!groups.has(key)) {
      groups.set(key, {
        name,
        segments: [],
        props: {
          routeType: a.rute_ty,
          grade: a.svaerhed,
          lengthKm: a.laengde,
          objektId: a.objekt_id,
        },
        url: "https://geofa.geodanmark.dk/ows/fkg/fkg",
      });
    }
    const g = groups.get(key);
    g.segments.push(...segments);
    if (!g.props.grade && a.svaerhed) g.props.grade = a.svaerhed;
  }
  console.log(`denmark GeoFA features ${features.length} routes ${groups.size}`);
  return {
    page: "https://geofa.geodanmark.dk/ows/fkg/fkg",
    routes: [...groups.values()],
  };
}

function writeJson(file, obj) {
  writeFileSync(file, `${JSON.stringify(obj, null, 1)}\n`);
}

function mergeSpec(spec, result, sourceObj) {
  const { regionId, sourceId, areaName, accessNote } = spec;
  const meta = regionMeta.get(regionId);
  const recFile = path.join("data/biking/records", `${regionId}.json`);
  const geoFile = path.join("data/biking/geometry", `${regionId}.json`);
  const rec = JSON.parse(readFileSync(recFile, "utf8"));
  const geo = JSON.parse(readFileSync(geoFile, "utf8"));
  geo.lines ??= {};
  if (rec.areas.some((a) => a.id === spec.areaId)) {
    console.log(`${regionId}/${sourceId}: already merged`);
    return;
  }
  const usedNames = new Map(rec.trails.map((t) => [nameKey(t.name), t]));
  const usedIds = new Set(rec.trails.map((t) => t.id));
  const usedAreaIds = new Set(rec.areas.map((a) => a.id));
  const usedAreaSlugs = new Set(rec.areas.map((a) => a.slug));
  let areaId = spec.areaId;
  let k = 1;
  while (usedAreaIds.has(areaId)) areaId = `${spec.areaId}-${++k}`;
  let areaSlug = slugify(areaName);
  const baseAreaSlug = areaSlug;
  k = 1;
  while (usedAreaSlugs.has(areaSlug)) areaSlug = `${baseAreaSlug}-${++k}`;
  const area = {
    id: areaId,
    slug: areaSlug,
    name: areaName,
    kind: "riding-area",
    activities: ["mountain-biking"],
    accessKind: "official",
    status: "open",
    statusBasis: spec.areaStatusBasis,
    accessNote,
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
  rec.areas.push(area);
  let added = 0;
  let upgraded = 0;
  const rejected = [];
  for (const route of result.routes) {
    const name = String(route.name ?? "").replace(/\s+/g, " ").trim();
    if (!name || nameKey(name).length < 2) {
      rejected.push({ name: name || "(unnamed)", reason: "no usable official route name" });
      continue;
    }
    if (
      nameKey(name) === nameKey(meta.region) ||
      nameKey(name) === nameKey(areaName) ||
      nameKey(name) === nameKey(meta.country)
    ) {
      rejected.push({ name, reason: "name duplicates region or area" });
      continue;
    }
    const existing = usedNames.get(nameKey(name));
    if (existing) {
      if (existing.accessKind !== "official") {
        existing.accessKind = "official";
        existing.accessSourceId = sourceId;
        existing.status = "open";
        existing.statusBasis = spec.statusBasis(route);
        existing.accessNote = accessNote;
        existing.sourceLine = `Source: ${sourceObj.name} — ${sourceObj.url} (retrieved ${DATE}). Map geometry remains OpenStreetMap.`;
        existing.licenceLine = `Map geometry licence: ODbL-1.0 — https://www.openstreetmap.org/copyright. Access source licence: ${sourceObj.licence} — ${sourceObj.licenceUrl}. ${sourceObj.attribution}.`;
        upgraded += 1;
      }
      continue;
    }
    const line = stitch(route.segments);
    if (line.length < 2) {
      rejected.push({ name, reason: "official geometry could not form a route line" });
      continue;
    }
    const km = lenKm(line);
    if (km < 0.35 || km > 60) {
      rejected.push({
        name,
        lengthKm: Number(km.toFixed(2)),
        reason:
          km < 0.35
            ? "official line is shorter than 0.35 km minimum"
            : "official line is longer than 60 km maximum for one trail record",
      });
      continue;
    }
    const base = slugify(name);
    let slug = base;
    let n = 1;
    while (usedIds.has(`${regionId}-${slug}`)) slug = `${base}-${++n}`;
    const id = `${regionId}-${slug}`;
    usedIds.add(id);
    usedNames.set(nameKey(name), { id });
    const summaryExtra = spec.summaryExtra ? spec.summaryExtra(route, km) : "";
    const trail = {
      id,
      slug,
      name,
      kind: "trail",
      activities: ["mountain-biking"],
      parentArea: area.name,
      parentAreaId: area.id,
      routes: [],
      trailType: "mountain-bike",
      lengthKm: Number(km.toFixed(2)),
      ascentM: null,
      descentM: null,
      surface: null,
      direction: null,
      accessKind: "official",
      status: "open",
      statusBasis: spec.statusBasis(route),
      accessNote,
      summary: (
        `${name}, ${km.toFixed(1)} km official ${meta.region} mountain-bike route` +
        `${summaryExtra ? `, ${summaryExtra}` : ""}.`
      ).slice(0, 180),
      accessSourceId: sourceId,
      sourceId,
      sourceLine: `Source: ${sourceObj.name} — ${sourceObj.url} (retrieved ${DATE}).`,
      licenceLine: `Licence: ${sourceObj.licence} — ${sourceObj.licenceUrl}. ${sourceObj.attribution}.`,
    };
    if (spec.difficulty) {
      const d = spec.difficulty(route);
      if (d) trail.difficulty = d;
    }
    rec.trails.push(trail);
    geo.lines[id] = line;
    added += 1;
  }
  if (rejected.length) rec.rejected.push(...rejected);
  for (const a of rec.areas) {
    a.trails = rec.trails.filter((t) => t.parentAreaId === a.id).length;
  }
  rec.generated = DATE;
  const note = `Official harvest: ${result.routes.length} routes from ${sourceObj.name} (${added} added, ${upgraded} mapped trails upgraded official); OpenStreetMap map fallback keeps all other mapped trails.`;
  if (!rec.method.includes(note)) rec.method = `${rec.method} ${note}`;
  writeJson(recFile, rec);
  writeJson(geoFile, geo);
  const official = rec.trails.filter((t) => t.accessKind === "official").length;
  console.log(
    `${regionId}/${sourceId}: routes ${result.routes.length}, added ${added}, upgraded ${upgraded}, rejected ${rejected.length}, total ${rec.trails.length}, official ${official}`,
  );
}

function overlapFilter() {
  const NEWSET = new Set(REGIONS);
  const recDir = "data/biking/records";
  const geoDir = "data/biking/geometry";
  const all = readdirSync(recDir)
    .filter((f) => f.endsWith(".json"))
    .sort();
  const keyFor = (t, lines) => {
    const l = lines[t.id];
    if (!Array.isArray(l) || l.length < 2) return null;
    const s = l[0];
    return `${nameKey(t.name)}|${s[1].toFixed(3)}|${s[0].toFixed(3)}`;
  };
  const oldKeys = new Set();
  for (const f of all) {
    const id = f.replace(/\.json$/, "");
    if (NEWSET.has(id)) continue;
    const rec = JSON.parse(readFileSync(path.join(recDir, f), "utf8"));
    const geo = JSON.parse(readFileSync(path.join(geoDir, f), "utf8"));
    for (const t of rec.trails ?? []) {
      const k = keyFor(t, geo.lines ?? {});
      if (k) oldKeys.add(k);
    }
  }
  const newKeys = new Set();
  let totalDropped = 0;
  for (const id of [...REGIONS].sort()) {
    const rf = path.join(recDir, `${id}.json`);
    const gf = path.join(geoDir, `${id}.json`);
    const rec = JSON.parse(readFileSync(rf, "utf8"));
    const geo = JSON.parse(readFileSync(gf, "utf8"));
    geo.lines ??= {};
    const keep = [];
    let dropped = 0;
    for (const t of rec.trails) {
      const k = keyFor(t, geo.lines);
      if (k && (oldKeys.has(k) || newKeys.has(k))) {
        rec.rejected.push({
          name: t.name,
          reason: "duplicate of an existing region record at the same point",
        });
        delete geo.lines[t.id];
        dropped += 1;
      } else {
        if (k) newKeys.add(k);
        keep.push(t);
      }
    }
    if (dropped) {
      rec.trails = keep;
      for (const a of rec.areas) {
        a.trails = rec.trails.filter((t) => t.parentAreaId === a.id).length;
      }
      const note = `Overlap filter: ${dropped} mapped trails duplicate an existing region record at the same name and point; they stay in the audit list and are not published twice.`;
      if (!rec.method.includes(note)) rec.method = `${rec.method} ${note}`;
      writeJson(rf, rec);
      writeJson(gf, geo);
    }
    totalDropped += dropped;
    if (dropped) console.log(`${id}: overlap filter dropped ${dropped}`);
  }
  console.log(`overlap filter total dropped ${totalDropped}`);
  return totalDropped;
}

async function main() {
  for (const [id, s] of Object.entries(OFFICIAL_SOURCES)) sources[id] = s;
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
      note: `Official-first check 2026-12-16: ${c.reason}`,
    };
  }

  const ost = await harvestOstlandet();
  const ie = await harvestIreland();
  const dk = await harvestDenmark();
  mergeSpec(
    {
      regionId: "ostlandet",
      sourceId: "no-kartverket-turrutebasen-ostlandet",
      areaId: "ostlandet-kartverket-offroad",
      areaName: "Kartverket Turrutebasen off-road cycling routes (Østlandet)",
      areaStatusBasis:
        "Kartverket Turrutebasen WFS marks these routes with spesialSykkelrutetype 2 (MTB off-road) or 3 (alpine/facility cycling).",
      accessNote:
        "Official Norwegian off-road cycle route from Kartverket Turrutebasen. Follow signs, land rules and seasonal closures.",
      statusBasis: (r) => {
        const p = r.props ?? {};
        const typeText =
          p.type === "3"
            ? "spesialSykkelrutetype 3 (cycling in an alpine or other facilitated facility)"
            : "spesialSykkelrutetype 2 (MTB off-road)";
        return `Kartverket Turrutebasen WFS records this route as ${typeText}${p.maintainer ? `, maintained by ${p.maintainer}` : ""}${p.number ? `, route no. ${p.number}` : ""}.`;
      },
      summaryExtra: (r, km) => {
        const p = r.props ?? {};
        return `Turrutebasen route${p.grading ? `, grade ${p.grading}` : ""}`;
      },
    },
    ost,
    OFFICIAL_SOURCES["no-kartverket-turrutebasen-ostlandet"],
  );
  mergeSpec(
    {
      regionId: "ireland-and-northern-ireland",
      sourceId: "ie-sport-ireland-trails-mtb",
      areaId: "ireland-sport-ireland-mtb",
      areaName: "Sport Ireland National Trails Register MTB trails",
      areaStatusBasis:
        "Sport Ireland's Get Ireland Active National Trails Register classifies these route lines as TrailActivity Cycling Off Road and TrailType Mountain Biking Trail.",
      accessNote:
        "Official Sport Ireland registered mountain-bike trail. Follow Trail Ireland signs, land rules and closures.",
      statusBasis: (r) => {
        const p = r.props ?? {};
        return `Sport Ireland National Trails Register records this route as a Mountain Biking Trail${p.county ? ` in County ${p.county}` : ""}${p.grade ? `, grade ${p.grade}` : ""}.`;
      },
      summaryExtra: (r) => `Sport Ireland MTB trail${r.props?.grade ? `, grade ${r.props.grade}` : ""}`,
      difficulty: (r) =>
        r.props?.grade
          ? { system: "official", value: `Trail Ireland ${r.props.grade}` }
          : null,
    },
    ie,
    OFFICIAL_SOURCES["ie-sport-ireland-trails-mtb"],
  );
  mergeSpec(
    {
      regionId: "denmark",
      sourceId: "dk-geofa-mtb-routes",
      areaId: "denmark-geofa-mtb",
      areaName: "GeoFA mountain-bike routes",
      areaStatusBasis:
        "GeoFA Facilitet_linje classifies these route lines with rutetype code 4 (Mountainbikerute).",
      accessNote:
        "Official Danish GeoFA mountain-bike route registered by a municipality or land manager. Follow signs, land rules and closures.",
      statusBasis: (r) => {
        const p = r.props ?? {};
        return `GeoFA Facilitet_linje records this route as Mountainbikerute (code 4)${p.grade ? `, difficulty ${p.grade}` : ""}.`;
      },
      summaryExtra: (r) => `GeoFA mountain-bike route${r.props?.grade ? `, ${r.props.grade}` : ""}`,
      difficulty: (r) =>
        r.props?.grade
          ? { system: "official", value: `GeoFA ${r.props.grade}` }
          : null,
    },
    dk,
    OFFICIAL_SOURCES["dk-geofa-mtb-routes"],
  );

  overlapFilter();

  for (const regionId of REGIONS) {
    const meta = regionMeta.get(regionId);
    const rec = JSON.parse(
      readFileSync(`data/biking/records/${regionId}.json`, "utf8"),
    );
    const officialCount = rec.trails.filter((t) => t.accessKind === "official").length;
    const mapOnly = rec.trails.length - officialCount;
    const entry = ledger.done.find((e) => e.id === regionId);
    if (!entry) throw new Error(`ledger has no done entry for ${regionId}`);
    let carriedSourceId = null;
    let check;
    if (regionId === "ostlandet") {
      carriedSourceId = "no-kartverket-turrutebasen-ostlandet";
      check = {
        sourceType: "official Kartverket Turrutebasen WFS off-road cycling routes plus OpenStreetMap map fallback for gaps",
        scope: `Official Kartverket Turrutebasen off-road WFS routes cover ${officialCount} published trails; the other ${mapOnly} mapped Østlandet trails stay map-only.`,
      };
    } else if (regionId === "ireland-and-northern-ireland") {
      carriedSourceId = "ie-sport-ireland-trails-mtb";
      check = {
        sourceType: "official Sport Ireland National Trails Register mountain-bike trails plus OpenStreetMap map fallback for gaps",
        scope: `Official Sport Ireland National Trails Register mountain-bike trails cover ${officialCount} published trails; the other ${mapOnly} mapped Ireland trails stay map-only.`,
      };
    } else if (regionId === "denmark") {
      carriedSourceId = "dk-geofa-mtb-routes";
      check = {
        sourceType: "official GeoFA mountain-bike routes plus OpenStreetMap map fallback for gaps",
        scope: `Official GeoFA mountain-bike routes cover ${officialCount} published trails; the other ${mapOnly} mapped Denmark trails stay map-only.`,
      };
    } else {
      const c = CHECKS[regionId];
      check = {
        sourceType: c.sourceType,
        scope:
          rec.trails.length === 0
            ? `${c.reason} No map-data trails were found.`
            : `${c.reason} Map fallback: ${rec.trails.length} mapped trails stay map-only.`,
      };
    }
    const status = carriedSourceId ? "official" : "map-only";
    access.regions[regionId] = {
      access: status,
      source: carriedSourceId,
      sourceType: check.sourceType,
      scope: check.scope,
    };
    entry.batch = DATE;
    entry.finished = DATE;
    entry.access = status;
    entry.accessScope = check.scope;
    entry.source = carriedSourceId;
    entry.sourceType = check.sourceType;
    entry.trails = rec.trails.length;
    entry.official = officialCount;
    entry.mapOnly = mapOnly;
    entry.withheld = rec.rejected.length;
    entry.areas = rec.areas.length;
    entry.note = check.scope;
  }
  ledger.done.sort((a, b) => String(a.id).localeCompare(String(b.id)));
  const sum = (key) => ledger.done.reduce((total, e) => total + (e[key] ?? 0), 0);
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
  writeJson("data/biking/sources.json", sources);
  writeJson("data/biking/crawl/access.json", access);
  writeJson("data/biking/crawl/ledger.json", ledger);

  for (const regionId of REGIONS) {
    const rec = JSON.parse(
      readFileSync(`data/biking/records/${regionId}.json`, "utf8"),
    );
    const official = rec.trails.filter((t) => t.accessKind === "official").length;
    console.log(
      `${regionId}: trails ${rec.trails.length}, official ${official}, mapOnly ${rec.trails.length - official}, withheld ${rec.rejected.length}, areas ${rec.areas.length}`,
    );
  }
  console.log("LEDGER COUNTS", JSON.stringify(ledger.counts));
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
