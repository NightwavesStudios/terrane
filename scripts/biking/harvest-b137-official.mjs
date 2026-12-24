#!/usr/bin/env node
/**
 * Official-first checks for the hundred-and-thirty-seventh queue batch: the next 45 queued regions
 * in order, starting at gr-sterea-ellada — the 8 remaining Greece regions, 36 India states and
 * union territories, and East Kalimantan in Indonesia.
 *
 * No new official open-licensed MTB route-line feed was harvested for these regions.
 * Greece: data.gov.gr holds municipal bike-share/parking and urban cycle data; geodata.gov.gr
 * holds boundaries and road/rail layers; the Region of Crete cycling layer is a point dataset with
 * no licence; the parent `greece` record already holds the 5 official Penteli MTB trails and is not
 * republished.
 * India: data.gov.in (GODL-India), Survey of India/Bhuvan and state GIS portals hold topographic,
 * boundary, road and forest data without an MTB trail layer; state tourism/forest pages are text
 * or project PDFs; The Great Indian Trail is a private site with no open government licence.
 * East Kalimantan: national/provincial open data and tourism pages hold no MTB route lines; the
 * existing `kalimantan` record (12 map-only trails) is not changed.
 * OSM map-only candidates stay map-only unless the overlap filter matches an existing record.
 */
import { readFileSync, readdirSync, writeFileSync, existsSync } from "node:fs";
import path from "node:path";

const DATE = "2026-12-23";
const queue = JSON.parse(readFileSync("data/biking/crawl/queue.json", "utf8"));
const sources = JSON.parse(readFileSync("data/biking/sources.json", "utf8"));
const access = JSON.parse(readFileSync("data/biking/crawl/access.json", "utf8"));
const ledger = JSON.parse(readFileSync("data/biking/crawl/ledger.json", "utf8"));
const regionMeta = new Map(queue.regions.map((r) => [r.id, r]));

const REGIONS = [
  "gr-sterea-ellada",
  "gr-attiki",
  "gr-peloponnisos",
  "gr-dytiki-ellada",
  "gr-kriti",
  "gr-notio-aigaio",
  "gr-voreio-aigaio",
  "gr-ionioi-nisoi",
  "in-ladakh",
  "in-arunachal-pradesh",
  "in-sikkim",
  "in-west-bengal",
  "in-assam",
  "in-uttarakhand",
  "in-nagaland",
  "in-manipur",
  "in-mizoram",
  "in-tripura",
  "in-meghalaya",
  "in-punjab-india",
  "in-rajasthan",
  "in-gujarat",
  "in-himachal-pradesh",
  "in-jammu-and-kashmir",
  "in-bihar",
  "in-uttar-pradesh",
  "in-andhra-pradesh",
  "in-odisha",
  "in-dadra-and-nagar-haveli-and-daman-and-diu",
  "in-maharashtra",
  "in-goa",
  "in-karnataka",
  "in-kerala",
  "in-puducherry",
  "in-tamil-nadu",
  "in-lakshadweep",
  "in-andaman-and-nicobar",
  "in-jharkhand",
  "in-delhi",
  "in-chandigarh",
  "in-madhya-pradesh",
  "in-chhattisgarh",
  "in-haryana",
  "in-telangana",
  "id-kalimantan-timur",
];

