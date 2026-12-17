#!/usr/bin/env node
/**
 * Official-first checks and harvest for the tenth queue batch: the first 25
 * admin-1 regions in queue order — Andorra (7 parishes), Liechtenstein
 * (11 municipalities), Luxembourg (Diekirch and Grevenmacher) and Cyprus
 * (5 districts).
 *
 * Two open official route-line feeds pass the checks:
 * - Amt für Tiefbau und Geoinformation (LLV) Liechtenstein WFS
 *   `ms:li.atg.radrouten-liechtenstein` (OGD BY – CC BY); the 3
 *   "Mountainbike Liechtenstein" routes are published. The fourth feature,
 *   Rheindammradweg, is a road cycle route and is excluded.
 * - data.public.lu "Sentiers cyclables: Circuits VTT" / geoportail.lu
 *   Pistes_VTT (CC0 1.0); 26 of the 37 named routes lie mostly in the two
 *   queued districts Diekirch (18) and Grevenmacher (8). Routes in the
 *   unqueued Luxembourg district are outside this admin-1 batch.
 *
 * All 13 Liechtenstein and Luxembourg admin-1 regions withhold OpenStreetMap
 * map-only fill. Routes are assigned to the municipality/district that
 * contains most vertices of the official line. Andorra and Cyprus record
 * their official-source checks and keep the OpenStreetMap map fallback.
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
  "ad-ordino",
  "ad-canillo",
  "ad-encamp",
  "ad-la-massana",
  "ad-sant-julia-de-loria",
  "ad-escaldes-engordany",
  "ad-andorra-la-vella",
  "li-triesen",
  "li-schaan",
  "li-triesenberg",
  "li-balzers",
  "li-planken",
  "li-eschen",
  "li-mauren",
  "li-schellenberg",
  "li-ruggell",
  "li-vaduz",
  "li-gamprin",
  "lu-diekirch",
  "lu-grevenmacher",
  "cy-larnaca",
  "cy-famagusta",
  "cy-nicosia",
  "cy-limassol",
  "cy-paphos",
];
const LI_REGION_IDS = REGIONS.filter((id) => id.startsWith("li-"));
const LU_REGION_IDS = REGIONS.filter((id) => id.startsWith("lu-"));

const LI_SOURCE_ID = "li-llv-radrouten";
const LU_SOURCE_ID = "lu-data-public-vtt";

const OFFICIAL_SOURCES = {
  [LI_SOURCE_ID]: {
    name: "Amt für Tiefbau und Geoinformation (LLV), Liechtenstein — Radrouten Liechtenstein / Mountainbike Liechtenstein",
    url: "https://service.geo.llv.li/service/wfs?service=WFS&version=2.0.0&request=GetFeature&typeNames=ms:li.atg.radrouten-liechtenstein",
    tier: 3,
    licence: "CC-BY-4.0",
    licenceUrl: "https://service.geo.llv.li/download/ogd.txt",
    attribution: "Amt für Tiefbau und Geoinformation (LLV), Liechtenstein",
    retrieved: DATE,
    reusable: true,
    note: "LLV open WFS layer ms:li.atg.radrouten-liechtenstein (Rad- und Mountainbikerouten Liechtenstein) under OGD BY – CC BY. GeoJSON has 4 features: 3 named Mountainbike Liechtenstein routes and the road cycle route Rheindammradweg (art Radroute FL, excluded). Retrieved 2026-12-17.",
  },
  [LU_SOURCE_ID]: {
    name: "Ministère de l'Économie – Direction générale du tourisme, Luxembourg — Sentiers cyclables: Circuits VTT",
    url: "https://data.public.lu/fr/datasets/sentiers-cyclables-circuits-vtt/",
    tier: 3,
    licence: "CC0-1.0",
    licenceUrl: "https://creativecommons.org/publicdomain/zero/1.0/",
    attribution: "Ministère de l'Économie – Direction générale du tourisme, Luxembourg / data.public.lu / geoportail.lu",
    retrieved: DATE,
    reusable: true,
    note: "data.public.lu Circuits VTT / geoportail.lu Pistes_VTT GeoJSON under CC0 1.0. 50 LineStrings grouped into 37 named routes after joining segments with the same name. 26 routes are assigned to the queued districts Diekirch (18) and Grevenmacher (8); 11 lie in the unqueued Luxembourg district. Retrieved 2026-12-17.",
  },
};

const ANDORRA_CHECK = {
  name: "Andorra Turisme / Visit Andorra MTB routes / IDE Andorra Cartografia",
  url: "https://visitandorra.com/en/nature-sports/search/mountain-biking-routes-in-andorra",
  sourceType:
    "Visit Andorra lists named MTB routes with per-route GPX and the IDE Andorra geoportal has no BTT route layer; the site reserves all rights and the geoportal legal notice bars reproduction without authorisation",
  reason:
    "no reusable MTB route-line feed: named MTB routes have per-route GPX on Visit Andorra under all-rights-reserved terms, and the IDE Andorra geoportal publishes no BTT route layer or open bulk feed",
};
const CYPRUS_CHECK = {
  name: "Cyprus Deputy Ministry of Tourism — Cycling routes / data.gov.cy",
  url: "https://www.visitcyprus.com/discover-cyprus/routes/cycling-routes-routes",
  sourceType:
    "VisitCyprus publishes 23 named Mountain Bike routes with per-route GPX under all-rights-reserved terms; data.gov.cy has CC BY 4.0 walking nature trails and road cycleways, not MTB routes",
  reason:
    "no reusable MTB route-line feed: VisitCyprus lists 23 Mountain Bike routes with per-route GPX under all-rights-reserved terms, and the open portal has only walking nature trails and road cycleways",
};

const CHECKS = {};
for (const id of REGIONS.filter((r) => r.startsWith("ad-"))) {
  CHECKS[id] = { ...ANDORRA_CHECK, sourceId: `${id}-official-check` };
}
for (const id of REGIONS.filter((r) => r.startsWith("cy-"))) {
  CHECKS[id] = { ...CYPRUS_CHECK, sourceId: `${id}-official-check` };
}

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
function cleanPath(points) {
  const out = [];
  for (const pt of points) {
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

/* ── Natural Earth admin-1 polygons: point-in-polygon assignment ─────────── */
function loadAdminFeatures(iso) {
  const ne = readFeed("/tmp/batch9_feeds/ne_admin1.geojson");
  return (ne.features ?? []).filter((f) => f.properties?.iso_a2 === iso);
}
function inRing(x, y, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0];
    const yi = ring[i][1];
    const xj = ring[j][0];
    const yj = ring[j][1];
    const hit = yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi;
    if (hit) inside = !inside;
  }
  return inside;
}
function inFeature(x, y, feature) {
  const g = feature.geometry;
  if (!g) return false;
  const polys = g.type === "Polygon" ? [g.coordinates] : g.type === "MultiPolygon" ? g.coordinates : [];
  return polys.some(
    (poly) =>
      inRing(x, y, poly[0]) &&
      !(poly.slice(1) ?? []).some((hole) => inRing(x, y, hole)),
  );
}
function majorityRegion(points, features, nameToId) {
  const counts = new Map();
  for (const pt of points) {
    if (!Array.isArray(pt) || pt.length < 2) continue;
    const lon = Number(pt[0]);
    const lat = Number(pt[1]);
    for (const f of features) {
      if (inFeature(lon, lat, f)) {
        const name = f.properties?.name;
        if (name) counts.set(name, (counts.get(name) ?? 0) + 1);
      }
    }
  }
  let best = null;
  let n = 0;
  for (const [name, c] of counts) {
    if (c > n) {
      best = name;
      n = c;
    }
  }
  return {
    name: best,
    id: best ? nameToId.get(nameKey(best)) ?? null : null,
    share: points.length ? n / points.length : 0,
  };
}
const LI_ID_BY_NAME = new Map(LI_REGION_IDS.map((id) => [nameKey(regionMeta.get(id).region), id]));
const LU_ID_BY_NAME = new Map(LU_REGION_IDS.map((id) => [nameKey(regionMeta.get(id).region), id]));

