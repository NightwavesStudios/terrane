#!/usr/bin/env node
/**
 * Official-first checks and harvest for the ninth queue batch:
 * the last 29 queued regions (10 French regions, 19 islands and territories).
 * Three open official VTT feeds pass the checks:
 * Loire-Atlantique PDIPR (Pays de la Loire), Nice Côte d'Azur VTT sentiers
 * (Provence-Alpes-Côte d'Azur) and Isère PDESI VTT (Rhône-Alpes). Those three
 * regions withhold all OSM map-only fill. The other 26 regions record their
 * official-source check and keep the OpenStreetMap map fallback.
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
  "martinique",
  "mayotte",
  "midi-pyrenees",
  "nord-pas-de-calais",
  "pays-de-la-loire",
  "picardie",
  "poitou-charentes",
  "provence-alpes-cote-d-azur",
  "reunion",
  "rhone-alpes",
  "french-southern-and-antarctic-lands-tf",
  "grenada-gd",
  "guam-gu",
  "guernsey-gg",
  "isle-of-man-im",
  "jersey-je",
  "kosovo-xk",
  "montserrat-ms",
  "northern-mariana-islands-mp",
  "saint-barthelemy-bl",
  "saint-kitts-and-nevis-kn",
  "saint-lucia-lc",
  "saint-martin-mf",
  "saint-pierre-and-miquelon-pm",
  "saint-vincent-and-the-grenadines-vc",
  "sint-maarten-sx",
  "south-georgia-and-the-islands-gs",
  "trinidad-and-tobago-tt",
  "turks-and-caicos-islands-tc",
];

const OFFICIAL_SOURCES = {
  "fr-pays-de-la-loire-lo44-pdipr-vtt": {
    name: "Département de Loire-Atlantique — PDIPR itinéraires de promenade et de randonnée (VTT routes)",
    url: "https://data.loire-atlantique.fr/explore/dataset/224400028_itineraires-de-promenade-et-de-randonnee-en-loire-atlantique-pdipr/",
    tier: 3,
    licence: "LOV2",
    licenceUrl: "https://www.etalab.gouv.fr/wp-content/uploads/2017/04/ETALAB-Licence-Ouverte-v2.0.pdf",
    attribution: "Département de Loire-Atlantique / data.loire-atlantique.fr",
    retrieved: DATE,
    reusable: true,
    note: "Loire-Atlantique PDIPR Opendatasoft GeoJSON records filtered to usag_vtt=1, 242 named PDIPR itineraries with line geometry, Licence Ouverte 2.0. Retrieved 2026-12-17.",
  },
  "fr-paca-nice-vtt": {
    name: "Métropole Nice Côte d'Azur — Cartographie des sentiers VTT des communes de la métropole",
    url: "https://opendata.nicecotedazur.org/data/fr/dataset/cartographie-des-sentiers-vtt-des-communes-de-la-metropole",
    tier: 3,
    licence: "LOV2",
    licenceUrl: "https://www.etalab.gouv.fr/licence-ouverte-open-licence/",
    attribution: "Métropole Nice Côte d'Azur / Open Data Nice Côte d'Azur",
    retrieved: DATE,
    reusable: true,
    note: "Nice Côte d'Azur VTT sentiers GeoJSON WGS84, 30 named VTT sentiers with line geometry, distance, difficulty, commune and FFC number, Licence Ouverte. Retrieved 2026-12-17.",
  },
  "fr-rhone-alpes-isere-pdesi-vtt": {
    name: "Département de l'Isère — PDESI VTT",
    url: "https://opendata.isere.fr/explore/dataset/pdesi_vtt/",
    tier: 3,
    licence: "LOV2",
    licenceUrl: "https://www.etalab.gouv.fr/wp-content/uploads/2017/04/ETALAB-Licence-Ouverte-v2.0.pdf",
    attribution: "Département de l'Isère / opendata.isere.fr",
    retrieved: DATE,
    reusable: true,
    note: "Isère PDESI VTT Opendatasoft GeoJSON, four named VTT routes at Besse with line geometry and listed distances 8, 14.2, 6.3 and 16.4 km, Licence Ouverte 2.0. Retrieved 2026-12-17.",
  },
};

const CHECKS = {
  "martinique": {
    sourceId: "fr-martinique-ctm-ffc",
    name: "CTM RIGMA / Martinique Tourisme / FFC Sites VTT Martinique",
    url: "https://ctm-geodata-sigmactm972.hub.arcgis.com/search?q=VTT",
    sourceType: "CTM RIGMA ArcGIS Hub search returns no VTT dataset; official material is walking-trail maps and tourism prose",
    reason: "no MTB route-line feed: CTM RIGMA has no VTT dataset and official material is walking-trail maps and tourism prose without an open VTT line layer",
  },
  "mayotte": {
    sourceId: "fr-mayotte-tourisme-ffc",
    name: "Mayotte Tourisme / FFC Sites VTT Mayotte",
    url: "https://www.mayotte-tourisme.com/",
    sourceType: "tourism development schema describes VTT as confidential and unstructured; no VTT open layer or FFC VTT site",
    reason: "no MTB route-line feed: the official tourism schema describes VTT as confidential and unstructured, and there is no FFC VTT site or open VTT line dataset",
  },
  "midi-pyrenees": {
    sourceId: "fr-midi-pyrenees-occitanie-ffc",
    name: "FFC Sites VTT Occitanie / Tourisme Occitanie / Tarn Pleine Nature Geotrek",
    url: "https://sitesvtt.ffc.fr/localisation/occitanie",
    sourceType: "named VTT routes exist as per-route GPX on FFC and Tarn Geotrek, but FFC terms bar reproduction and no open-licence bulk VTT layer was found",
    reason: "no open-licence MTB route-line feed: FFC pages list named VTT routes with per-route GPX but their terms bar reproduction, and Tarn Geotrek offers per-route GPX without an open bulk VTT layer",
  },
  "nord-pas-de-calais": {
    sourceId: "fr-nord-pas-de-calais-hauts-de-france",
    name: "FFC Sites VTT Hauts-de-France / Hauts-de-France open data / Pas-de-Calais PDIPR",
    url: "https://sitesvtt.ffc.fr/localisation/hauts-de-france",
    sourceType: "open layers cover véloroutes, voies vertes or mixed PDIPR walking/ride routes, not named VTT circuit lines; FFC routes are per-route GPX without open licence",
    reason: "no MTB-specific open route-line feed: open layers cover véloroutes, voies vertes or mixed PDIPR routes rather than named VTT circuits, and FFC routes are per-route GPX without an open licence",
  },
  "picardie": {
    sourceId: "fr-picardie-oise-somme-aisne",
    name: "Oise open data / Somme and Aisne tourism / FFC VTT Hauts-de-France",
    url: "https://sitesvtt.ffc.fr/localisation/hauts-de-france",
    sourceType: "PDIPR is not published as open data in Oise or Somme; Aisne VTT circuits are per-page GPX without a licence",
    reason: "no usable open MTB route-line feed: Oise and Somme PDIPR layers are not open data, and Aisne VTT circuits are per-page GPX without an open licence",
  },
  "poitou-charentes": {
    sourceId: "fr-poitou-charentes-pigma-charente-vtt",
    name: "PIGMA Tour Charente VTT Secteurs / Département de la Charente sportsdenature16",
    url: "https://www.pigma.org/portail/fr/jeux-de-donnees/tour-charente-vtt---etapes/info",
    sourceType: "PIGMA metadata marks an open licence but anonymous WFS returns 401 and the download returns 403, so no public machine-readable lines are available; the département GPX zip has no stated open licence",
    reason: "no usable open MTB route-line feed: the PIGMA Tour Charente VTT dataset is view-only (WFS 401, download 403) and the département GPX archive has no stated open licence",
  },
  "reunion": {
    sourceId: "fr-reunion-onf-region",
    name: "ONF Réunion VTT networks / Région Réunion open data",
    url: "https://www.onf.fr/vivre-la-foret/+/16b8::pistes-vtt-et-vttae-au-volcan-la-reunion.html",
    sourceType: "ONF named VTT circuits have per-page GPX without a reuse licence; the regional open-data layer has only one VTT record",
    reason: "no reusable MTB route-line feed: ONF publishes named VTT circuits only as per-page GPX without a reuse licence, and the regional open-data layer has only one VTT record",
  },
  "french-southern-and-antarctic-lands-tf": {
    sourceId: "tf-taaf-no-trails",
    name: "Terres australes et antarctiques françaises (TAAF)",
    url: "https://www.taaf.fr/",
    sourceType: "no permanent population; access strictly controlled; no recreational trail or MTB data published",
    reason: "no trail or MTB source: the TAAF has no permanent population, access is strictly controlled, and no recreational trail or MTB data is published",
  },
  "grenada-gd": {
    sourceId: "gd-grenada-tourism-no-mtb",
    name: "Grenada Tourism Authority — Grand Etang",
    url: "https://www.puregrenada.com/grand-etang-national-park-forest-reserve",
    sourceType: "official tourism lists Grand Etang hiking trails only; no named MTB geometry or open feed",
    reason: "no MTB route-line feed: official tourism lists Grand Etang hiking trails only and publishes no named MTB geometry or open feed",
  },
  "guam-gu": {
    sourceId: "gu-bsp-gis-no-mtb",
    name: "Guam Bureau of Statistics and Plans GIS",
    url: "https://bsp.guam.gov/gis",
    sourceType: "GovGuam GIS layers cover roads, parcels, environment and hazards; no trail or MTB route-line layer",
    reason: "no MTB route-line feed: GovGuam GIS layers cover roads, parcels, environment and hazards and publish no trail or MTB route layer",
  },
  "guernsey-gg": {
    sourceId: "gg-states-cycling-no-mtb",
    name: "States of Guernsey Walking & Cycling",
    url: "https://www.gov.gg/cycling",
    sourceType: "official material is quiet-lane and cycle-touring leaflets and an app; no MTB trail geometry or open feed",
    reason: "no MTB route-line feed: official material is quiet-lane and cycle-touring leaflets and an app, with no MTB trail geometry or open feed",
  },
  "isle-of-man-im": {
    sourceId: "im-manngis-no-mtb",
    name: "Isle of Man Government MannGIS Open Data",
    url: "https://opendata-manngis.opendata.arcgis.com/",
    sourceType: "open catalogue exposes a WalkingRoutes dataset, not MTB; official MTB maps are copyright PDFs",
    reason: "no MTB route-line feed: the MannGIS open catalogue exposes WalkingRoutes rather than MTB routes, and official MTB maps are copyright PDFs",
  },
  "jersey-je": {
    sourceId: "je-gov-je-cycling-no-mtb",
    name: "Government of Jersey cycling routes",
    url: "https://www.gov.je/Environment/ClimateEmergency/TacklingTransport/CyclingWalking/pages/cyclingroutesandjourneyplanning.aspx",
    sourceType: "official maps cover the signed cycle network and countryside access, not named MTB routes; open catalogue is tabular without a spatial trail layer",
    reason: "no MTB route-line feed: official maps cover the signed cycle network and countryside access rather than named MTB routes, and the open catalogue has no spatial trail layer",
  },
  "kosovo-xk": {
    sourceId: "xk-peja-gpx-no-open-licence",
    name: "Peja Tourism / Accursed Mountains biking trails / Kosovo Geoportal",
    url: "https://accursed-mountains.me/north-to-west-biking-trail",
    sourceType: "named MTB routes have public GPX but no stated open or reuse licence; Kosovo Geoportal has no trail layer",
    reason: "no reusable MTB route-line feed: Peja and Accursed Mountains publish named MTB GPX without a stated open or reuse licence, and the Kosovo Geoportal has no trail layer",
  },
  "montserrat-ms": {
    sourceId: "ms-tourism-hiking-no-mtb",
    name: "Montserrat Tourism Authority — hiking",
    url: "https://www.visitmontserrat.com/hiking",
    sourceType: "official tourism lists hiking trails only; the development plan only proposes a future mountain-bike trail",
    reason: "no MTB route-line feed: official tourism lists hiking trails only and the development plan only proposes a future mountain-bike trail",
  },
  "northern-mariana-islands-mp": {
    sourceId: "mp-cnmi-dlnr-no-mtb",
    name: "CNMI DLNR Parks & Recreation",
    url: "https://dlnr.cnmi.gov/parks-and-recreation.html",
    sourceType: "parks page lists facilities; CNMI BECQ open data has no named MTB route lines",
    reason: "no MTB route-line feed: the CNMI parks page lists facilities and the BECQ open-data portal has no named MTB route lines",
  },
  "saint-barthelemy-bl": {
    sourceId: "bl-saintbarth-tourisme-no-mtb",
    name: "Saint Barth Tourisme",
    url: "https://www.saintbarth-tourisme.com/discover",
    sourceType: "official tourism promotes hiking trails and reserves; no MTB route geometry or open feed",
    reason: "no MTB route-line feed: official tourism promotes hiking trails and reserves and publishes no MTB route geometry or open feed",
  },
  "saint-kitts-and-nevis-kn": {
    sourceId: "kn-stkitts-tourism-no-mtb",
    name: "St Kitts Tourism Authority — inland explorations",
    url: "https://visitstkitts.kn/things-to-do/inland-explorations",
    sourceType: "official tourism lists inland and hiking attractions; no named MTB dataset or GPX feed",
    reason: "no MTB route-line feed: official tourism lists inland and hiking attractions and publishes no named MTB dataset or GPX feed",
  },
  "saint-lucia-lc": {
    sourceId: "lc-stlucia-tourism-no-mtb",
    name: "Saint Lucia Tourism Authority",
    url: "https://www.stlucia.org/en/sustainable-tourism-in-action",
    sourceType: "tourism points to private Bike St Lucia trails; no public or open line geometry; the open-data portal is reported offline",
    reason: "no public MTB route-line feed: tourism points to private Bike St Lucia trails with no public line geometry, and the open-data portal is reported offline",
  },
  "saint-martin-mf": {
    sourceId: "mf-st-martin-tourism-no-mtb",
    name: "Saint-Martin Tourism Office",
    url: "https://www.st-martin.org/blog/trail-randonnee-saint-martin",
    sourceType: "official tourism describes hiking and trail routes; no MTB GPX or open dataset",
    reason: "no MTB route-line feed: official tourism describes hiking and trail routes and publishes no MTB GPX or open dataset",
  },
  "saint-pierre-and-miquelon-pm": {
    sourceId: "pm-spm-ct975-sentiers-no-mtb",
    name: "Collectivité Territoriale de Saint-Pierre-et-Miquelon — sentiers",
    url: "https://www.spm-ct975.fr/a-votre-service/environnement/les-sentiers",
    sourceType: "official page lists 15 maintained hiking trails; no MTB routes or line-geometry feed",
    reason: "no MTB route-line feed: the collectivité lists 15 maintained hiking trails and publishes no MTB routes or line-geometry feed",
  },
  "saint-vincent-and-the-grenadines-vc": {
    sourceId: "vc-discoversvg-no-mtb",
    name: "Discover SVG — eco-adventures",
    url: "https://discoversvg.com/what-to-do/eco-adventures",
    sourceType: "tourism mentions bike trips generally; no named MTB geometry or open data",
    reason: "no MTB route-line feed: tourism mentions bike trips generally and publishes no named MTB geometry or open data",
  },
  "sint-maarten-sx": {
    sourceId: "sx-vromi-open-data-no-mtb",
    name: "Government of Sint Maarten VROMI Open Data",
    url: "https://gis-vromi-sxm.opendata.arcgis.com/",
    sourceType: "open portal allows reuse but has no trail or MTB dataset; the Bellevue Trail has no GPX or line data",
    reason: "no MTB route-line feed: the VROMI open portal allows reuse but has no trail or MTB dataset, and the Bellevue Trail has no GPX or line data",
  },
  "south-georgia-and-the-islands-gs": {
    sourceId: "gs-sggis-no-mtb",
    name: "Government of South Georgia and South Sandwich Islands GIS",
    url: "https://gov.gs/gis",
    sourceType: "SGGIS is environmental and spatial mapping; there are no residents, visitor landings are regulated, and there are no MTB trails",
    reason: "no trail or MTB source: SGGIS is environmental and spatial mapping, there are no residents, and visitor landings are regulated with no MTB trails",
  },
  "trinidad-and-tobago-tt": {
    sourceId: "tt-data-gov-tt-no-mtb",
    name: "Data.gov.tt",
    url: "https://data.gov.tt/",
    sourceType: "official open-data search returns zero datasets for trail; tourism describes Tobago MTB trails without GPX or line data",
    reason: "no MTB route-line feed: Data.gov.tt has zero trail datasets and tourism describes Tobago MTB trails without GPX or line data",
  },
  "turks-and-caicos-islands-tc": {
    sourceId: "tc-data-portal-no-mtb",
    name: "Turks and Caicos Data Portal",
    url: "https://dataportal.gov.tc/",
    sourceType: "official portal has zero datasets for trail; tourism strategy mentions cycling without route-line data",
    reason: "no MTB route-line feed: the Turks and Caicos Data Portal has zero trail datasets and the tourism strategy mentions cycling without route-line data",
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
function writeJson(file, obj) {
  writeFileSync(file, `${JSON.stringify(obj, null, 1)}\n`);
}

function uniqueName(base, disambig, seen) {
  let name = base;
  let n = 0;
  while (seen.has(nameKey(name))) {
    n += 1;
    name = n === 1 ? `${base} (${disambig})` : `${base} (${disambig} ${n})`;
  }
  seen.add(nameKey(name));
  return name;
}

function harvestPdl() {
  const all = [];
  for (const file of [
    "/tmp/batch9_feeds/pdl_vtt_0.json",
    "/tmp/batch9_feeds/pdl_vtt_100.json",
    "/tmp/batch9_feeds/pdl_vtt_200.json",
  ]) {
    const j = readFeed(file);
    all.push(...(j.results ?? []));
  }
  const rows = all.filter((r) => Number(r.usag_vtt) === 1);
  const counts = new Map();
  for (const r of rows) {
    const base = String(r.nomoffre || r.alias || "").replace(/\s+/g, " ").trim();
    const k = nameKey(base);
    counts.set(k, (counts.get(k) ?? 0) + 1);
  }
  const seen = new Set();
  const routes = rows.map((r) => {
    const base = String(r.nomoffre || r.alias || "").replace(/\s+/g, " ").trim();
    const dup = (counts.get(nameKey(base)) ?? 0) > 1;
    const proposed = dup && r.commune_nom ? `${base} (${r.commune_nom})` : base;
    const name = uniqueName(proposed, r.commune_nom || r.gencomm || "Loire-Atlantique", seen);
    return {
      name,
      segments: geomSegments(r.geo_shape?.geometry ?? r.geo_shape),
      props: {
        ref: r.gencomm,
        type: r.type_ffrp,
        category: Array.isArray(r.cat) ? r.cat.join(", ") : r.cat,
        difficulty: r.difficulte,
        lengthKm: r.lineaire,
        commune: r.commune_nom,
        shape: r.carac,
        vtt: r.usag_vtt,
      },
    };
  });
  console.log(`pays-de-la-loire Loire-Atlantique PDIPR VTT routes ${routes.length}`);
  return { page: OFFICIAL_SOURCES["fr-pays-de-la-loire-lo44-pdipr-vtt"].url, routes };
}

function harvestNice() {
  const j = readFeed("/tmp/batch9_feeds/nice_vtt.geojson");
  const feats = (j.features ?? []).filter((f) => f.geometry);
  const counts = new Map();
  for (const f of feats) {
    const base = String(f.properties?.NOM ?? "").replace(/\s+/g, " ").trim();
    const k = nameKey(base);
    counts.set(k, (counts.get(k) ?? 0) + 1);
  }
  const seen = new Set();
  const routes = feats.map((f) => {
    const p = f.properties ?? {};
    const base = String(p.NOM ?? "").replace(/\s+/g, " ").trim();
    const dup = (counts.get(nameKey(base)) ?? 0) > 1;
    const commune = String(p.COMMUNE ?? "")
      .toLowerCase()
      .replace(/(^|[\s-])(\p{L})/gu, (_, a, b) => `${a}${b.toUpperCase()}`);
    const proposed = dup && commune ? `${base} (${commune})` : base;
    const name = uniqueName(proposed, commune || String(p.ID_NCA ?? "Nice"), seen);
    return {
      name,
      segments: geomSegments(f.geometry),
      props: {
        commune,
        distanceKm: p.DISTANCE,
        ascentM: p.DENIVELE,
        difficulty: p.DIFFICULTE,
        ffcNumber: p.NUM_FFC,
        ncaId: p.ID_NCA,
        altitudeMax: p.ALT_MAXI,
      },
    };
  });
  console.log(`provence-alpes-cote-d-azur Nice VTT sentiers ${routes.length}`);
  return { page: OFFICIAL_SOURCES["fr-paca-nice-vtt"].url, routes };
}

function harvestIsere() {
  const j = readFeed("/tmp/batch9_feeds/isere_sample.json");
  const seen = new Set();
  const routes = (j.results ?? [])
    .filter((r) => r.geo_shape?.geometry)
    .map((r) => {
      const base = String(r.nom_parcours ?? "").replace(/\s+/g, " ").trim();
      const name = uniqueName(base, r.nom_commune || String(r.id ?? "Besse"), seen);
      return {
        name,
        segments: geomSegments(r.geo_shape.geometry),
        props: {
          ref: r.id,
          activity: r.nom_activite,
          commune: r.nom_commune,
          distanceKm: r.distance_parcours,
          ascentM: r.denivele_parcours,
          difficulty: r.nom_difficulte,
        },
      };
    });
  console.log(`rhone-alpes Isere PDESI VTT routes ${routes.length}`);
  return { page: OFFICIAL_SOURCES["fr-rhone-alpes-isere-pdesi-vtt"].url, routes };
}

function mergeSpec(spec, result, sourceObj) {
  const { regionId, sourceId, areaName, accessNote } = spec;
  const meta = regionMeta.get(regionId);
  const recFile = path.join("data/biking/records", `${regionId}.json`);
  const geoFile = path.join("data/biking/geometry", `${regionId}.json`);
  if (!existsSync(recFile)) throw new Error(`missing record for ${regionId}`);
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
  let rejected = 0;
  for (const route of result.routes) {
    const name = String(route.name ?? "").replace(/\s+/g, " ").trim();
    if (!name || nameKey(name).length < 2) {
      rec.rejected.push({ name: name || "(unnamed)", reason: "no usable official route name" });
      rejected += 1;
      continue;
    }
    if (
      nameKey(name) === nameKey(meta.region) ||
      nameKey(name) === nameKey(areaName) ||
      nameKey(name) === nameKey(meta.country)
    ) {
      rec.rejected.push({ name, reason: "name duplicates region or area" });
      rejected += 1;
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
        rec.rejected.push({ name, reason: "duplicate official route name" });
        rejected += 1;
      }
      continue;
    }
    const line = stitch(route.segments);
    if (line.length < 2) {
      rec.rejected.push({ name, reason: "official geometry could not form a route line" });
      rejected += 1;
      continue;
    }
    const km = lenKm(line);
    if (km < 0.35 || km > 60) {
      rec.rejected.push({
        name,
        lengthKm: Number(km.toFixed(2)),
        reason:
          km < 0.35
            ? "official line is shorter than 0.35 km minimum"
            : "official line is longer than 60 km maximum for one trail record",
      });
      rejected += 1;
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
  const officialCount = rec.trails.filter((t) => t.accessKind === "official").length;
  let withheldMapOnly = 0;
  if (officialCount > 0) {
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
  const note =
    `Official harvest: ${result.routes.length} routes from ${sourceObj.name} (${added} added, ${upgraded} mapped trails upgraded official, ${rejected} rejected); ${withheldMapOnly} OpenStreetMap map-only trails withheld so the region has no map fill.`;
  if (!rec.method.includes(note)) rec.method = `${rec.method} ${note}`;
  writeJson(recFile, rec);
  writeJson(geoFile, geo);
  console.log(
    `${regionId}/${sourceId}: routes ${result.routes.length}, added ${added}, upgraded ${upgraded}, rejected ${rejected}, map-only withheld ${withheldMapOnly}, total ${rec.trails.length}, official ${officialCount}`,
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
    if (!existsSync(path.join(recDir, `${id}.json`))) {
      console.log(`${id}: no record yet, skipped by overlap filter`);
      continue;
    }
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

const OFFICIAL_LEDGER = {
  "pays-de-la-loire": {
    sourceId: "fr-pays-de-la-loire-lo44-pdipr-vtt",
    sourceType: "official Département de Loire-Atlantique PDIPR VTT-tagged routes (Loire-Atlantique coverage); no OpenStreetMap map fill",
    scope: (official) =>
      `Official Loire-Atlantique PDIPR VTT routes cover ${official} published trails; all map-only fill was withheld because the region has an official source.`,
  },
  "provence-alpes-cote-d-azur": {
    sourceId: "fr-paca-nice-vtt",
    sourceType: "official Métropole Nice Côte d'Azur VTT sentiers (Nice metropolitan coverage); no OpenStreetMap map fill",
    scope: (official) =>
      `Official Nice Côte d'Azur VTT sentiers cover ${official} published trails; all map-only fill was withheld because the region has an official source.`,
  },
  "rhone-alpes": {
    sourceId: "fr-rhone-alpes-isere-pdesi-vtt",
    sourceType: "official Département de l'Isère PDESI VTT routes (Besse coverage); no OpenStreetMap map fill",
    scope: (official) =>
      `Official Isère PDESI VTT routes cover ${official} published trails; all map-only fill was withheld because the region has an official source.`,
  },
};

function main() {
  for (const regionId of REGIONS) {
    if (!regionMeta.has(regionId)) throw new Error(`queue has no region ${regionId}`);
    if (!existsSync(`data/biking/records/${regionId}.json`)) {
      console.log(`${regionId}: record not ready yet`);
      continue;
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
      note: `Official-first check 2026-12-17: ${c.reason}`,
    };
  }

  if (existsSync("data/biking/records/pays-de-la-loire.json")) {
    const pdl = harvestPdl();
    mergeSpec(
      {
        regionId: "pays-de-la-loire",
        sourceId: "fr-pays-de-la-loire-lo44-pdipr-vtt",
        areaId: "pays-de-la-loire-lo44-pdipr-vtt",
        areaName: "Loire-Atlantique official PDIPR VTT routes",
        areaStatusBasis:
          "Département de Loire-Atlantique publishes PDIPR itineraries marked usag_vtt=1 on data.loire-atlantique.fr under Licence Ouverte 2.0.",
        accessNote:
          "Official Loire-Atlantique PDIPR route with VTT use from data.loire-atlantique.fr. Follow signs and land rules.",
        statusBasis: (r) =>
          `Département de Loire-Atlantique lists this as a ${r.props?.shape || "route"} PDIPR itinerary${r.props?.type ? ` (${r.props.type})` : ""}${r.props?.commune ? ` in ${r.props.commune}` : ""}, marked usag_vtt=1.`,
        summaryExtra: (r) =>
          `Loire-Atlantique PDIPR VTT route${r.props?.lengthKm ? `, ${r.props.lengthKm} km listed` : ""}`,
        difficulty: (r) =>
          r.props?.difficulty
            ? { system: "official", value: `Loire-Atlantique ${r.props.difficulty}` }
            : null,
      },
      pdl,
      OFFICIAL_SOURCES["fr-pays-de-la-loire-lo44-pdipr-vtt"],
    );
  }

  if (existsSync("data/biking/records/provence-alpes-cote-d-azur.json")) {
    const nice = harvestNice();
    mergeSpec(
      {
        regionId: "provence-alpes-cote-d-azur",
        sourceId: "fr-paca-nice-vtt",
        areaId: "paca-nice-cote-d-azur-vtt",
        areaName: "Nice Côte d'Azur official VTT sentiers",
        areaStatusBasis:
          "Métropole Nice Côte d'Azur publishes Cartographie des sentiers VTT des communes de la métropole on Open Data Nice Côte d'Azur under Licence Ouverte.",
        accessNote:
          "Official Nice Côte d'Azur VTT sentier from Open Data Nice Côte d'Azur. Follow signs and land rules.",
        statusBasis: (r) =>
          `Métropole Nice Côte d'Azur lists this VTT sentier${r.props?.commune ? ` in ${r.props.commune}` : ""}${r.props?.distanceKm ? `, ${r.props.distanceKm} km` : ""}${r.props?.difficulty ? `, difficulty ${r.props.difficulty}` : ""}.`,
        summaryExtra: (r) =>
          `Nice Côte d'Azur VTT sentier${r.props?.difficulty ? `, ${r.props.difficulty}` : ""}`,
        difficulty: (r) =>
          r.props?.difficulty
            ? { system: "official", value: `Nice Côte d'Azur ${r.props.difficulty}` }
            : null,
      },
      nice,
      OFFICIAL_SOURCES["fr-paca-nice-vtt"],
    );
  }

  if (existsSync("data/biking/records/rhone-alpes.json")) {
    const isere = harvestIsere();
    mergeSpec(
      {
        regionId: "rhone-alpes",
        sourceId: "fr-rhone-alpes-isere-pdesi-vtt",
        areaId: "rhone-alpes-isere-pdesi-vtt",
        areaName: "Isère Besse official PDESI VTT routes",
        areaStatusBasis:
          "Département de l'Isère publishes PDESI VTT on opendata.isere.fr under Licence Ouverte 2.0.",
        accessNote:
          "Official Isère PDESI VTT route from opendata.isere.fr. Follow signs and land rules.",
        statusBasis: (r) =>
          `Département de l'Isère lists this PDESI VTT route${r.props?.commune ? ` at ${r.props.commune}` : ""}${r.props?.distanceKm ? `, ${r.props.distanceKm} km` : ""}${r.props?.ascentM ? `, ${r.props.ascentM} m ascent` : ""}.`,
        summaryExtra: (r) =>
          `Isère PDESI VTT route${r.props?.distanceKm ? `, ${r.props.distanceKm} km listed` : ""}`,
        difficulty: (r) =>
          r.props?.difficulty
            ? { system: "official", value: `Isère ${r.props.difficulty}` }
            : null,
      },
      isere,
      OFFICIAL_SOURCES["fr-rhone-alpes-isere-pdesi-vtt"],
    );
  }

  overlapFilter();

  for (const regionId of REGIONS) {
    const recFile = `data/biking/records/${regionId}.json`;
    if (!existsSync(recFile)) {
      console.log(`${regionId}: record not ready, left for later`);
      continue;
    }
    const rec = JSON.parse(readFileSync(recFile, "utf8"));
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
      if (!c) throw new Error(`missing check for ${regionId}`);
      check = {
        sourceType: c.sourceType,
        scope:
          rec.trails.length === 0
            ? `${c.reason}. No map-data trails were found.`
            : `${c.reason}. Map fallback: ${rec.trails.length} mapped trails stay map-only.`,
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

  for (const regionId of REGIONS) {
    if (!existsSync(`data/biking/records/${regionId}.json`)) continue;
    const rec = JSON.parse(readFileSync(`data/biking/records/${regionId}.json`, "utf8"));
    const official = rec.trails.filter((t) => t.accessKind === "official").length;
    console.log(
      `${regionId}: trails ${rec.trails.length}, official ${official}, mapOnly ${rec.trails.length - official}, withheld ${rec.rejected.length}, areas ${rec.areas.length}`,
    );
  }
  console.log("LEDGER COUNTS", JSON.stringify(ledger.counts));
}
main();
