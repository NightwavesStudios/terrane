#!/usr/bin/env node
/**
 * Official-first checks and official harvest for the second 15-region queue
 * batch (2026-12-16). Kartverket Turrutebasen (Nord-Norge) and DOC Tracks
 * Open Data (New Zealand) supply named MTB route lines; the other regions
 * record their official-source check and keep the OpenStreetMap map fallback.
 * Cross-region duplicates at the same name and point are withheld in the new
 * worksheets so older published records are not changed.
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
  "bangladesh",
  "kansai",
  "us-georgia",
  "us-illinois",
  "us-washington",
  "uganda",
  "centro",
  "vatican-va",
  "northwest-territories",
  "us-colorado",
  "madagascar",
  "new-zealand",
  "nord-norge",
  "nepal",
  "congo-democratic-republic",
];

const OFFICIAL_SOURCES = {
  "no-kartverket-turrutebasen-nord-norge": {
    name: "Kartverket — Turrutebasen (Sykkelrute WFS, Nord-Norge)",
    url: "https://wfs.geonorge.no/skwms1/wfs.turogfriluftsruter?service=WFS&version=2.0.0&request=GetFeature&typeNames=app:Sykkelrute",
    tier: 3,
    licence: "CC-BY-4.0",
    licenceUrl: "https://creativecommons.org/licenses/by/4.0/",
    attribution: "Kartverket",
    retrieved: DATE,
    reusable: true,
    note: "Turrutebasen machine-readable WFS (app:Sykkelrute). Bbox set to the queue region Nord-Norge; filtered to spesialSykkelrutetype 2 (MTB off-road) and 3 (alpine/facility cycling) and grouped by route name. Retrieved 2026-12-16.",
  },
  "nz-doc-tracks-mtb": {
    name: "Department of Conservation (DOC) — DOC Tracks Open Data (MTB-graded tracks)",
    url: "https://doc-deptconservation.opendata.arcgis.com/datasets/8de802e1239c4906947c3b4b8a98c1e3/about",
    tier: 3,
    licence: "CC-BY-4.0",
    licenceUrl: "https://creativecommons.org/licenses/by/4.0/",
    attribution: "Department of Conservation (DOC), New Zealand",
    retrieved: DATE,
    reusable: true,
    note: "DOC Tracks Open Data FeatureServer layer 0; filtered to WEB_MTB_CATEGORY present and USER_STATUS OPEN (312 of 319 MTB-graded named tracks); geometry and names retrieved 2026-12-16.",
  },
};

const CHECKS = {
  bangladesh: {
    sourceId: "bd-bfis-geoportal",
    name: "Bangladesh Forest Department / BFIS GeoPortal and NSDI — forest and land layers",
    url: "http://geoportal.bforest.gov.bd/",
    sourceType: "official forest/land-cover geoportal; no accessible named MTB route-line feed",
    reason:
      "no accessible named route-line feed: BFIS and NSDI geoportals hold forest/land-cover and infrastructure layers only, with no trail lines.",
  },
  kansai: {
    sourceId: "jp-mlit-kinki-cycle-route",
    name: "MLIT Kinki Regional Development Bureau — Pacific Coast Cycling Road KML and prefectural cycling maps",
    url: "https://www.kkr.mlit.go.jp/road/pcr/map",
    sourceType: "official road-cycling KML and prefectural PDF maps; no MTB route-line feed",
    reason:
      "no accessible named MTB route-line feed: the MLIT KML is one on-road Pacific Coast cycle route and prefectural cycling routes are PDFs or web maps without MTB lines.",
  },
  "us-georgia": {
    sourceId: "us-ga-dnr-wma-trails",
    name: "Georgia DNR Wildlife Resources — WMA Trails (Bike yes/no)",
    url: "https://gis-gadnrwrd.opendata.arcgis.com/maps/f5fa9e43dabf4e11977daa78b6698bb7",
    sourceType: "official GADNR WMA ArcGIS trail lines with Bike yes/no; no licence or MTB designation; State Parks PDFs only",
    reason:
      "no reusable MTB route-line feed: the GADNR WMA layer marks Bike yes/no only (no MTB designation or stated licence), and Georgia State Parks publishes PDF maps only; mapped trails stay map-only.",
  },
  "us-illinois": {
    sourceId: "us-il-idot-bike-inventory",
    name: "Illinois DOT — Bicycle Facility Inventory System (off-road unpaved trails)",
    url: "https://idot.illinois.gov/transportation-system/transportation-management/planning/active-transport-projects/bike-plan/bicycle-facility-inventory-system.html",
    sourceType: "official IDOT bicycle facility inventory; no MTB designation or IDNR trail-line feed",
    reason:
      "no MTB route-line feed: IDOT's inventory lists off-road unpaved facilities without a mountain-bike designation or formal open licence, and IDNR publishes PDF maps only; mapped trails stay map-only.",
  },
  "us-washington": {
    sourceId: "us-wa-state-parks-trails",
    name: "Washington State Parks / Recreation and Conservation Office — trails databases",
    url: "https://geo.wa.gov/datasets/wa-stateparks::parks-trails",
    sourceType: "official state trails ArcGIS layers with bicycle permission; no MTB designation or open licence",
    reason:
      "no MTB-designated route-line feed harvested: Washington State Parks and RCO layers mark bicycle permission only with custom licence terms, so the mapped trails stay map-only.",
  },
  uganda: {
    sourceId: "ug-nfa-geoportal",
    name: "National Forestry Authority Uganda — GIS, Mapping and Inventory",
    url: "https://nfa.go.ug/gis-mapping-inventory",
    sourceType: "official forest-reserve GIS and tourism geoportal; no trail-line feed",
    reason:
      "no accessible named route-line feed: NFA offers only a forest-reserve shapefile and the national geoportal holds park boundaries without trails.",
  },
  centro: {
    sourceId: "it-centro-toscana-mtb-kmz",
    name: "Regione Toscana / Emilia-Romagna — hiking and MTB itinerary pages",
    url: "https://www.regione.toscana.it/itinerario-naturalistico-toscano",
    sourceType: "official regional pages with per-itinerary MTB KMZ/GPX; no single reusable route-line feed",
    reason:
      "no reusable MTB route-line feed: Toscana publishes individual MTB itinerary KMZ files without a stated licence, and regional trail WFS/shapefiles are pedestrian/CAI routes only; mapped trails stay map-only.",
  },
  "vatican-va": {
    sourceId: "none-vatican-va",
    name: "No official trail source — Vatican City State",
    url: "https://www.vaticanstate.va/",
    sourceType: "no official trail source found; no accessible named route-line feed",
    reason:
      "no official trail source: no Vatican trail or cycling geodata portal exists and the map fallback returned no trails.",
  },
  "northwest-territories": {
    sourceId: "ca-nwt-geomatics-roads",
    name: "GNWT Centre for Geomatics / Parks Canada — NWT Roads and Trails APCA",
    url: "https://services1.arcgis.com/ZIL9uO234SBBPGL7/ArcGIS/rest/services/Northwest_Territories_Roads/FeatureServer/2",
    sourceType: "official NWT roads feature service with trail code and Parks Canada trail layer; no cycling/MTB designation",
    reason:
      "no MTB route-line feed: the NWT roads layer includes a generic RTRLLIN trail code without cycling/MTB attributes and Parks Canada has 0 trail features in the NWT bbox; mapped trails stay map-only.",
  },
  "us-colorado": {
    sourceId: "us-co-cotrex-trails",
    name: "Colorado Parks and Wildlife — COTREX Trails / CPW Trail Segments",
    url: "https://geodata.colorado.gov/datasets/CPW::cotrex-trails-1",
    sourceType: "official COTREX/CPW ArcGIS trail lines with bicycle permission; no MTB-specific designation",
    reason:
      "no MTB-specific route-line feed harvested: COTREX and CPW trail layers mark bicycle permission only (no mountain-bike grade or designation) under custom licence terms; mapped trails stay map-only.",
  },
  madagascar: {
    sourceId: "mg-parcs-madagascar-circuits",
    name: "Madagascar National Parks — park circuits; protectedareas.mg",
    url: "https://parcs-madagascar.com/en/parc/tsingy-de-bemaraha-2",
    sourceType: "official park web pages with circuit tables; no route-line feed",
    reason:
      "no accessible named route-line feed: Madagascar National Parks lists park circuits as HTML tables without geometry or GPX/KMZ, and Andohahela's bicycle trail is text only.",
  },
  nepal: {
    sourceId: "np-survey-geoportal",
    name: "Survey Department National Geoportal / DNPWC — park pages",
    url: "https://nationalgeoportal.gov.np/",
    sourceType: "official geoportal and park web pages; no trail-line feed",
    reason:
      "no accessible named route-line feed: the national geoportal holds boundaries and topography, and DNPWC park pages list trails as plain text without GPX/KML.",
  },
  "congo-democratic-republic": {
    sourceId: "cd-iccn-protected-areas",
    name: "ICCN / CARPE — protected areas and forest layers",
    url: "https://carpe-worldresources.opendata.arcgis.com/",
    sourceType: "official protected-area/forest portals; no trail-line feed",
    reason:
      "no accessible named route-line feed: ICCN and CARPE portals publish protected-area polygons and forest layers only, with no trail or cycling lines.",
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

async function harvestNordNorge() {
  const base = "https://wfs.geonorge.no/skwms1/wfs.turogfriluftsruter";
  const groups = new Map();
  let raw = 0;
  for (let start = 0; start < 5000; start += 1000) {
    const url =
      `${base}?service=WFS&version=2.0.0&request=GetFeature&typeNames=app:Sykkelrute` +
      `&bbox=7.8402,64.93917,33.63965,72.4056,EPSG:4326&startIndex=${start}&count=1000`;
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
  console.log(`nord-norge WFS raw ${raw} offroad groups ${groups.size}`);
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

async function harvestNzDoc() {
  const base =
    "https://services1.arcgis.com/3JjYDyG3oajxU6HO/arcgis/rest/services/DOC_Tracks_Open_Data/FeatureServer/0/query";
  const where =
    "CharName9='WEB_MTB_CATEGORY' AND CharValue9 IS NOT NULL AND CharName2='USER_STATUS' AND CharValue2='OPEN'";
  const params = new URLSearchParams({
    where,
    outFields:
      "TechObjectName,FlocID,SubObjectType,CharValue9,CharValue8,CharValue3",
    returnGeometry: "true",
    outSR: "4326",
    resultRecordCount: "2000",
    f: "json",
  });
  const text = curlText(`${base}?${params.toString()}`, 120);
  const j = JSON.parse(text);
  if (j.error) throw new Error(JSON.stringify(j.error));
  const features = j.features ?? [];
  console.log(`new-zealand DOC features ${features.length}`);
  return {
    page: "https://doc-deptconservation.opendata.arcgis.com/datasets/8de802e1239c4906947c3b4b8a98c1e3/about",
    routes: features.map((f) => {
      const a = f.attributes ?? {};
      const paths = f.geometry?.paths ?? [];
      return {
        name: a.TechObjectName,
        segments: paths,
        props: {
          grade: a.CharValue9,
          duration: a.CharValue8,
          subtype: a.SubObjectType,
          floc: a.FlocID,
          category: a.CharValue3,
        },
        url: "https://doc-deptconservation.opendata.arcgis.com/datasets/8de802e1239c4906947c3b4b8a98c1e3/about",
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

  const nord = await harvestNordNorge();
  const nz = await harvestNzDoc();
  mergeSpec(
    {
      regionId: "nord-norge",
      sourceId: "no-kartverket-turrutebasen-nord-norge",
      areaId: "nord-norge-kartverket-offroad",
      areaName: "Kartverket Turrutebasen off-road cycling routes (Nord-Norge)",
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
    nord,
    OFFICIAL_SOURCES["no-kartverket-turrutebasen-nord-norge"],
  );
  mergeSpec(
    {
      regionId: "new-zealand",
      sourceId: "nz-doc-tracks-mtb",
      areaId: "new-zealand-doc-mtb-tracks",
      areaName: "DOC tracks with mountain-bike grades",
      areaStatusBasis:
        "DOC Tracks Open Data assigns a published WEB_MTB_CATEGORY grade to each of these named tracks and marks the track user status OPEN.",
      accessNote:
        "Official Department of Conservation track with a published mountain-bike grade. Follow DOC signs, track rules and closures.",
      statusBasis: (r) => {
        const p = r.props ?? {};
        return `DOC Tracks Open Data assigns mountain-bike category ${p.grade}${p.subtype ? ` on a ${p.subtype}` : ""} to this named track (user status OPEN).`;
      },
      summaryExtra: (r) =>
        `DOC MTB grade ${r.props?.grade ?? "published"}`,
      difficulty: (r) =>
        r.props?.grade
          ? { system: "official", value: `DOC MTB ${r.props.grade}` }
          : null,
    },
    nz,
    OFFICIAL_SOURCES["nz-doc-tracks-mtb"],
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
    if (regionId === "nord-norge") {
      carriedSourceId = "no-kartverket-turrutebasen-nord-norge";
      check = {
        sourceType: "official Kartverket Turrutebasen WFS off-road cycling routes plus OpenStreetMap map fallback for gaps",
        scope: `Official Kartverket Turrutebasen off-road WFS routes cover ${officialCount} published trails; the other ${mapOnly} mapped Nord-Norge trails stay map-only.`,
      };
    } else if (regionId === "new-zealand") {
      carriedSourceId = "nz-doc-tracks-mtb";
      check = {
        sourceType: "official DOC Tracks Open Data MTB-graded tracks plus OpenStreetMap map fallback for gaps",
        scope: `Official DOC Tracks Open Data mountain-bike graded tracks cover ${officialCount} published trails; the other ${mapOnly} mapped New Zealand trails stay map-only.`,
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