function harvestLiechtenstein() {
  const features = loadAdminFeatures("LI");
  const j = readFeed("/tmp/batch10_feeds/li_radrouten.json");
  const all = (j.features ?? []).filter((f) => f.geometry);
  const mtb = all.filter((f) => String(f.properties?.art ?? "").trim() === "Mountainbike Liechtenstein");
  const excluded = all.filter((f) => !mtb.includes(f)).map((f) => String(f.properties?.name ?? "").trim());
  const byRegion = {};
  for (const f of mtb) {
    const p = f.properties ?? {};
    const segments = geomSegments(f.geometry);
    const pts = segments.flat();
    const assign = majorityRegion(pts, features, LI_ID_BY_NAME);
    if (!assign.id || !REGIONS.includes(assign.id)) {
      console.log(`LLV route ${p.name}: skipped, no queued municipality majority (${assign.name ?? "none"})`);
      continue;
    }
    (byRegion[assign.id] ??= []).push({
      name: String(p.name ?? "").replace(/\s+/g, " ").trim(),
      segments,
      props: {
        art: p.art,
        startort: p.startort,
        zielort: p.zielort,
        laenge: p.laenge,
        aufstieg: p.aufstieg,
        abstieg: p.abstieg,
        updatedon: p.updatedon,
        majority: assign.name,
        majorityShare: Number(assign.share.toFixed(3)),
      },
    });
  }
  console.log(
    `Liechtenstein LLV routes ${all.length}: Mountainbike Liechtenstein ${mtb.length}, excluded ${excluded.length} (${excluded.join(", ") || "none"})`,
  );
  for (const [id, routes] of Object.entries(byRegion)) {
    console.log(`  ${id}: ${routes.length} official MTB route(s) (${routes.map((r) => r.name).join("; ")})`);
  }
  return { byRegion };
}

