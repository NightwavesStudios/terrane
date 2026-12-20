#!/usr/bin/env node
/**
 * Official-first checks for the eighty-fourth queue batch: the last 4 Zambia
 * provinces (completing Zambia), 4 Brunei districts (completing Brunei), 16
 * Malaysia states and federal territories, 5 Singapore planning regions and
 * Maputo in Mozambique.
 *
 * Zambia, Brunei, Malaysia and Mozambique: no reusable official MTB
 * route-line feed was found; the checks are recorded per region.
 *
 * Singapore: the check found the official National Parks Board (NParks)
 * Central Nature Reserve Biking Route GeoJSON on data.gov.sg under the
 * Singapore Open Data Licence 1.0. Its 23 numbered sections (TRAIL_NAME 1 to
 * 23) join end to end into the 7 km Bukit Timah Mountain Bike Trail, and the
 * official NParks trail map PDF names those 23 sections. The 23 sections are
 * joined into one official trail in the North West region, and the
 * OpenStreetMap map-only fill for that region is withheld so the region has
 * no map fill.
 */
import { readFileSync, readdirSync, writeFileSync, existsSync } from "node:fs";
import path from "node:path";

const DATE = "2026-12-20";
const queue = JSON.parse(readFileSync("data/biking/crawl/queue.json", "utf8"));
const sources = JSON.parse(readFileSync("data/biking/sources.json", "utf8"));
const access = JSON.parse(readFileSync("data/biking/crawl/access.json", "utf8"));
const ledger = JSON.parse(readFileSync("data/biking/crawl/ledger.json", "utf8"));
const regionMeta = new Map(queue.regions.map((r) => [r.id, r]));

const REGIONS = [
  "zm-north-western",
  "zm-luapula",
  "zm-copperbelt",
  "zm-central-zambia",
  "bn-temburong",
  "bn-brunei-and-muara",
  "bn-tutong",
  "bn-belait",
  "my-sabah",
  "my-perlis",
  "my-kedah",
  "my-kelantan",
  "my-perak",
  "my-sarawak",
  "my-pulau-pinang",
  "my-selangor",
  "my-negeri-sembilan",
  "my-melaka",
  "my-johor",
  "my-pahang",
  "my-terengganu",
  "my-labuan",
  "my-kuala-lumpur",
  "my-putrajaya",
  "sg-south-west",
  "sg-central-singapore",
  "sg-south-east-singapore",
  "sg-north-east-singapore",
  "sg-north-west-singapore",
  "mz-maputo",
];

