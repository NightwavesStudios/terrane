#!/usr/bin/env node
/**
 * Official-first checks and official harvest for the fifth 15-region queue
 * batch (2026-12-16). Lipas (Finland), Land Tirol (Austria), LDBV Bayern,
 * Sépaq (Quebec) and Forestry England supply named official MTB route lines;
 * the other regions record their official-source check and keep the
 * OpenStreetMap map fallback. In regions with an official source, map-only
 * fill is withheld so the region publishes official trails only.
 */
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import path from "node:path";

const DATE = "2026-12-16";
const queue = JSON.parse(readFileSync("data/biking/crawl/queue.json", "utf8"));
const sources = JSON.parse(readFileSync("data/biking/sources.json", "utf8"));
const access = JSON.parse(readFileSync("data/biking/crawl/access.json", "utf8"));
const ledger = JSON.parse(readFileSync("data/biking/crawl/ledger.json", "utf8"));
const regionMeta = new Map(queue.regions.map((r) => [r.id, r]));

const REGIONS = [
  "finland",
  "austria",
  "bayern",
  "sudeste",
  "ukraine",
  "java",
  "nordrhein-westfalen",
  "ontario",
  "sweden",
  "quebec",
  "british-columbia",
  "us-california",
  "nunavut",
  "england",
  "ashmore-cartier",
];

const OFFICIAL_SOURCES = {
  "fi-lipas-mtb": {
    name: "Lipas — valtakunnallinen liikuntapaikkatietojärjestelmä, Maastopyöräilyreitit (type 4411)",
    url: "https://www.jyu.fi/fi/liikunta/yhteistyo/lipas-liikunnan-paikkatietojarjestelma/avoimet-rajapinnat-ja-ladattavat-lipas-aineistot",
    tier: 3,
    licence: "CC-BY-4.0",
    licenceUrl: "https://creativecommons.org/licenses/by/4.0/",
    attribution: "Lipas / University of Jyväskylä",
    retrieved: DATE,
    reusable: true,
    note: "Lipas national sports and outdoor-route register (University of Jyväskylä; feeds Metsähallitus Luontoon.fi), route type 4411 Maastopyöräilyreitit; active named routes with WGS84 LineString geometry from api.lipas.fi/v2/sports-sites?type-codes=4411. Retrieved 2026-12-16.",
  },
  "at-tirol-radrouten": {
    name: "Land Tirol / TIRIS — Radrouten Tirol (Mountainbikestrecken und Single Trails)",
    url: "https://data-tiris.opendata.arcgis.com/datasets/tiris::radrouten-tirol",
    tier: 3,
    licence: "CC0-1.0",
    licenceUrl: "https://creativecommons.org/publicdomain/zero/1.0/",
    attribution: "Land Tirol / TIRIS",
    retrieved: DATE,
    reusable: true,
    note: "TIRIS OGD feature service Radrouten_Tirol, open MTB routes (Mountainbikestrecke and Single Trail) with route number, name and line geometry; CC0 metadata on ArcGIS hub item. Retrieved 2026-12-16.",
  },
  "de-by-ldbv-mountainbikewege": {
    name: "Bayerische Vermessungsverwaltung (LDBV) — OpenData Freizeitwege: Mountainbikewege",
    url: "https://geodaten.bayern.de/opengeodata",
    tier: 3,
    licence: "CC-BY-4.0",
    licenceUrl: "https://creativecommons.org/licenses/by/4.0/",
    attribution: "Datenquelle: Bayerische Vermessungsverwaltung – geodaten.bayern.de",
    retrieved: DATE,
    reusable: true,
    note: "LDBV OpenData Freizeitwege Mountainbikewege shapefile (ETRS89 UTM32N), named signposted MTB routes with ID, region and line geometry; CC BY 4.0. Retrieved 2026-12-16.",
  },
  "ca-qc-sepaq-sentiers": {
    name: "Société des établissements de plein air du Québec (Sépaq) — Sentiers estivaux",
    url: "https://www.donneesquebec.ca/recherche/dataset/sentiers-estivaux",
    tier: 3,
    licence: "CC-BY-4.0",
    licenceUrl: "https://www.donneesquebec.ca/licence/#cc-by",
    attribution: "Sépaq / Données Québec",
    retrieved: DATE,
    reusable: true,
    note: "Sépaq Sentiers estivaux GeoJSON (EPSG:32198, converted to WGS84), filtered to Usager Vélo de montagne; named trails in Sépaq parks with line geometry under CC BY 4.0. Retrieved 2026-12-16.",
  },
  "uk-en-forestry-england-routes": {
    name: "Forestry England — Recreation Routes",
    url: "https://www.data.gov.uk/dataset/forestry-england-recreation-routes",
    tier: 3,
    licence: "OGL-UK-3.0",
    licenceUrl: "https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/",
    attribution: "© Forestry Commission / Forestry England",
    retrieved: DATE,
    reusable: true,
    note: "Forestry England Recreation Routes FeatureServer, filtered to Cycling route types Mountain Bike, Downhill and Cross Country with Official status; named routes with line geometry under Open Government Licence v3.0. Retrieved 2026-12-16.",
  },
};