function harvestLuxembourg() {
  const features = loadAdminFeatures("LU");
  const j = readFeed("/tmp/batch10_feeds/lu_vtt.geojson");
  const lines = (j.features ?? []).filter(
    (f) => f.geometry?.type === "LineString" || f.geometry?.type === "MultiLineString",
  );
  const rawGroups = new Map();
  for (const f of lines) {
    const raw = String(f.properties?.name ?? "").replace(/\s+/g, " ").trim();
    if (!raw) continue;
    if (!rawGroups.has(raw)) rawGroups.set(raw, []);
    rawGroups.get(raw).push(f);
  }
  const seen = new Set();
  const byRegion = {};
  const skipped = [];
  for (const [raw, feats] of rawGroups) {
    let display = raw.replace(/^Pistes_VTT\s*:\s*/i, "").trim() || raw;
    if (nameKey(display) === "grevenmacher") display = "Grevenmacher VTT";
    display = uniqueName(display, "Luxembourg", seen);
    const segments = feats.flatMap((f) => geomSegments(f.geometry));
    const pts = segments.flat();
    const assign = majorityRegion(pts, features, LU_ID_BY_NAME);
    if (!assign.id || !REGIONS.includes(assign.id)) {
      skipped.push({ name: display, district: assign.name ?? "outside", km: Number(lenKm(stitch(segments)).toFixed(1)) });
      continue;
    }
    (byRegion[assign.id] ??= []).push({
      name: display,
      segments,
      props: {
        rawName: raw,
        segmentsCount: feats.length,
        mapId: feats[0].properties?.map_id ?? null,
        majority: assign.name,
        majorityShare: Number(assign.share.toFixed(3)),
      },
    });
  }
  console.log(
    `Luxembourg Circuits VTT line features ${lines.length}, named routes ${rawGroups.size}; assigned Diekirch ${byRegion["lu-diekirch"]?.length ?? 0}, Grevenmacher ${byRegion["lu-grevenmacher"]?.length ?? 0}; skipped ${skipped.length} (${skipped.map((s) => `${s.name} [${s.district}, ${s.km} km]`).join("; ")})`,
  );
  return { byRegion, skipped };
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
  const note = `Official harvest: ${result.routes.length} routes from ${sourceObj.name} (${added} added, ${upgraded} mapped trails upgraded official, ${rejected} rejected); ${withheldMapOnly} OpenStreetMap map-only trails withheld so the region has no map fill.`;
  if (!rec.method.includes(note)) rec.method = `${rec.method} ${note}`;
  writeJson(recFile, rec);
  writeJson(geoFile, geo);
  console.log(
    `${regionId}/${sourceId}: routes ${result.routes.length}, added ${added}, upgraded ${upgraded}, rejected ${rejected}, map-only withheld ${withheldMapOnly}, total ${rec.trails.length}, official ${officialCount}`,
  );
}

