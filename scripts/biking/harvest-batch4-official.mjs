#!/usr/bin/env node
/**
 * Official-first checks and official harvest for the fourth 15-region queue
 * batch (2026-12-16). SchweizMobil Mountainbikeland stages (ASTRA open data)
 * and the South Tyrol Routes-MTB WFS supply named official MTB route lines;
 * the other regions record their official-source check and keep the
 * OpenStreetMap map fallback. Cross-region duplicates at the same name and
 * point are withheld in the new worksheets so older published records are not
 * changed.
 */
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import path from "node:path";

const DATE = "2026-12-16";
const queue = JSON.parse(readFileSync("data/biking/crawl/queue.json", "utf8"));
const sources = JSON.parse(readFileSync("data/biking/sources.json", "utf8"));
const access = JSON.parse(readFileSync("data/biking/crawl/access.json", "utf8"));
const ledger = JSON.parse(readFileSync("data/biking/crawl/ledger.json", "utf8"));
const regionMeta = new Map(queue.regions.map((r) => [r.id, r]));

const REGIONS = [
  "switzerland",
  "southern-zone",
  "nord-ovest",
  "philippines",
  "nord-est",
  "san-marino-sm",
  "mexico",
  "baden-wuerttemberg",
  "turkey",
  "us-florida",
  "belgium",
  "tanzania",
  "nigeria",
  "us-texas",
  "aland-ax"
];

const OFFICIAL_SOURCES = {
  "ch-astra-mountainbikeland": {
    "name": "Bundesamt für Strassen ASTRA / SchweizMobil — Mountainbikeland Schweiz (Etappen)",
    "url": "https://data.geo.admin.ch/ch.astra.mountainbikeland/mountainbikeland/mountainbikeland_2056.gpkg",
    "tier": 3,
    "licence": "opendata.swiss-BY",
    "licenceUrl": "https://opendata.swiss/en/terms-of-use/#terms_by",
    "attribution": "Bundesamt für Strassen ASTRA, Kantone, Stiftung SchweizMobil",
    "retrieved": "2026-12-16",
    "reusable": true,
    "note": "SchweizMobil Mountainbikeland GeoPackage (EPSG:2056) published by ASTRA as open government data under opendata.swiss BY (attribution). Etappe (stage) lines of named MTB routes; 403 named stages; coordinates converted from LV95 to WGS84. Retrieved 2026-12-16."
  },
  "it-bolzano-routes-mtb": {
    "name": "Provincia Autonoma di Bolzano — Routes-MTB (Percorsi MTB ufficiali)",
    "url": "https://data.civis.bz.it/dataset/percorsi-ciclabili-del-tirolo",
    "tier": 3,
    "licence": "CC0-1.0",
    "licenceUrl": "https://creativecommons.org/publicdomain/zero/1.0/",
    "attribution": "Provincia Autonoma di Bolzano - Alto Adige",
    "retrieved": "2026-12-16",
    "reusable": true,
    "note": "OpenData Alto Adige dataset Percorsi ciclabili del Tirolo (CC0); GeoServer WFS layer p_bz-TransportNetwork:Routes-MTB, 351 official MTB route lines with names, codes and difficulty. Retrieved 2026-12-16."
  }
};