const CHECKS = {
  sudeste: {
    sourceId: "br-sudeste-mma-semil-mtb",
    name: "MMA RedeTrilhas / São Paulo SEMIL Guia de Áreas Protegidas / municipal open data",
    url: "https://dados.mma.gov.br/dataset/trilhas-integrantes-da-rede-nacional-de-trilhas-de-longo-curso-e-conectividade-redetrilhas",
    sourceType: "federal RedeTrilhas CSV attributes only; São Paulo protected-area MTB pages HTML only; municipal GPX layers lack an open licence",
    reason: "no reusable MTB route-line feed: MMA RedeTrilhas is a CSV of attributes without geometry, São Paulo's named MTB trail pages have no GPX/GeoJSON or licence, and municipal trail layers lack an open licence, so mapped trails stay map-only.",
  },
  ukraine: {
    sourceId: "ua-data-gov-kyiv-zakarpattia",
    name: "data.gov.ua / Kyiv city bicycleNetwork / Zakarpattia tourism register",
    url: "https://data.gov.ua/dataset/1ed86587-43c0-4a82-baa2-e0aa7b90cd71",
    sourceType: "Kyiv open GeoJSON covers urban cycling lanes; state tourism lists road itineraries; Zakarpattia register is PDF/HTML without geometry",
    reason: "no MTB route-line feed: open data cover urban cycling lanes, state tourism lists road itineraries and the Zakarpattia register is a PDF without route geometry or MTB designation, so mapped trails stay map-only.",
  },
  java: {
    sourceId: "id-java-open-data-klhk-jakarta",
    name: "data.go.id / KLHK EGIS / Satudata Jakarta",
    url: "https://egis.kemenlh.go.id/",
    sourceType: "national and Jakarta open data are tabular or point data; park agencies publish hiking PDFs and points without an MTB route layer",
    reason: "no accessible MTB route-line feed: national and Jakarta open data are tabular or point data, and park agencies publish hiking PDFs and points without an MTB route layer, so mapped trails stay map-only.",
  },
  "nordrhein-westfalen": {
    sourceId: "de-nrw-tfis-radnetz",
    name: "TFIS NRW / Radnetz NRW / Wald und Holz NRW",
    url: "https://ogc-api.nrw.de/tfis/v1/collections",
    sourceType: "TFIS NRW has no Radwege or MTB collection; Radnetz NRW covers general signed cycle routes; MTB signage is regional and not in a state dataset",
    reason: "no MTB-specific route-line feed: TFIS NRW has no Radwege or MTB collection and Radnetz NRW is a signed general cycle network, while MTB trails are regionally signed and not in a state dataset, so mapped trails stay map-only.",
  },
  ontario: {
    sourceId: "ca-on-lio-otn",
    name: "Land Information Ontario — Ontario Trail Network (OTN) Segment",
    url: "https://geohub.lio.gov.on.ca/datasets/mnrf::ontario-trail-network-otn-segment",
    sourceType: "Ontario Trail Network line layer with PERMITTED_USES Cycling or multi-use only; no mountain-bike designation",
    reason: "no MTB-specific feed harvested: LIO OTN Segment records Cycling or multi-use only without a mountain-bike designation and mixes rail and road trails, so mapped trails stay map-only.",
  },
  sweden: {
    sourceId: "se-naturvardsverket-leder",
    name: "Naturvårdsverket — Leder och friluftsanordningar",
    url: "https://geodata.naturvardsverket.se/leder_friluftsliv/wfs?",
    sourceType: "Naturvårdsverket CC0 trail data models generic Cykelled and Vandringsled in protected areas; no mountain-bike class",
    reason: "no MTB-specific feed harvested: Naturvårdsverket open data model generic Cykelled and Vandringsled inside protected areas without a mountain-bike class or complete national coverage, so mapped trails stay map-only.",
  },
  "british-columbia": {
    sourceId: "ca-bc-rstbc-trails",
    name: "Recreation Sites and Trails BC / DataBC — Recreational Trails",
    url: "https://catalogue.data.gov.bc.ca/dataset/recreation-sites-and-trails-rstbc-recreational-trails",
    sourceType: "MTB-attributed Recreation Trails Subset is Access Only and not downloadable; open FTEN Recreation Line has no route name or MTB activity",
    reason: "no reusable MTB route-line feed: the only BC layer with mountain-bike activity (Recreation Trails Subset, 173 MTB lines) is Access Only and not downloadable, while the open FTEN Recreation Line has no route name or MTB activity, so mapped trails stay map-only.",
  },
  "us-california": {
    sourceId: "us-ca-parks-usfs-trails",
    name: "California State Parks Recreational Routes / USDA Forest Service National Forest System Trails",
    url: "https://gis.data.cnra.ca.gov/datasets/csparks::recreational-routes-1",
    sourceType: "California State Parks routes mark Hike and Bike or multi-use without an MTB designation; CC0 USFS trail layer has bicycle management fields but no MTB-specific route type",
    reason: "no MTB-specific feed harvested: California State Parks routes mark Hike and Bike or multi-use without an MTB designation, and the CC0 USFS trail layer has bicycle management fields but no MTB-specific route type or consistent statewide attributes, so mapped trails stay map-only.",
  },
  nunavut: {
    sourceId: "ca-nu-parks-canada-trails",
    name: "Parks Canada — Trails APCA / Nunavut Parks",
    url: "https://open.canada.ca/data/en/dataset/64a90e8d-5bc0-4027-8645-b5881b4068d4",
    sourceType: "Parks Canada Trails APCA has zero biking trails in Nunavut; Nunavut Parks publishes PDF park maps without route geometry",
    reason: "no MTB route-line feed: Parks Canada Trails APCA has zero biking trails in Nunavut and Nunavut Parks publishes PDF park maps without route geometry, so mapped trails stay map-only.",
  },
  "ashmore-cartier": {
    sourceId: "au-ashmore-cartier-parks",
    name: "Parks Australia — Ashmore Reef and Cartier Island Marine Parks",
    url: "https://australianmarineparks.gov.au/parks/north-west-marine-parks-network/ashmore-reef-marine-park",
    sourceType: "uninhabited coral cays managed as marine park zones; no roads, trails or cycling access",
    reason: "no trail or MTB source: the territory is uninhabited coral cays with marine-park zones and no roads, trails or cycling access; no map trails were found.",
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

function geomSegments(geom) {
  if (!geom) return [];
  if (geom.type === "LineString") return [geom.coordinates ?? []];
  if (geom.type === "MultiLineString") return geom.coordinates ?? [];
  return [];
}

function readFeed(file) {
  return JSON.parse(readFileSync(file, "utf8"));
}

function harvestLipas() {
  const items = readFeed("/tmp/lipas_4411_all.json");
  const active = items.filter((it) => it.status === "active");
  console.log(`finland Lipas type 4411 items ${items.length}, active ${active.length}`);
  return {
    page: OFFICIAL_SOURCES["fi-lipas-mtb"].url,
    routes: active.map((it) => {
      const features = it.location?.geometries?.features ?? [];
      return {
        name: it.name,
        segments: features.flatMap((f) => geomSegments(f.geometry)),
        props: {
          lipasId: it.lipasId ?? it["lipas-id"],
          typeCode: it.type?.["type-code"],
          status: it.status,
          routeLengthKm: it.properties?.["route-length-km"],
          surface: it.properties?.["surface-material-info"],
          freeUse: it.properties?.["free-use?"],
          www: it.www,
        },
      };
    }),
  };
}

function harvestTirol() {
  const j = readFeed("/tmp/tirol_mtb.geojson");
  const features = (j.features ?? []).filter(
    (f) => f.properties?.STATUS === "offen",
  );
  const groups = new Map();
  for (const f of features) {
    const p = f.properties ?? {};
    const key = String(p.ROUTENNUMMER ?? p.ROUTENNAME ?? "");
    if (!key) continue;
    if (!groups.has(key)) {
      groups.set(key, { name: p.ROUTENNAME, segments: [], props: { ...p } });
    }
    groups.get(key).segments.push(...geomSegments(f.geometry));
  }
  console.log(`austria Tirol MTB features ${j.features?.length ?? 0}, open ${features.length}, routes ${groups.size}`);
  return {
    page: OFFICIAL_SOURCES["at-tirol-radrouten"].url,
    routes: [...groups.values()].map((g) => ({
      name: g.name,
      segments: g.segments,
      props: {
        number: g.props.ROUTENNUMMER,
        type: g.props.ROUTEN_TYP,
        status: g.props.STATUS,
        difficulty: g.props.ROUTEN_SCHWIERIGKEIT,
        start: g.props.ROUTENSTART,
        end: g.props.ROUTENZIEL,
        climbM: g.props.HM_BERGAUF,
        lengthKm: g.props.LAENGE_KM,
      },
    })),
  };
}

function harvestBayern() {
  const routes = readFeed("/tmp/bayern_mtb.json");
  console.log(`bayern LDBV Mountainbikewege groups ${routes.length}`);
  return {
    page: OFFICIAL_SOURCES["de-by-ldbv-mountainbikewege"].url,
    routes: routes.map((r) => ({
      name: r.name,
      segments: r.segments,
      props: r.props,
    })),
  };
}

function harvestQuebec() {
  const routes = readFeed("/tmp/qc_mtb.json");
  console.log(`quebec Sépaq Sentiers estivaux MTB routes ${routes.length}`);
  return {
    page: OFFICIAL_SOURCES["ca-qc-sepaq-sentiers"].url,
    routes: routes.map((r) => ({
      name: r.name,
      segments: r.segments,
      props: r.props,
    })),
  };
}

function harvestEngland() {
  const j = readFeed("/tmp/fe_cycling.geojson");
  const features = (j.features ?? []).filter((f) => {
    const p = f.properties ?? {};
    if (!f.geometry) return false;
    if (!String(p.status ?? "").includes("Official")) return false;
    if (!["Mountain Bike", "Downhill", "Cross Country"].includes(p.route_type)) return false;
    const n = String(p.asset_name ?? "").trim();
    return n.length >= 2 && /[A-Za-z]/.test(n) && !/^unknown$/i.test(n);
  });
  const groups = new Map();
  for (const f of features) {
    const p = f.properties ?? {};
    const name = String(p.asset_name ?? "").trim();
    const key = `${p.cots_district_id}|${name}|${p.route_type}`;
    if (!groups.has(key)) {
      groups.set(key, {
        name,
        district: p.cots_district_id,
        routeType: p.route_type,
        grade: p.route_grade,
        status: p.status,
        segments: [],
      });
    }
    groups.get(key).segments.push(...geomSegments(f.geometry));
  }
  const nameCounts = new Map();
  for (const g of groups.values()) nameCounts.set(nameKey(g.name), (nameCounts.get(nameKey(g.name)) ?? 0) + 1);
  const routes = [...groups.values()].map((g) => ({
    name:
      nameCounts.get(nameKey(g.name)) > 1
        ? `${g.name} (${g.district})`
        : g.name,
    segments: g.segments,
    props: {
      routeType: g.routeType,
      grade: g.grade,
      status: g.status,
      district: g.district,
    },
  }));
  console.log(`england Forestry England cycling features ${j.features?.length ?? 0}, official named ${features.length}, routes ${routes.length}`);
  return { page: OFFICIAL_SOURCES["uk-en-forestry-england-routes"].url, routes };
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
        existing.parentArea = area.name;
        existing.parentAreaId = area.id;
        existing.sourceId = sourceId;
        existing.sourceLine = `Source: ${sourceObj.name} — ${sourceObj.url} (retrieved ${DATE}). Map geometry remains OpenStreetMap.`;
        existing.licenceLine = `Map geometry licence: ODbL-1.0 — https://www.openstreetmap.org/copyright. Access source licence: ${sourceObj.licence} — ${sourceObj.licenceUrl}. ${sourceObj.attribution}.`;
        upgraded += 1;
      } else {
        rejected.push({ name, reason: "duplicate official route name" });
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
  let withheldMapOnly = 0;
  if (rec.trails.some((t) => t.accessKind === "official")) {
    const mapOnly = rec.trails.filter((t) => t.accessKind !== "official");
    for (const t of mapOnly) {
      rec.rejected.push({
        name: t.name,
        reason: "OpenStreetMap map-only trail withheld because the region has an official source",
      });
      delete geo.lines[t.id];
    }
    withheldMapOnly = mapOnly.length;
    rec.trails = rec.trails.filter((t) => t.accessKind === "official");
    rec.areas = rec.areas.filter(
      (a) => a.id === area.id || rec.trails.some((t) => t.parentAreaId === a.id),
    );
  }
  for (const a of rec.areas) {
    a.trails = rec.trails.filter((t) => t.parentAreaId === a.id).length;
  }
  rec.generated = DATE;
  const note = `Official harvest: ${result.routes.length} routes from ${sourceObj.name} (${added} added, ${upgraded} mapped trails upgraded official); ${withheldMapOnly} OpenStreetMap map-only trails withheld so the region has no map fill.`;
  if (!rec.method.includes(note)) rec.method = `${rec.method} ${note}`;
  writeJson(recFile, rec);
  writeJson(geoFile, geo);
  const official = rec.trails.filter((t) => t.accessKind === "official").length;
  console.log(
    `${regionId}/${sourceId}: routes ${result.routes.length}, added ${added}, upgraded ${upgraded}, rejected ${rejected.length}, map-only withheld ${withheldMapOnly}, total ${rec.trails.length}, official ${official}`,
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
      rec.areas = rec.areas.filter(
        (a) => a.accessKind === "official" || rec.trails.some((t) => t.parentAreaId === a.id),
      );
      const note = `Overlap filter: ${dropped} published trails duplicate an existing region record at the same name and point; they stay in the audit list and are not published twice.`;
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

const OFFICIAL_LEDGER = {
  finland: {
    sourceId: "fi-lipas-mtb",
    sourceType: "official Lipas national outdoor-route register (type 4411 Maastopyöräilyreitit); no OpenStreetMap map fill",
    scope: (official) =>
      `Official Lipas type 4411 active MTB routes cover ${official} published trails; all map-only fill was withheld because the region has an official source.`,
  },
  austria: {
    sourceId: "at-tirol-radrouten",
    sourceType: "official Land Tirol / TIRIS Radrouten Tirol MTB routes and Single Trails (Tirol coverage); no OpenStreetMap map fill",
    scope: (official) =>
      `Official Land Tirol / TIRIS open MTB routes and Single Trails cover ${official} published trails in Tirol; all map-only fill was withheld because the region has an official source.`,
  },
  bayern: {
    sourceId: "de-by-ldbv-mountainbikewege",
    sourceType: "official LDBV OpenData Freizeitwege Mountainbikewege; no OpenStreetMap map fill",
    scope: (official) =>
      `Official LDBV Mountainbikewege cover ${official} published trails; all map-only fill was withheld because the region has an official source.`,
  },
  quebec: {
    sourceId: "ca-qc-sepaq-sentiers",
    sourceType: "official Sépaq Sentiers estivaux MTB trails (Sépaq park coverage); no OpenStreetMap map fill",
    scope: (official) =>
      `Official Sépaq Sentiers estivaux trails cover ${official} published trails in Sépaq parks; all map-only fill was withheld because the region has an official source.`,
  },
  england: {
    sourceId: "uk-en-forestry-england-routes",
    sourceType: "official Forestry England Recreation Routes (Mountain Bike, Downhill, Cross Country; Official status); no OpenStreetMap map fill",
    scope: (official) =>
      `Official Forestry England Recreation Routes cover ${official} published trails; all map-only fill was withheld because the region has an official source.`,
  },
};

function main() {
  /* Ashmore and Cartier has a 22 KB Geofabrik extract, below the crawler's 1 MB
     minimum. The collector read it directly and found no trails; record that
     empty worksheet as done instead of a failed region. */
  if (
    ledger.failed.some((e) => e.id === "ashmore-cartier") &&
    !ledger.done.some((e) => e.id === "ashmore-cartier")
  ) {
    ledger.failed = ledger.failed.filter((e) => e.id !== "ashmore-cartier");
    ledger.done.push({
      id: "ashmore-cartier",
      region: "Ashmore and Cartier Islands",
      country: "Australia",
      batch: DATE,
      finished: DATE,
    });
  }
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

  const lipas = harvestLipas();
  mergeSpec(
    {
      regionId: "finland",
      sourceId: "fi-lipas-mtb",
      areaId: "finland-lipas-mtb",
      areaName: "Lipas official MTB routes (type 4411)",
      areaStatusBasis:
        "Lipas, Finland's national sports and outdoor-route register, publishes active Maastopyöräilyreitit routes with lines for Luontoon.fi.",
      accessNote:
        "Official Finnish mountain-bike route from the Lipas national outdoor-route register (type 4411). Follow route signs, land rules and seasonal closures.",
      statusBasis: (r) =>
        `Lipas lists this as an active Maastopyöräilyreitit route (type 4411${r.props?.surface ? `, ${r.props.surface}` : ""}).`,
      summaryExtra: (r) =>
        r.props?.routeLengthKm ? `Lipas reports ${r.props.routeLengthKm} km` : "Lipas MTB route",
    },
    lipas,
    OFFICIAL_SOURCES["fi-lipas-mtb"],
  );

  const tirol = harvestTirol();
  mergeSpec(
    {
      regionId: "austria",
      sourceId: "at-tirol-radrouten",
      areaId: "austria-tirol-radrouten",
      areaName: "Land Tirol official MTB routes (Radrouten Tirol)",
      areaStatusBasis:
        "Land Tirol / TIRIS publishes Radrouten Tirol as open government data with Mountainbikestrecken and Single Trails under CC0.",
      accessNote:
        "Official Tirol mountain-bike route from Land Tirol / TIRIS Radrouten Tirol. Follow signs, land rules and closures.",
      statusBasis: (r) =>
        `Land Tirol Radrouten Tirol lists this as an open ${r.props?.type || "MTB"} route${r.props?.number ? ` no. ${r.props.number}` : ""}${r.props?.difficulty ? `, difficulty ${r.props.difficulty}` : ""}.`,
      summaryExtra: (r) =>
        `Tirol ${r.props?.type || "MTB"} route${r.props?.difficulty ? `, ${r.props.difficulty}` : ""}`,
      difficulty: (r) =>
        r.props?.difficulty
          ? { system: "official", value: `Tirol MTB ${r.props.difficulty}` }
          : null,
    },
    tirol,
    OFFICIAL_SOURCES["at-tirol-radrouten"],
  );

  const bayern = harvestBayern();
  mergeSpec(
    {
      regionId: "bayern",
      sourceId: "de-by-ldbv-mountainbikewege",
      areaId: "bayern-ldbv-mountainbikewege",
      areaName: "LDBV official Mountainbikewege",
      areaStatusBasis:
        "Bayerische Vermessungsverwaltung publishes Mountainbikewege as OpenData Freizeitwege under CC BY 4.0.",
      accessNote:
        "Official Bavarian Mountainbikeweg from the Bayerische Vermessungsverwaltung OpenData Freizeitwege layer. Follow signs, land rules and closures.",
      statusBasis: (r) =>
        `Bayerische Vermessungsverwaltung Mountainbikewege lists this route${r.props?.id ? ` (ID ${r.props.id})` : ""}${r.props?.region ? ` in ${r.props.region}` : ""}.`,
      summaryExtra: (r) =>
        r.props?.region ? `LDBV route, ${r.props.region}` : "LDBV route",
    },
    bayern,
    OFFICIAL_SOURCES["de-by-ldbv-mountainbikewege"],
  );

  const quebec = harvestQuebec();
  mergeSpec(
    {
      regionId: "quebec",
      sourceId: "ca-qc-sepaq-sentiers",
      areaId: "quebec-sepaq-mtb",
      areaName: "Sépaq official mountain-bike trails",
      areaStatusBasis:
        "Sépaq publishes Sentiers estivaux on Données Québec under CC BY 4.0 with Usager Vélo de montagne.",
      accessNote:
        "Official Sépaq summer trail open to mountain bikes (Usager Vélo de montagne). Follow park signs, land rules and closures.",
      statusBasis: (r) =>
        `Sépaq Sentiers estivaux lists Usager Vélo de montagne${r.props?.park ? ` in ${r.props.park}` : ""}${r.props?.difficulty ? `, difficulty ${r.props.difficulty}` : ""}.`,
      summaryExtra: (r) =>
        r.props?.park ? `Sépaq ${r.props.park}${r.props.difficulty ? `, ${r.props.difficulty}` : ""}` : "Sépaq trail",
      difficulty: (r) =>
        r.props?.difficulty
          ? { system: "official", value: `Sépaq ${r.props.difficulty}` }
          : null,
    },
    quebec,
    OFFICIAL_SOURCES["ca-qc-sepaq-sentiers"],
  );

  const england = harvestEngland();
  mergeSpec(
    {
      regionId: "england",
      sourceId: "uk-en-forestry-england-routes",
      areaId: "england-forestry-england-mtb",
      areaName: "Forestry England official MTB routes",
      areaStatusBasis:
        "Forestry England publishes Recreation Routes under the Open Government Licence v3.0, including Mountain Bike, Downhill and Cross Country cycling routes.",
      accessNote:
        "Official Forestry England cycling route (Mountain Bike, Downhill or Cross Country). Follow forest signs, land rules and closures.",
      statusBasis: (r) =>
        `Forestry England lists this as a ${r.props?.status || "Official"} ${r.props?.routeType || "cycling"} route${r.props?.district ? ` in ${r.props.district}` : ""}${r.props?.grade ? `, grade ${r.props.grade}` : ""}.`,
      summaryExtra: (r) =>
        `Forestry England ${r.props?.routeType || "cycling"} route${r.props?.grade ? `, ${r.props.grade}` : ""}`,
      difficulty: (r) =>
        r.props?.grade && r.props.grade !== "Forest Road or Similar"
          ? { system: "official", value: `Forestry England ${r.props.grade}` }
          : null,
    },
    england,
    OFFICIAL_SOURCES["uk-en-forestry-england-routes"],
  );

  overlapFilter();

  for (const regionId of REGIONS) {
    const rec = JSON.parse(
      readFileSync(`data/biking/records/${regionId}.json`, "utf8"),
    );
    const officialCount = rec.trails.filter((t) => t.accessKind === "official").length;
    const mapOnly = rec.trails.length - officialCount;
    const entry = ledger.done.find((e) => e.id === regionId);
    if (!entry) throw new Error(`ledger has no done entry for ${regionId}`);
    let carriedSourceId = null;
    let check;
    if (OFFICIAL_LEDGER[regionId]) {
      carriedSourceId = OFFICIAL_LEDGER[regionId].sourceId;
      check = {
        sourceType: OFFICIAL_LEDGER[regionId].sourceType,
        scope: OFFICIAL_LEDGER[regionId].scope(officialCount),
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

main();