function withholdNoRoute(regionId, sourceObj) {
  const recFile = path.join("data/biking/records", `${regionId}.json`);
  const geoFile = path.join("data/biking/geometry", `${regionId}.json`);
  const rec = JSON.parse(readFileSync(recFile, "utf8"));
  const geo = JSON.parse(readFileSync(geoFile, "utf8"));
  geo.lines ??= {};
  if (rec.trails.every((t) => t.accessKind === "official") && rec.method.includes("Official source check")) {
    console.log(`${regionId}: official source covers region, already withheld; total ${rec.trails.length}`);
    return;
  }
  const mapOnly = rec.trails.filter((t) => t.accessKind !== "official");
  for (const t of mapOnly) {
    rec.rejected.push({
      name: t.name,
      reason: "OpenStreetMap map-only trail withheld because the region has an official source",
    });
    delete geo.lines[t.id];
  }
  const officialLeft = rec.trails.filter((t) => t.accessKind === "official");
  rec.trails = officialLeft;
  rec.areas = rec.areas.filter(
    (a) => a.accessKind === "official" && rec.trails.some((t) => t.parentAreaId === a.id),
  );
  for (const a of rec.areas) {
    a.trails = rec.trails.filter((t) => t.parentAreaId === a.id).length;
  }
  rec.generated = DATE;
  const note = `Official source check: ${sourceObj.name} covers this region but publishes no Mountainbike/MTB route assigned to it; ${mapOnly.length} OpenStreetMap map-only trails withheld so the region has no map fill.`;
  if (!rec.method.includes(note)) rec.method = `${rec.method} ${note}`;
  writeJson(recFile, rec);
  writeJson(geoFile, geo);
  console.log(
    `${regionId}: official source covers region, 0 routes assigned; map-only withheld ${mapOnly.length}; total ${rec.trails.length}`,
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
  /* Existing published records win: a new admin-1 trail that repeats an
     existing country/region record at the same name and point stays in the
     audit list, so no existing published record is removed or changed. */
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
for (const id of LI_REGION_IDS) {
  OFFICIAL_LEDGER[id] = {
    sourceId: LI_SOURCE_ID,
    sourceType:
      "official LLV Liechtenstein open WFS Radrouten Liechtenstein layer (Mountainbike Liechtenstein routes, OGD BY – CC BY); no OpenStreetMap map fill",
    scope: (official) =>
      `Official LLV Liechtenstein Radrouten layer covers this municipality with ${official} published Mountainbike Liechtenstein route(s); all map-only fill was withheld because the region has an official source.`,
  };
}
for (const id of LU_REGION_IDS) {
  OFFICIAL_LEDGER[id] = {
    sourceId: LU_SOURCE_ID,
    sourceType:
      "official data.public.lu / geoportail.lu Circuits VTT layer (CC0 1.0), routes assigned by line majority to the district; no OpenStreetMap map fill",
    scope: (official) =>
      `Official Luxembourg Circuits VTT layer covers this district with ${official} published named VTT route(s); all map-only fill was withheld because the region has an official source.`,
  };
}

function main() {
  for (const regionId of REGIONS) {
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
      note: `Official-first check ${DATE}: ${c.reason}`,
    };
  }

  const li = harvestLiechtenstein();
  const liSource = OFFICIAL_SOURCES[LI_SOURCE_ID];
  for (const regionId of LI_REGION_IDS) {
    const meta = regionMeta.get(regionId);
    const routes = li.byRegion[regionId] ?? [];
    if (!routes.length) {
      withholdNoRoute(regionId, liSource);
      continue;
    }
    mergeSpec(
      {
        regionId,
        sourceId: LI_SOURCE_ID,
        areaId: `${regionId}-mountainbike-liechtenstein`,
        areaName: `${meta.region} official Mountainbike Liechtenstein routes`,
        areaStatusBasis:
          "Amt für Tiefbau und Geoinformation (LLV) publishes Radrouten Liechtenstein and Mountainbike Liechtenstein on the open LLV geodata WFS under OGD BY – CC BY; each route is assigned to the municipality that contains most vertices of its line.",
        accessNote:
          "Official Liechtenstein Mountainbike Liechtenstein route from the LLV open WFS. Follow signs and land rules.",
        statusBasis: (r) =>
          `Amt für Tiefbau und Geoinformation (LLV) lists this as a ${r.props?.art || "Mountainbike Liechtenstein"} route${r.props?.startort ? ` starting at ${r.props.startort}` : ""}${r.props?.laenge ? `, ${Number(r.props.laenge).toLocaleString("en-US")} m listed length` : ""}${r.props?.aufstieg ? `, ${r.props.aufstieg} m ascent` : ""}${r.props?.updatedon ? `, updated ${r.props.updatedon}` : ""}.`,
        summaryExtra: (r) =>
          `Mountainbike Liechtenstein route${r.props?.startort ? ` starting at ${r.props.startort}` : ""}`,
      },
      { routes },
      liSource,
    );
  }

  const lu = harvestLuxembourg();
  const luSource = OFFICIAL_SOURCES[LU_SOURCE_ID];
  for (const regionId of LU_REGION_IDS) {
    const meta = regionMeta.get(regionId);
    const routes = lu.byRegion[regionId] ?? [];
    if (!routes.length) {
      withholdNoRoute(regionId, luSource);
      continue;
    }
    mergeSpec(
      {
        regionId,
        sourceId: LU_SOURCE_ID,
        areaId: `${regionId}-circuits-vtt`,
        areaName: `${meta.region} official Luxembourg Circuits VTT routes`,
        areaStatusBasis:
          "Ministère de l'Économie – Direction générale du tourisme publishes Sentiers cyclables: Circuits VTT on data.public.lu under CC0 1.0; each route is assigned to the district that contains most vertices of its line.",
        accessNote:
          "Official Luxembourg Circuits VTT route from data.public.lu / geoportail.lu. Follow signs and land rules.",
        statusBasis: (r) =>
          `Ministère de l'Économie – Direction générale du tourisme publishes this named Pistes_VTT circuit in the national Circuits VTT layer on data.public.lu (CC0 1.0)${r.props?.segmentsCount > 1 ? `; ${r.props.segmentsCount} line segments with the same name were joined into one route` : ""}.`,
        summaryExtra: (r) =>
          `Luxembourg Circuits VTT route${r.props?.segmentsCount > 1 ? `, ${r.props.segmentsCount} segments joined` : ""}`,
      },
      { routes },
      luSource,
    );
  }

  overlapFilter();

  for (const regionId of REGIONS) {
    const rec = JSON.parse(readFileSync(`data/biking/records/${regionId}.json`, "utf8"));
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
    const rec = JSON.parse(readFileSync(`data/biking/records/${regionId}.json`, "utf8"));
    const official = rec.trails.filter((t) => t.accessKind === "official").length;
    console.log(
      `${regionId}: trails ${rec.trails.length}, official ${official}, mapOnly ${rec.trails.length - official}, withheld ${rec.rejected.length}, areas ${rec.areas.length}`,
    );
  }
  console.log("LEDGER COUNTS", JSON.stringify(ledger.counts));
}
main();