const CHECKS = {
  "southern-zone": {
    "sourceId": "in-southern-zone-forest-tourism-mtb",
    "name": "Tamil Nadu Tourism / Kerala Forest Department — mountain-biking tracks and ecotourism pages",
    "url": "https://www.tamilnadutourism.tn.gov.in/experiences/mountain-biking",
    "sourceType": "official state tourism and forest pages describe the Ooty MTB tracks and trek/Eco-tourism sites; no route-line dataset or stated open licence",
    "reason": "no reusable MTB route-line feed: Tamil Nadu Tourism describes the Ooty MTB tracks in text without a GPX/GeoJSON download or open licence, and the Tamil Nadu and Kerala forest trek lists have no line geometry, so mapped trails stay map-only."
  },
  "nord-ovest": {
    "sourceId": "it-nord-ovest-regions-trails",
    "name": "Regione Lombardia / Regione Piemonte / Liguria / Valle d'Aosta — trail and cycling geoportals",
    "url": "https://www.geoportale.regione.lombardia.it/",
    "sourceType": "regional geoportals hold hiking trail catalogues (Lombardia REL) and general cycling network layers (Piemonte PRMC); no named MTB-route layer under an open licence",
    "reason": "no MTB-specific route-line feed harvested: regional open data cover the Lombardia hiking trail catalogue and Piemonte general cycle network, not named MTB routes with an open licence, so mapped trails stay map-only."
  },
  "philippines": {
    "sourceId": "ph-dot-denr-mtb",
    "name": "Philippines Department of Tourism / DENR — mountain-bike parks and sites",
    "url": "https://www.tourism.gov.ph/sports/venues/timberland-mountain-bike-park",
    "sourceType": "official tourism and environment pages describe MTB parks and trails in text; no route-line download or open licence",
    "reason": "no accessible MTB route-line feed: official Philippine tourism pages describe MTB parks and trails in text with no GPX/KML/GeoJSON dataset or stated open licence, so mapped trails stay map-only."
  },
  "san-marino-sm": {
    "sourceId": "sm-visit-san-marino-mtb",
    "name": "Visit San Marino / San Marino Cycling Experience — MTB routes",
    "url": "https://www.visitsanmarino.com/pub1/VisitSM/contenuto/Vivi/San-Marino-su-due-ruote.html",
    "sourceType": "official tourism page points to the private San Marino Cycling Experience operator for 14 MTB routes with GPX files; no government route-line dataset or stated open licence",
    "reason": "no reusable government MTB route-line feed: Visit San Marino points to the private San Marino Cycling Experience operator for 14 MTB routes with GPX files but no stated open licence, so mapped trails stay map-only."
  },
  "mexico": {
    "sourceId": "mx-conanp-sectur-mtb",
    "name": "CONANP / SECTUR — protected-area KML downloads and MTB route guides",
    "url": "https://sig.conanp.gob.mx/kml",
    "sourceType": "official CONANP KML downloads cover protected-area boundaries; SECTUR publishes MTB guides as PDF; no public MTB route lines",
    "reason": "no reusable MTB route-line feed: CONANP's KML downloads hold protected-area boundaries and SECTUR publishes MTB guides as PDF, not route geometry with an open licence, so mapped trails stay map-only."
  },
  "baden-wuerttemberg": {
    "sourceId": "de-bw-mtb-routes",
    "name": "LGL Baden-Württemberg / Landwirtschaftsministerium — Open GeoData and MTB route pages",
    "url": "https://opengeodata.lgl-bw.de/",
    "sourceType": "LGL Open GeoData covers road and general cycle network base data under DL-DE-BY-2.0; official MTB routes are distributed by tourism and Naturpark GPX pages without bulk open data",
    "reason": "no MTB-specific open route-line feed harvested: LGL open data covers road and general cycle network layers, while Baden-Württemberg MTB routes are offered via tourism and Naturpark GPX pages without a bulk open licence, so mapped trails stay map-only."
  },
  "turkey": {
    "sourceId": "tr-ogm-ekoturizm-mtb",
    "name": "Orman Genel Müdürlüğü (OGM) / DKMP — Ekoturizm rotaları and park pages",
    "url": "https://benimormanim.ogm.gov.tr/ekoturizm-rotalari/derbent-ekoturizm-alani-47",
    "sourceType": "official OGM ecotourism area pages offer per-area KML and mountain-bike activity; no bulk MTB route dataset or stated open licence",
    "reason": "no reusable bulk MTB route-line feed: OGM's ecotourism pages offer per-area KML for a few facilities without a stated open licence or national MTB route catalogue, so mapped trails stay map-only."
  },
  "us-florida": {
    "sourceId": "us-fl-state-park-trails",
    "name": "Florida Department of Environmental Protection — Florida State Park Trails and Walkways",
    "url": "https://geodata.dep.state.fl.us/datasets/florida-state-park-trails-and-walkways",
    "sourceType": "official FDEP state park trail ArcGIS lines with USE codes Biking and Hiking/Biking; no MTB designation or MTB grade",
    "reason": "no MTB-specific feed harvested: FDEP state park trails mark Biking or multi-use only without a mountain-bike designation or MTB grade, and the separate state forest layer marks general recreation uses, so mapped trails stay map-only."
  },
  "belgium": {
    "sourceId": "be-sport-vlaanderen-wallonie-mtb",
    "name": "Sport Vlaanderen / Service public de Wallonie — MTB routes and RAVeL",
    "url": "https://www.sport.vlaanderen/ik-wil-mountainbiken/vind-een-mountainbikeroute/",
    "sourceType": "Sport Vlaanderen MTB route finder offers per-route GPX without a stated open route licence; Wallonia RAVeL and veloroutes cover general cycle routes without VTT designation",
    "reason": "no reusable official MTB route-line feed: Sport Vlaanderen offers MTB GPX per route on its route finder without a stated open licence or bulk dataset, and Wallonia's open RAVeL layer covers general cycle routes without VTT designation, so mapped trails stay map-only."
  },
  "tanzania": {
    "sourceId": "tz-tanapa-cycling",
    "name": "Tanzania National Parks (TANAPA) — Guidelines for Cycling and park guide maps",
    "url": "https://www.tanzaniaparks.go.tz/uploads/publications/en-1568756513-Guidelines%20for%20Cycling%20.pdf",
    "sourceType": "official TANAPA cycling guidelines and park guide maps; no route-line dataset or open licence",
    "reason": "no route-line feed: TANAPA's cycling guidelines list permitted parks and permit rules without route geometry, and the park maps show roads and gates rather than MTB tracks, so mapped trails stay map-only."
  },
  "nigeria": {
    "sourceId": "ng-national-park-service",
    "name": "Nigeria National Park Service — park overview and visitor information",
    "url": "https://nigeriaparkservice.gov.ng/overview",
    "sourceType": "official park service pages list parks and visitor activities; no spatial trail data or open licence",
    "reason": "no route-line feed: the Nigeria National Park Service site lists parks and visitor activities without trail geometry or a download, so mapped trails stay map-only."
  },
  "us-texas": {
    "sourceId": "us-tx-state-parks-trails",
    "name": "Texas Parks and Wildlife Department — Texas State Parks Trails",
    "url": "https://tpwd.texas.gov/server/rest/services/Parks/TexasStateParksTrails/MapServer/0",
    "sourceType": "official TPWD state park trail ArcGIS lines mark TrailUse biking or multi-use only without MTB designation; licence says not intended for profit",
    "reason": "no reusable MTB-specific feed: TPWD's State Parks Trails layer records TrailUse as biking or multi-use without a mountain-bike designation, and its licence states the data is not intended for profit, so mapped trails stay map-only."
  },
  "aland-ax": {
    "sourceId": "ax-visitaland-cycling",
    "name": "Visit Åland / Government of Åland — nature trail map and cycling strategy",
    "url": "https://visitaland.com/en/travel/maps-of-aland",
    "sourceType": "official tourism nature-trail ArcGIS map and government cycling strategy PDF; nature trails ban cycling and no MTB route-line dataset or open licence",
    "reason": "no reusable MTB route-line feed: Visit Åland's map shows hiking and nature trails where cycling is not allowed plus general road cycling routes, while the Åland cycling strategy is a PDF plan without route geometry, so mapped trails stay map-only."
  }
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

function harvestSwitzerland() {
  const gpkg = "/tmp/ch_mtb.gpkg";
  if (!existsSync(gpkg)) {
    execFileSync(
      "curl",
      [
        "-fsSL",
        "--max-time",
        "180",
        "-o",
        gpkg,
        "https://data.geo.admin.ch/ch.astra.mountainbikeland/mountainbikeland/mountainbikeland_2056.gpkg",
      ],
      { stdio: "inherit" },
    );
  }
  const feed = JSON.parse(
    execFileSync("python3", ["scripts/biking/read-swiss-gpkg.py", gpkg], {
      maxBuffer: 200 * 1024 * 1024,
    }).toString("utf8"),
  );
  console.log(`switzerland SchweizMobil named stages ${feed.routes.length}`);
  return {
    page: "https://data.geo.admin.ch/ch.astra.mountainbikeland/mountainbikeland/mountainbikeland_2056.gpkg",
    routes: feed.routes,
  };
}

async function harvestBolzano() {
  const base =
    "https://geoservices1.civis.bz.it/geoserver/p_bz-TransportNetwork/ows";
  const params = new URLSearchParams({
    service: "WFS",
    version: "2.0.0",
    request: "GetFeature",
    typeNames: "p_bz-TransportNetwork:Routes-MTB",
    outputFormat: "application/json",
    srsName: "EPSG:4326",
  });
  const text = curlText(`${base}?${params.toString()}`, 180);
  const j = JSON.parse(text);
  const features = j.features ?? [];
  console.log(`nord-est Alto Adige MTB features ${features.length}`);
  return {
    page: "https://data.civis.bz.it/dataset/percorsi-ciclabili-del-tirolo",
    routes: features.map((f) => {
      const p = f.properties ?? {};
      const geom = f.geometry ?? {};
      const segments =
        geom.type === "MultiLineString"
          ? (geom.coordinates ?? [])
          : geom.type === "LineString"
            ? [geom.coordinates ?? []]
            : [];
      return {
        name:
          p.MTB_NAME_DE ||
          p.MTB_NAME_IT ||
          `MTB route ${p.MTB_CODE ?? ""}`.trim(),
        segments,
        props: {
          code: p.MTB_CODE,
          nameIt: p.MTB_NAME_IT,
          nameDe: p.MTB_NAME_DE,
          difficulty: p.MTB_DIFF,
          difficultyDe: p.MTB_DIFF_DE,
          difficultyIt: p.MTB_DIFF_IT,
          singleDe: p.MTB_SINGLE_DE,
          link: p.MTB_LINK_DE,
          lengthM: p.LENGTH_GEOM,
        },
        url: "https://data.civis.bz.it/dataset/percorsi-ciclabili-del-tirolo",
      };
    }),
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

  const ch = harvestSwitzerland();
  const bolzano = await harvestBolzano();
  mergeSpec(
    {
      regionId: "switzerland",
      sourceId: "ch-astra-mountainbikeland",
      areaId: "switzerland-schweizmobil-mtb",
      areaName: "SchweizMobil Mountainbikeland routes",
      areaStatusBasis:
        "Bundesamt für Strassen ASTRA and SchweizMobil publish these route stages as Mountainbikeland Schweiz open government data.",
      accessNote:
        "Official Swiss Mountainbikeland route stage from SchweizMobil and ASTRA. Follow route signs, land rules and seasonal closures.",
      statusBasis: (r) => {
        const p = r.props ?? {};
        return `SchweizMobil records this as a ${p.routeType || "official"} MTB route stage${p.routeNumber ? ` (route ${p.routeNumber})` : ""}${p.technik ? `, technical difficulty ${p.technik}` : ""}.`;
      },
      summaryExtra: (r) =>
        `SchweizMobil ${r.props?.routeType || "MTB"} stage${r.props?.technik ? `, ${r.props.technik}` : ""}`,
      difficulty: (r) =>
        r.props?.technik
          ? { system: "official", value: `SchweizMobil ${r.props.technik}` }
          : null,
    },
    ch,
    OFFICIAL_SOURCES["ch-astra-mountainbikeland"],
  );
  mergeSpec(
    {
      regionId: "nord-est",
      sourceId: "it-bolzano-routes-mtb",
      areaId: "nord-est-bolzano-mtb",
      areaName: "Südtirol official MTB routes (Routes-MTB)",
      areaStatusBasis:
        "Provincia Autonoma di Bolzano publishes Routes-MTB as the official MTB tours layer in its open-data transport network under CC0.",
      accessNote:
        "Official South Tyrol MTB route from the Provincia Autonoma di Bolzano Routes-MTB layer. Follow signs, land rules and closures.",
      statusBasis: (r) => {
        const p = r.props ?? {};
        return `Provincia Autonoma di Bolzano Routes-MTB lists this as official MTB route${p.code ? ` no. ${p.code}` : ""}${p.difficultyDe ? `, difficulty ${p.difficultyDe}` : ""}.`;
      },
      summaryExtra: (r) =>
        `South Tyrol MTB route${r.props?.difficultyDe ? `, ${r.props.difficultyDe}` : ""}`,
      difficulty: (r) =>
        r.props?.difficultyDe
          ? { system: "official", value: `Südtirol MTB ${r.props.difficultyDe}` }
          : null,
    },
    bolzano,
    OFFICIAL_SOURCES["it-bolzano-routes-mtb"],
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
    if (regionId === "switzerland") {
      carriedSourceId = "ch-astra-mountainbikeland";
      check = {
        sourceType: "official SchweizMobil Mountainbikeland stages (ASTRA open data) plus OpenStreetMap map fallback for gaps",
        scope: `Official SchweizMobil Mountainbikeland stages cover ${officialCount} published trails; the other ${mapOnly} mapped Switzerland trails stay map-only.`,
      };
    } else if (regionId === "nord-est") {
      carriedSourceId = "it-bolzano-routes-mtb";
      check = {
        sourceType: "official Provincia Autonoma di Bolzano Routes-MTB mountain-bike routes plus OpenStreetMap map fallback for gaps",
        scope: `Official South Tyrol Routes-MTB routes cover ${officialCount} published trails; the other ${mapOnly} mapped Nord-Est trails stay map-only.`,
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