const CHECKS_BY_PREFIX = {
  zm: {
    name: "Zambia Tourism Agency portal, ZamStats statistics portal and OSM/HDX road datasets",
    url: "https://data.humdata.org/dataset/hotosm_zmb_roads",
    licence: "open-database-licence",
    licenceUrl: "https://data.humdata.org/dataset/hotosm_zmb_roads",
    reason:
      "no reusable MTB route-line feed: the Zambia Tourism Agency portal publishes event and destination pages such as the Susi Chuma Mountain Bike Challenge in text with no GPX or route geometry; no national open data portal with cycling route geometry was found; OSM/HDX road layers hold general roads only; private and community trail sites with GPX are not official",
    sourceType:
      "The Zambia Tourism Agency portal (zambiatourism.com) publishes destination and event pages, including the Kasanka Cycle Challenge and Susi Chuma Mountain Bike Challenge, in text with no downloadable GPX or route geometry; the national statistical portal (zamstats.gov.zm) holds statistics only and no national open data portal with cycling route geometry was found; OSM/HDX road layers hold general roads with no trail or cycling route layer; private and community trail sites such as Trailforks, Wikiloc and Komoot are not official",
  },
  bn: {
    name: "Brunei Open Data portal, Ministry of Primary Resources and Tourism and OSM/HDX road datasets",
    url: "https://data.humdata.org/dataset/hotosm_brn_roads",
    licence: "open-database-licence",
    licenceUrl: "https://data.humdata.org/dataset/hotosm_brn_roads",
    reason:
      "no reusable MTB route-line feed: the Brunei Open Data portal (data.gov.bn) holds government datasets with no cycling or mountain-bike route geometry; the Ministry of Primary Resources and Tourism (mofe.gov.bn) publishes destination pages and bruneitourism.com returned 403, with no GPX or KML route files found; OSM/HDX road layers hold general roads only; private and community trail sites with GPX are not official",
    sourceType:
      "The Brunei Open Data portal (data.gov.bn) holds government datasets and no cycling or mountain-bike route-line dataset was found; the Ministry of Primary Resources and Tourism (mofe.gov.bn) publishes destination information in text and bruneitourism.com returned 403, with no downloadable GPX or KML route files; OSM/HDX road layers hold general roads with no trail or cycling route layer; private and community trail sites such as Trailforks, Wikiloc and Komoot are not official",
  },
  my: {
    name: "Malaysia open data portal data.gov.my, Ministry of Tourism, Arts and Culture and OSM/HDX road datasets",
    url: "https://data.humdata.org/dataset/hotosm_mys_roads",
    licence: "open-database-licence",
    licenceUrl: "https://data.humdata.org/dataset/hotosm_mys_roads",
    reason:
      "no reusable MTB route-line feed: the Malaysia open data portal data.gov.my holds government datasets with no cycling or mountain-bike route geometry; the Ministry of Tourism, Arts and Culture (motac.gov.my) publishes destination information in text, malaysia.travel and sabahtourism.com returned 403, and no state or national MTB route-line feed was found; OSM/HDX road layers hold general roads only; private and community trail sites with GPX are not official",
    sourceType:
      "The Malaysia open data portal (data.gov.my) holds government datasets and no cycling or mountain-bike route-line dataset was found; the Ministry of Tourism, Arts and Culture (motac.gov.my) publishes destination information in text; malaysia.travel and sabahtourism.com returned 403; no national or state park operator route-line feed with GPX or KML route geometry was found; OSM/HDX road layers hold general roads with no trail or cycling route layer; private and community trail sites such as Trailforks, Wikiloc and Komoot are not official",
  },
  sg: {
    name: "Singapore open data portal data.gov.sg, National Parks Board and OSM/HDX road datasets",
    url: "https://data.gov.sg/",
    licence: "Singapore-Open-Data-Licence-1.0",
    licenceUrl: "https://data.gov.sg/open-data-licence",
    reason:
      "the official NParks Central Nature Reserve Biking Route GeoJSON on data.gov.sg covers the Bukit Timah Mountain Bike Trail in the North West region and is imported as official there; for this region the NParks park tracks and the LTA Cycling Path Network are urban park paths and road-side cycle paths, not mountain-bike trails, and no MTB route-line feed was found; OSM/HDX road layers hold general roads only; private and community trail sites with GPX are not official",
    sourceType:
      "The National Parks Board (NParks) publishes the Central Nature Reserve Biking Route GeoJSON on data.gov.sg under the Singapore Open Data Licence 1.0; its 23 numbered sections join into the 7 km Bukit Timah Mountain Bike Trail in the North West region. The NParks Tracks dataset and the LTA Cycling Path Network (also on data.gov.sg) hold urban park paths and road-side cycle paths, not mountain-bike trails; OSM/HDX road layers hold general roads with no trail or cycling route layer; private and community trail sites such as Trailforks, Wikiloc and Komoot are not official",
  },
  mz: {
    name: "Visit Mozambique (INATUR) tourism pages, Portal do Governo de Mocambique and OSM/HDX road datasets",
    url: "https://data.humdata.org/dataset/hotosm_moz_roads",
    licence: "open-database-licence",
    licenceUrl: "https://data.humdata.org/dataset/hotosm_moz_roads",
    reason:
      "no reusable MTB route-line feed: Visit Mozambique (INATUR) tourism pages describe cycling and national tourist routes in text only with no GPX or route geometry; the ANE road catalogue (catalogo.mozgis.gov.mz) holds general roads only; the official tourism and government sites did not respond to direct requests; OSM/HDX road layers hold general roads only; private and community trail sites with GPX are not official",
    sourceType:
      "Visit Mozambique (INATUR, I.P.) publishes cycling and national tourist route pages in text only, with no downloadable GPX or route geometry; the ANE road catalogue (catalogo.mozgis.gov.mz) holds general roads only; the official tourism and government sites did not respond to direct requests; OSM/HDX road layers hold general roads with no trail or cycling route layer; private and community trail sites such as Trailforks, Wikiloc and Komoot are not official",
  },
};