const CHECKS_BY_PREFIX = {
  gr: {
    name: "data.gov.gr, geodata.gov.gr, Region of Crete GIS (gis.crete.gov.gr), Attica municipality (Penteli), Greek regions and municipalities, Ministry of Environment and Energy, plus OSM/HDX road datasets",
    url: "https://data.gov.gr/",
    licence: "government-work-attribution",
    licenceUrl: "https://geodata.gov.gr/",
    reason:
      "no reusable official open-licensed MTB route-line feed was found for these 8 remaining Greek regions: data.gov.gr holds municipal bike-share stations and bike parking, electric-bike charging points and urban cycle-lane data (Thessaloniki city cycle lanes and municipal web maps) under open licences, none of them MTB trails; geodata.gov.gr holds administrative boundaries, settlements, railway and road network layers under CC BY 3.0/4.0 with no MTB trail or mountain-bike route line layer; dataset searches for cycling and trail terms found no MTB route lines for Sterea Ellada, Attiki, Peloponnisos, Dytiki Ellada, Kriti, Notio Aigaio, Voreio Aigaio or Ionioi Nisoi; the Region of Crete GIS cycling-routes layer gisvec:poi_diadromes_podilatikes on data.gov.gr is a point-of-interest dataset with no licence stated (its WFS was unreachable from this environment) and not an MTB trail line layer; the official municipality GPX harvest for Penteli (Attica) already supplied 5 official MTB trails in the parent `greece` record (39 trails: 5 official, 34 map-only) and is not republished; regional and municipal tourism pages describe hiking and MTB routes as text or PDF maps with no open route-line feed; hiking sites (katatopisi.gr, anevenontas.gr, hellaspath.gr) and community GPX on Trailforks, Wikiloc and Komoot are not official; HDX layers are OSM roads only; the parent `greece` record is not changed; OSM map-only candidates for these eight regions stay map-only unless the overlap filter matches a parent or existing record at the same name and point",
    sourceType:
      "data.gov.gr holds municipal bike-share, bike parking, e-bike charging and urban cycle-lane data, not MTB trails; geodata.gov.gr holds boundaries, settlements and road/rail layers without an MTB trail layer; the Crete cycling layer is a point dataset with no licence; the official Penteli GPX is already in the parent greece record and is not republished; regional/municipal pages are text or PDF maps; hiking and community GPX sites are not official; HDX layers are OSM roads; OSM map-only trails stay map-only unless a parent-record duplicate is found",
  },
  in: {
    name: "data.gov.in (OGD India, GODL-India), Survey of India / Bhuvan, state GIS portals (TNGIS, KGIS, State GIS Portal), Ministry of Tourism / Incredible India, state tourism and forest departments, plus OSM/HDX road datasets",
    url: "https://www.data.gov.in/",
    licence: "government-work-attribution",
    licenceUrl: "https://www.data.gov.in/Godl",
    reason:
      "no reusable official open-licensed MTB route-line feed was found for these 36 Indian states and union territories: data.gov.in (GODL-India) holds Survey of India topographic WMS data, Bhuvan tourism WebGIS viewers, road statistics and boundary layers but no MTB trail or cycling route line layer; state GIS portals (Tamil Nadu TNGIS, Karnataka KGIS, NIC State GIS Portal) hold administrative boundaries, roads, forests and land cover without an MTB trail layer; state tourism and forest department pages give MTB routes as text or as project PDFs without downloadable route geometry or an open reuse licence (for example Himachal Pradesh tourism MTB IEE/DDR PDFs for proposed routes, Sikkim tourism and forest text route lists, Uttarakhand tourism text, Ladakh/Leh and Jammu & Kashmir district text pages, Kerala Tourism MTB Kerala event pages and Tamil Nadu Ooty bike-park text); The Great Indian Trail (greatindiantrail.com, MTM Grid) offers GPX/KML files on a private site with no open government licence and is not an official feed; community GPX on Trailforks, Wikiloc, Komoot, Bikemap and AllTrails is not official; HDX layers are OSM roads only; no India parent record exists; OSM map-only candidates for these states stay map-only unless the overlap filter matches an existing record at the same name and point",
    sourceType:
      "data.gov.in (GODL-India), Survey of India/Bhuvan and state GIS portals hold topographic, boundary, road and forest data without an MTB trail layer; state tourism/forest pages are text or project PDFs without route geometry or an open licence; The Great Indian Trail is a private MTM Grid site; community GPX sites are not official; HDX layers are OSM roads; OSM map-only trails stay map-only unless an existing-record duplicate is found",
  },
  id: {
    name: "Indonesia open data (data.go.id), Kaltim provincial tourism and forestry portals, plus OSM/HDX road datasets",
    url: "https://data.go.id/",
    licence: "government-work-attribution",
    licenceUrl: "https://data.go.id/",
    reason:
      "no reusable official open-licensed MTB route-line feed was found for East Kalimantan (Kalimantan Timur): national and provincial open-data portals and Kaltim tourism and forestry pages publish general destination descriptions, statistics and administrative layers without named MTB trail route geometry or GPX; regional GIS portals hold boundaries, roads and land cover without a trail layer; community GPX and route-sharing sites (Bikemap, AllTrails, Rutein, CariRute, astacala, DIAZ) are not official; the existing `kalimantan` record holds 12 map-only trails and 0 official trails and is not changed; HDX layers are OSM roads only; OSM map-only candidates stay map-only unless the overlap filter matches an existing record at the same name and point",
    sourceType:
      "Indonesia open data and Kaltim tourism/forestry pages hold destination text, statistics and administrative layers without MTB route lines; regional GIS portals hold boundaries, roads and land cover; community GPX sites are not official; the existing kalimantan record is not changed; HDX layers are OSM roads; OSM map-only trails stay map-only unless an existing-record duplicate is found",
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

function slugifyName(s) {
  return String(s ?? "")
    .replace(/ß/g, "ss")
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

const OFFICIAL_LEDGER = {};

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

  overlapFilter();

  for (const regionId of READY) {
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
main();
