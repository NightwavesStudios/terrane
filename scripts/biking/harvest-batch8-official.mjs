#!/usr/bin/env node
/**
 * Official-first checks and harvest for the eighth 15-region queue batch
 * (2026-12-16): British Indian Ocean Territory plus 14 French regions.
 * Eure-et-Loir (Centre), Lunel Agglo (Languedoc-Roussillon) and
 * Seine-Maritime / Open Data 76 (Haute-Normandie) supply named official VTT
 * route lines under Licence Ouverte 2.0. Those three regions withhold all
 * OSM map-only fill. The other 12 regions record their official-source check
 * and keep the OpenStreetMap map fallback.
 */
import { readFileSync, readdirSync, writeFileSync, existsSync } from "node:fs";
import path from "node:path";

const DATE = "2026-12-16";
const queue = JSON.parse(readFileSync("data/biking/crawl/queue.json", "utf8"));
const sources = JSON.parse(readFileSync("data/biking/sources.json", "utf8"));
const access = JSON.parse(readFileSync("data/biking/crawl/access.json", "utf8"));
const ledger = JSON.parse(readFileSync("data/biking/crawl/ledger.json", "utf8"));
const regionMeta = new Map(queue.regions.map((r) => [r.id, r]));

const REGIONS = [
  "british-indian-ocean-territory-io",
  "auvergne",
  "basse-normandie",
  "bourgogne",
  "bretagne",
  "centre",
  "champagne-ardenne",
  "corse",
  "franche-comte",
  "guadeloupe",
  "haute-normandie",
  "ile-de-france",
  "languedoc-roussillon",
  "limousin",
  "lorraine",
];

const OFFICIAL_SOURCES = {
  "fr-centre-eure-et-loir-vtt": {
    name: "Département d'Eure-et-Loir / data.eurelien.fr — Circuits de randonnée VTT en Eure-et-Loir",
    url: "https://data.eurelien.fr/explore/dataset/circuits-de-randonnee-vtt-en-eure-et-loir1/",
    tier: 3,
    licence: "LOV2",
    licenceUrl: "https://www.etalab.gouv.fr/licence-ouverte-open-licence/",
    attribution: "Département d'Eure-et-Loir / data.eurelien.fr",
    retrieved: DATE,
    reusable: true,
    note: "Eure-et-Loir circuits de randonnée VTT GeoJSON, five named VTT LineString circuits with difficulty and departure fields, Licence Ouverte 2.0. Retrieved 2026-12-16.",
  },
  "fr-languedoc-lunel-vtt": {
    name: "Office de tourisme du Pays de Lunel / Lunel Agglo — Circuits VTT",
    url: "https://www.data.gouv.fr/datasets/circuits-vtt",
    tier: 3,
    licence: "LOV2",
    licenceUrl: "https://www.etalab.gouv.fr/licence-ouverte-open-licence/",
    attribution: "Office de tourisme du Pays de Lunel / Lunel Agglo",
    retrieved: DATE,
    reusable: true,
    note: "Lunel Agglo Circuits VTT GeoJSON WGS84, nine named VTT loop circuits with length, difficulty and type, Licence Ouverte 2.0. Retrieved 2026-12-16.",
  },
  "fr-haute-normandie-cd76-vtt": {
    name: "Département de la Seine-Maritime — Itinéraires VTT PDESI 2025 (Open Data 76)",
    url: "https://www.opendata76.fr/datasets/seine-maritime::itineraires-vtt-pdesi-cd76-2025",
    tier: 3,
    licence: "LOV2",
    licenceUrl: "https://www.opendata76.fr/pages/licence-ouverte",
    attribution: "Département de la Seine-Maritime / Open Data 76",
    retrieved: DATE,
    reusable: true,
    note: "Seine-Maritime PDESI Itinéraires VTT 2025 FeatureServer GeoJSON WGS84, named VTT routes marked VTT=oui with colour type and manager; Open Data 76 site-wide Licence Ouverte. Retrieved 2026-12-16.",
  },
};