const CHECKS = {};
for (const id of REGIONS) {
  const c = CHECKS_BY_PREFIX[id.slice(0, 2)];
  if (!c) throw new Error(`no country check for ${id}`);
  CHECKS[id] = { ...c, sourceId: `${id}-official-check` };
}

CHECKS["sg-north-west-singapore"] = {
  name: "National Parks Board Singapore Central Nature Reserve Biking Route GeoJSON on data.gov.sg and OSM/HDX road datasets",
  url: "https://data.gov.sg/datasets/d_147e0d9d2f38453d2aa58d52716b78f1/view",
  licence: "Singapore-Open-Data-Licence-1.0",
  licenceUrl: "https://data.gov.sg/open-data-licence",
  reason:
    "official route-line feed found: NParks publishes the Central Nature Reserve Biking Route GeoJSON on data.gov.sg under the Singapore Open Data Licence 1.0; its 23 numbered sections join end to end into the 7 km Bukit Timah Mountain Bike Trail named on the official NParks trail map, and that trail is imported as official; OSM/HDX road layers hold general roads only; private and community trail sites with GPX are not official",
  sourceType:
    "official NParks Central Nature Reserve Biking Route GeoJSON on data.gov.sg (Singapore Open Data Licence 1.0) with the 23-section Bukit Timah Mountain Bike Trail published as one official trail; no OpenStreetMap map fill",
  sourceId: "sg-north-west-singapore-official-check",
};
const OFFICIAL_SOURCE_ID = "sg-nparks-cnr-biking-route";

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
function slugifyAscii(value) {
  return String(value ?? "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

async function loadSingaporeFeed() {
  const cached = "/tmp/sg_bike.geojson";
  if (existsSync(cached)) return JSON.parse(readFileSync(cached, "utf8"));
  const poll = await fetch(
    "https://api-open.data.gov.sg/v1/public/api/datasets/d_147e0d9d2f38453d2aa58d52716b78f1/poll-download",
  );
  const meta = await poll.json();
  const url = meta?.data?.url;
  if (!url) throw new Error("Singapore feed download URL missing");
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Singapore feed download failed: ${res.status}`);
  const feed = await res.json();
  writeFileSync(cached, JSON.stringify(feed));
  return feed;
}

function importSingaporeOfficial(feed) {
  const regionId = "sg-north-west-singapore";
  const meta = regionMeta.get(regionId);
  const recFile = `data/biking/records/${regionId}.json`;
  const geoFile = `data/biking/geometry/${regionId}.json`;
  if (!existsSync(recFile)) throw new Error(`${regionId}: worksheet missing; run the crawl first`);
  const rec = JSON.parse(readFileSync(recFile, "utf8"));
  const geo = JSON.parse(readFileSync(geoFile, "utf8"));
  geo.lines ??= {};

  const sourceName = "National Parks Board Singapore — Central Nature Reserve Biking Route (data.gov.sg)";
  const sourceUrl = "https://data.gov.sg/datasets/d_147e0d9d2f38453d2aa58d52716b78f1/view";
  const licenceUrl = "https://data.gov.sg/open-data-licence";
  const licence = "Singapore-Open-Data-Licence-1.0";
  const sourceLine = `Source: ${sourceName} — ${sourceUrl} (retrieved ${DATE}).`;
  const licenceLine = `Licence: ${licence} — ${licenceUrl}. National Parks Board Singapore.`;
  sources[OFFICIAL_SOURCE_ID] = {
    name: sourceName,
    url: sourceUrl,
    tier: 3,
    licence,
    licenceUrl,
    attribution: "National Parks Board Singapore",
    retrieved: DATE,
    reusable: true,
    note: `Singapore open data portal dataset Central Nature Reserve Biking Route (holder National Parks Board), Singapore Open Data Licence 1.0: GeoJSON line geometry of the mountain-biking route in the Central Nature Reserve, with numbered sections 1 to 23 that join end to end into the 7 km Bukit Timah Mountain Bike Trail named on the official NParks trail map PDF (https://www.nparks.gov.sg/visit/parks/bukit-timah-nature-reserve/activities/mountain-biking). Retrieved ${DATE}.`,
  };

  const segsOf = (g) => (g.type === "LineString" ? [g.coordinates] : g.coordinates);
  const roundPt = (p) => [Number(p[0].toFixed(5)), Number(p[1].toFixed(5))];
  const sectionParts = new Map();
  for (const f of feed.features) {
    const raw = String(f.properties?.TRAIL_NAME ?? "").trim();
    if (!/^\d+$/.test(raw)) continue;
    const n = Number(raw);
    if (n < 1 || n > 23) continue;
    if (!sectionParts.has(n)) sectionParts.set(n, []);
    for (const line of segsOf(f.geometry)) {
      if (Array.isArray(line) && line.length >= 2) {
        sectionParts.get(n).push(line.map(roundPt));
      }
    }
  }
  if (sectionParts.size !== 23) {
    throw new Error(`Singapore feed: expected 23 numbered trail sections, found ${sectionParts.size}`);
  }
  let line = [];
  let current = null;
  let skippedParts = 0;
  let maxGapM = 0;
  const nextEndpoints = (n) => {
    if (n >= 23) return null;
    const out = [];
    for (const p of sectionParts.get(n + 1)) out.push(p[0], p[p.length - 1]);
    return out;
  };
  const distToNext = (pt, eps) => {
    if (!eps) return 0;
    let m = Infinity;
    for (const e of eps) m = Math.min(m, geoDistKm(pt, e));
    return m;
  };
  for (let n = 1; n <= 23; n += 1) {
    const parts = sectionParts.get(n).slice();
    if (!parts.length) throw new Error(`Singapore feed: section ${n} has no line`);
    const eps = nextEndpoints(n);
    while (parts.length) {
      let best = null;
      for (let i = 0; i < parts.length; i += 1) {
        const p = parts[i];
        for (const rev of current ? [false, true] : [false]) {
          const start = rev ? p[p.length - 1] : p[0];
          const end = rev ? p[0] : p[p.length - 1];
          if (!current) {
            best = { i, rev, gapM: 0 };
            continue;
          }
          const gapM = geoDistKm(current, start) * 1000;
          if (gapM > 30) continue;
          if (eps) {
            const before = distToNext(current, eps) * 1000;
            const after = distToNext(end, eps) * 1000;
            if (after > 30 && after > before + 5) continue;
          }
          if (!best || gapM < best.gapM) best = { i, rev, gapM };
        }
      }
      if (!best) {
        skippedParts += parts.length;
        break;
      }
      const p = parts.splice(best.i, 1)[0];
      const oriented = best.rev ? p.slice().reverse() : p;
      if (current) {
        maxGapM = Math.max(maxGapM, best.gapM);
        line.push(...oriented.slice(1));
      } else {
        line.push(...oriented);
      }
      current = line[line.length - 1];
    }
  }
  const km = geoLineKm(line);
  if (km < 6.5 || km > 7.5) throw new Error(`Singapore trail length out of range: ${km}`);
  if (maxGapM > 30) throw new Error(`Singapore trail join gap too large: ${maxGapM.toFixed(1)} m`);
  console.log(
    `Singapore join: 23 sections, ${line.length} points, ${km.toFixed(2)} km, max gap ${maxGapM.toFixed(1)} m, ${skippedParts} parallel part(s) skipped`,
  );
  const trailId = "sg-north-west-bukit-timah-mtb";
  const areaId = "sg-north-west-bukit-timah";
  const trailName = "Bukit Timah Mountain Bike Trail";
  const areaName = "Bukit Timah Nature Reserve";
  const statusBasis =
    "National Parks Board (NParks) publishes the Bukit Timah Mountain Bike Trail page and the open Central Nature Reserve Biking Route GeoJSON on data.gov.sg under the Singapore Open Data Licence 1.0; the GeoJSON's 23 numbered sections join end to end into the 7 km trail in Bukit Timah Nature Reserve.";
  const accessNote =
    "Official NParks Bukit Timah Mountain Bike Trail from the Central Nature Reserve Biking Route GeoJSON on data.gov.sg (Singapore Open Data Licence 1.0). Free of charge; follow NParks signs and rules.";
  geo.lines = { [trailId]: line };
  const area = {
    id: areaId,
    slug: "bukit-timah-nature-reserve",
    name: areaName,
    kind: "riding-area",
    activities: ["mountain-biking"],
    accessKind: "official",
    status: "open",
    statusBasis,
    accessNote,
    trails: 1,
    source: { name: sourceName, url: sourceUrl, tier: 3, licence, retrieved: DATE },
    sourceLine,
    licenceLine,
  };
  const trail = {
    id: trailId,
    slug: slugifyAscii(trailName),
    name: trailName,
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
    statusBasis,
    accessNote,
    summary: `${trailName}, ${km.toFixed(1)} km official NParks mountain-bike trail in Bukit Timah Nature Reserve, joined from the 23 numbered sections in the NParks Central Nature Reserve Biking Route GeoJSON.`,
    accessSourceId: OFFICIAL_SOURCE_ID,
    sourceId: OFFICIAL_SOURCE_ID,
    sourceLine,
    licenceLine,
  };
  const mapOnly = rec.trails.filter((t) => t.accessKind !== "official");
  for (const t of mapOnly) {
    rec.rejected.push({
      name: t.name,
      reason: "OpenStreetMap map-only trail withheld because the region has an official source",
    });
  }
  rec.trails = [trail];
  rec.areas = [area];
  rec.generated = DATE;
  const note = `Official harvest: 1 route from ${sourceName} (1 added, 0 mapped trails upgraded official, 0 rejected); ${mapOnly.length} OpenStreetMap map-only trails withheld so the region has no map fill.`;
  if (!rec.method.includes(note)) rec.method = `${rec.method} ${note}`;
  geo.generated = DATE;
  geo.note =
    "One line per trail id. Coordinates are [lon, lat] at 5 decimals. The official Bukit Timah Mountain Bike Trail line is joined from the 23 numbered sections of the NParks Central Nature Reserve Biking Route GeoJSON on data.gov.sg (Singapore Open Data Licence 1.0).";
  writeJson(recFile, rec);
  writeJson(geoFile, geo);
  console.log(
    `${regionId}: official import done — ${trailName} ${km.toFixed(2)} km, ${line.length} points; map-only withheld ${mapOnly.length}, withheld total ${rec.rejected.length}`,
  );
}

const OFFICIAL_LEDGER = {
  "sg-north-west-singapore": {
    sourceId: OFFICIAL_SOURCE_ID,
    sourceType:
      "official NParks Central Nature Reserve Biking Route GeoJSON on data.gov.sg (Singapore Open Data Licence 1.0) with the 23-section Bukit Timah Mountain Bike Trail published as one official trail; no OpenStreetMap map fill",
    scope: (n) =>
      `Official NParks Central Nature Reserve Biking Route GeoJSON on data.gov.sg covers the Bukit Timah Mountain Bike Trail in this region with ${n} published trail(s); all OpenStreetMap map-only fill was withheld because the region has an official source.`,
  },
};

async function main() {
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

  for (const c of Object.values(CHECKS)) {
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

  const feed = await loadSingaporeFeed();
  importSingaporeOfficial(feed);
  overlapFilter();

  for (const regionId of REGIONS) {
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
main().catch((err) => {
  console.error(err);
  process.exit(1);
});