const CHECKS = {
  "british-indian-ocean-territory-io": {
    sourceId: "io-biot-administration",
    name: "British Indian Ocean Territory Administration — terrestrial protected areas",
    url: "https://www.biot.gov.io/environment/terrestrial-protected-areas/plantation-trail/",
    sourceType: "official site promotes only walking plantation and snorkel trails; no MTB layer or open-data portal",
    reason: "no trail or MTB source: the BIOT Administration promotes only walking plantation and snorkel trails and publishes no MTB layer or open data.",
  },
  auvergne: {
    sourceId: "fr-auvergne-pdipr-ffc",
    name: "Puy-de-Dôme PDIPR / CRIGE Auvergne / FFC VTT Auvergne",
    url: "https://www.data.gouv.fr/datasets/plan-departemental-des-itineraires-de-promenades-et-de-randonnees-pdipr-departement-du-puy-de-dome-2026",
    sourceType: "Puy-de-Dôme PDIPR is mixed pedestrian with only some GTMC VTT; Cantal VTT is app-only; Allier and Haute-Loire have no open VTT file",
    reason: "no MTB-specific open route-line feed: Puy-de-Dôme PDIPR is a mixed pedestrian layer with only some VTT long-distance routes, Cantal publishes VTT only in a mobile app, and Allier and Haute-Loire have no open VTT file; mapped trails stay map-only.",
  },
  "basse-normandie": {
    sourceId: "fr-basse-normandie-calvados-ffc",
    name: "Calvados itinéraires de randonnée / Manche and Orne tourism / Normandie Tourisme",
    url: "https://www.data.gouv.fr/datasets/itineraires-de-randonnee-circuits-qualite-departement-du-calvados",
    sourceType: "Calvados open layer is generic randonnée circuits with a charter covering trail and VTT; Manche and Orne VTT are per-route GPX without open licence",
    reason: "no MTB-specific open route-line feed: the Calvados open layer is a generic randonnée circuit dataset whose charter covers trail and VTT but has no VTT practice layer, and Manche and Orne offer per-route tourism GPX without an open licence; mapped trails stay map-only.",
  },
  bourgogne: {
    sourceId: "fr-bourgogne-morvan-ffc",
    name: "PNR du Morvan Grandes Itinérances / FFC VTT Morvan",
    url: "https://www.data.gouv.fr/datasets/grandes-itinerances-dans-le-parc-naturel-regional-du-morvan-1",
    sourceType: "Morvan open layer mixes pedestrian, equestrian and VTT long-distance routes without a practice field; GTM is 323 km; local VTT-FFC circuits lack open licence",
    reason: "no usable MTB route-line feed: the Morvan open layer mixes pedestrian, equestrian and VTT long-distance routes without a practice field and the GTM route is 323 km, while the local VTT-FFC circuits have no open licence; mapped trails stay map-only.",
  },
  bretagne: {
    sourceId: "fr-bretagne-datarmor-pdipr",
    name: "Datarmor Côtes-d'Armor — Itinéraires VTT de Lannion-Trégor Communauté / PDIPR Côtes-d'Armor",
    url: "https://datarmor.cotesdarmor.fr/datasets/itineraires-de-randonnee-vtt-de-lannion-tregor-communaute",
    sourceType: "Lannion-Trégor dedicated VTT dataset is metadata-only (isMetaOnly true, no schema or lines); Côtes-d'Armor PDIPR is mixed randonnée with a VTT keyword",
    reason: "no usable open MTB route-line feed: the Datarmor Lannion-Trégor VTT dataset is metadata-only with no schema or downloadable lines, and the Côtes-d'Armor PDIPR is a mixed randonnée layer; mapped trails stay map-only.",
  },
  "champagne-ardenne": {
    sourceId: "fr-champagne-ffc-pnr",
    name: "ADT Ardennes espaces VTT-FFC / PNR Ardennes / DataGrandEst",
    url: "https://www.ardennes.com/itinerances/a-vtt-dans-les-ardennes/les-espaces-vtt-ffc",
    sourceType: "Ardennes tourism shows named VTT routes without open geometry; parks publish PDF maps; DataGrandEst Circuits VTT layer is Luxembourg data with unspecified licence",
    reason: "no reusable MTB route-line feed: Ardennes tourism shows named VTT routes without downloadable open geometry, the parks publish PDF maps, and the only DataGrandEst Circuits VTT layer is Luxembourg data with unspecified licence; mapped trails stay map-only.",
  },
  corse: {
    sourceId: "fr-corse-data-corsica-ffc",
    name: "data.corsica / Collectivité de Corse aménagements cyclables / FFC VTT Corse",
    url: "https://data.corsica/datasets",
    sourceType: "data.corsica has no VTT or randonnée dataset; its only cycling layer is road cycling infrastructure; FFC and park routes are per-route GPX or PDF without open licence",
    reason: "no open MTB route-line feed: data.corsica has no VTT or randonnée dataset, its only cycling layer is road cycling infrastructure, and FFC and park routes are per-route GPX or PDF without an open licence; mapped trails stay map-only.",
  },
  "franche-comte": {
    sourceId: "fr-franche-comte-bfc-veloroutes",
    name: "Région Bourgogne-Franche-Comté open data — Véloroutes et voies vertes / Explore Doubs / FFC VTT",
    url: "https://www.data.gouv.fr/datasets/veloroutes-voies-vertes-dinteret-regional-en-bourgogne-franche-comte-1",
    sourceType: "regional open cycling layer covers véloroutes and voies vertes, not VTT; named VTT GPX on Explore Doubs and FFC lack reusable licence",
    reason: "no reusable MTB route-line feed: the regional open cycling layer covers véloroutes and voies vertes rather than VTT, and named VTT GPX on Explore Doubs and FFC pages have no reusable licence; mapped trails stay map-only.",
  },
  guadeloupe: {
    sourceId: "gp-rando-guadeloupe-pnr",
    name: "Rando Guadeloupe / Parc national de la Guadeloupe",
    url: "https://www.randoguadeloupe.gp/",
    sourceType: "official Geotrek exposes named VTT GPX but park legal notice reserves all rights and bars reproduction without permission",
    reason: "no reusable MTB route-line feed: Rando Guadeloupe exposes named VTT GPX, but the national park legal notice reserves all rights and bars reproduction without permission; mapped trails stay map-only.",
  },
  "ile-de-france": {
    sourceId: "fr-idf-pnr-ffc",
    name: "PNR Île-de-France Rando PNR IDF / Île-de-France open data / FFC VTT",
    url: "https://rando.pnr-idf.fr/",
    sourceType: "park Geotrek publishes named VTT GPX without an open licence; regional open-data cycle layer covers OSM-derived cycle facilities, not named MTB routes",
    reason: "no reusable MTB route-line feed: the regional park publishes named VTT GPX without an open licence, and the regional open-data cycle layer covers facilities rather than named MTB routes; mapped trails stay map-only.",
  },
  limousin: {
    sourceId: "fr-limousin-millevaches-ffc",
    name: "PNR de Millevaches en Limousin — Rando Millevaches (Geotrek) / FFC VTT Limousin",
    url: "https://rando-millevaches.fr/",
    sourceType: "park Geotrek publishes named VTT GPX but the portal does not state an open licence; reuse terms are only secondary evidence",
    reason: "no clearly licensed MTB route-line feed: the Millevaches park Geotrek publishes named VTT GPX, but the portal does not state an open licence, so the reuse terms are not confirmed; mapped trails stay map-only.",
  },
  lorraine: {
    sourceId: "fr-lorraine-ffc-datagrandest",
    name: "Sites VTT FFC Coeur de Lorraine / DataGrandEst",
    url: "https://sitesvtt.ffc.fr/sites/espace-vtt-coeur-de-lorraine/",
    sourceType: "FFC pages list named routes but terms prohibit reproduction; DataGrandEst Circuits VTT layer has unspecified licence",
    reason: "no reusable MTB route-line feed: FFC VTT pages list named routes but their terms prohibit reproduction, and the DataGrandEst Circuits VTT layer has an unspecified licence; mapped trails stay map-only.",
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

function harvestCentre() {
  const j = readFeed("/tmp/batch8_feeds/eurelien_vtt.geojson");
  const routes = (j.features ?? [])
    .filter((f) => f.geometry && String(f.properties?.d_type ?? "").toUpperCase() === "VTT")
    .map((f) => ({
      name: f.properties.title,
      segments: geomSegments(f.geometry),
      props: {
        type: f.properties.d_type,
        difficulty: f.properties.d_difficultes,
        departure: f.properties.d_villededepart,
        arrival: f.properties.d_villedarrivee,
        duration: f.properties.d_dureemoyenne,
      },
    }));
  console.log(`centre Eure-et-Loir VTT routes ${routes.length}`);
  return { page: OFFICIAL_SOURCES["fr-centre-eure-et-loir-vtt"].url, routes };
}

function harvestLunel() {
  const j = readFeed(
    "/tmp/batch8_feeds/lunel/202612_CIRCUITS_VTT_GEOJSON_WGS84_4326.geojson",
  );
  const routes = (j.features ?? [])
    .filter((f) => f.geometry)
    .map((f) => ({
      name: f.properties.nom_itineraire,
      segments: geomSegments(f.geometry),
      props: {
        number: f.properties.numero,
        type: f.properties.type_itineraire,
        difficulty: f.properties.difficulte,
        lengthM: f.properties.longueur,
        producer: f.properties.producteur,
      },
    }));
  console.log(`languedoc-roussillon Lunel VTT routes ${routes.length}`);
  return { page: OFFICIAL_SOURCES["fr-languedoc-lunel-vtt"].url, routes };
}

function harvestSeineMaritime() {
  const j = readFeed("/tmp/batch8_feeds/cd76_arcgis.geojson");
  const routes = (j.features ?? [])
    .filter((f) => f.geometry && String(f.properties?.VTT ?? "").toLowerCase() === "oui")
    .map((f) => ({
      name: f.properties.Nom_iti,
      segments: geomSegments(f.geometry),
      props: {
        type: f.properties.Type,
        vtt: f.properties.VTT,
        manager: f.properties.Porteur_de,
        level: f.properties.Niveau,
      },
    }));
  console.log(`haute-normandie Seine-Maritime VTT routes ${routes.length}`);
  return { page: OFFICIAL_SOURCES["fr-haute-normandie-cd76-vtt"].url, routes };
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
  centre: {
    sourceId: "fr-centre-eure-et-loir-vtt",
    sourceType: "official Département d'Eure-et-Loir circuits VTT (Eure-et-Loir coverage); no OpenStreetMap map fill",
    scope: (official) =>
      `Official Eure-et-Loir VTT circuits cover ${official} published trails; all map-only fill was withheld because the region has an official source.`,
  },
  "haute-normandie": {
    sourceId: "fr-haute-normandie-cd76-vtt",
    sourceType: "official Département de la Seine-Maritime PDESI VTT routes (Seine-Maritime coverage); no OpenStreetMap map fill",
    scope: (official) =>
      `Official Seine-Maritime PDESI VTT routes cover ${official} published trails; all map-only fill was withheld because the region has an official source.`,
  },
  "languedoc-roussillon": {
    sourceId: "fr-languedoc-lunel-vtt",
    sourceType: "official Office de tourisme du Pays de Lunel / Lunel Agglo VTT circuits (Lunel area coverage); no OpenStreetMap map fill",
    scope: (official) =>
      `Official Lunel Agglo VTT circuits cover ${official} published trails; all map-only fill was withheld because the region has an official source.`,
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
      note: `Official-first check 2026-12-16: ${c.reason}`,
    };
  }

  if (existsSync("data/biking/records/centre.json")) {
    const centre = harvestCentre();
    mergeSpec(
      {
        regionId: "centre",
        sourceId: "fr-centre-eure-et-loir-vtt",
        areaId: "centre-eure-et-loir-vtt",
        areaName: "Eure-et-Loir official VTT circuits",
        areaStatusBasis:
          "Département d'Eure-et-Loir publishes circuits de randonnée VTT on data.eurelien.fr under Licence Ouverte 2.0.",
        accessNote:
          "Official Eure-et-Loir VTT circuit from data.eurelien.fr. Follow signs, land rules and closures.",
        statusBasis: (r) =>
          `Département d'Eure-et-Loir lists this as a ${r.props?.type || "VTT"} circuit${r.props?.departure ? ` from ${r.props.departure}` : ""}${r.props?.difficulty ? `, difficulty ${r.props.difficulty}` : ""}.`,
        summaryExtra: (r) =>
          `Eure-et-Loir VTT circuit${r.props?.difficulty ? `, ${r.props.difficulty}` : ""}`,
        difficulty: (r) =>
          r.props?.difficulty
            ? { system: "official", value: `Eure-et-Loir ${r.props.difficulty}` }
            : null,
      },
      centre,
      OFFICIAL_SOURCES["fr-centre-eure-et-loir-vtt"],
    );
  }

  if (existsSync("data/biking/records/languedoc-roussillon.json")) {
    const lunel = harvestLunel();
    mergeSpec(
      {
        regionId: "languedoc-roussillon",
        sourceId: "fr-languedoc-lunel-vtt",
        areaId: "languedoc-roussillon-lunel-vtt",
        areaName: "Pays de Lunel official VTT circuits",
        areaStatusBasis:
          "Office de tourisme du Pays de Lunel / Lunel Agglo publishes Circuits VTT on data.gouv.fr under Licence Ouverte 2.0.",
        accessNote:
          "Official Pays de Lunel VTT circuit from Lunel Agglo / Office de tourisme. Follow signs, land rules and closures.",
        statusBasis: (r) =>
          `Office de tourisme du Pays de Lunel lists this as a ${r.props?.type || "VTT"} circuit${r.props?.number ? ` no. ${r.props.number}` : ""}${r.props?.difficulty ? `, difficulty ${r.props.difficulty}` : ""}.`,
        summaryExtra: (r) =>
          `Pays de Lunel VTT circuit${r.props?.difficulty ? `, ${r.props.difficulty}` : ""}`,
        difficulty: (r) =>
          r.props?.difficulty
            ? { system: "official", value: `Lunel ${r.props.difficulty}` }
            : null,
      },
      lunel,
      OFFICIAL_SOURCES["fr-languedoc-lunel-vtt"],
    );
  }

  if (existsSync("data/biking/records/haute-normandie.json")) {
    const cd76 = harvestSeineMaritime();
    mergeSpec(
      {
        regionId: "haute-normandie",
        sourceId: "fr-haute-normandie-cd76-vtt",
        areaId: "haute-normandie-seine-maritime-vtt",
        areaName: "Seine-Maritime official PDESI VTT routes",
        areaStatusBasis:
          "Département de la Seine-Maritime publishes Itinéraires VTT PDESI 2025 on Open Data 76 under the site-wide Licence Ouverte.",
        accessNote:
          "Official Seine-Maritime PDESI VTT route from Open Data 76. Follow signs, land rules and closures.",
        statusBasis: (r) =>
          `Département de la Seine-Maritime lists this VTT route${r.props?.type ? ` (${r.props.type})` : ""}${r.props?.manager ? ` managed by ${r.props.manager}` : ""}.`,
        summaryExtra: (r) =>
          `Seine-Maritime PDESI VTT route${r.props?.type ? `, ${r.props.type}` : ""}`,
        difficulty: (r) =>
          r.props?.type
            ? { system: "official", value: `Seine-Maritime ${r.props.type}` }
            : null,
      },
      cd76,
      OFFICIAL_SOURCES["fr-haute-normandie-cd76-vtt"],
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
