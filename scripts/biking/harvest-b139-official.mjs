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

const DATE = "2026-12-24";
const queue = JSON.parse(readFileSync("data/biking/crawl/queue.json", "utf8"));
const sources = JSON.parse(readFileSync("data/biking/sources.json", "utf8"));
const access = JSON.parse(readFileSync("data/biking/crawl/access.json", "utf8"));
const ledger = JSON.parse(readFileSync("data/biking/crawl/ledger.json", "utf8"));
const regionMeta = new Map(queue.regions.map((r) => [r.id, r]));

const REGIONS = [
  "ie-clare",
  "ie-galway",
  "ie-galway-ireland",
  "ie-mayo",
  "ie-sligo",
  "ie-meath",
  "ie-fingal",
  "ie-kildare",
  "ie-carlow",
  "ie-laoighis",
  "ie-south-dublin",
  "ie-offaly",
  "ie-westmeath",
  "ie-longford",
  "ie-roscommon",
  "ie-north-tipperary",
  "ie-south-tipperary",
  "ie-waterford-ireland",
  "ie-limerick-ireland",
  "jp-kagoshima",
  "jp-oita",
  "jp-fukuoka",
  "jp-saga",
  "jp-nagasaki",
  "jp-kumamoto",
  "jp-miyazaki",
  "jp-tokushima",
  "jp-kagawa",
  "jp-ehime",
  "jp-kochi",
  "jp-shimane",
  "jp-yamaguchi",
  "jp-tottori",
  "jp-hyogo",
  "jp-kyoto",
  "jp-fukui",
  "jp-ishikawa",
  "jp-toyama",
  "jp-niigata",
  "jp-yamagata",
  "jp-akita",
  "jp-aomori",
  "jp-iwate",
  "jp-miyagi",
  "jp-fukushima",
];

const CHECKS_BY_PREFIX = {
  "ie": {
    "name": "Sport Ireland Get Ireland Active National Trails Register (GetIrelandActive_TrailRoutes), Coillte Recreation Information, Failte Ireland open data, local authority open data portals, plus OSM/HDX road datasets",
    "url": "https://data.gov.ie/dataset/getirelandactive_trailroutes",
    "licence": "CC-BY-4.0",
    "licenceUrl": "https://creativecommons.org/licenses/by/4.0/",
    "reason": "Sport Ireland's GetIrelandActive_TrailRoutes feed (CC BY 4.0) is an official open-licensed route-line feed, but all 20 of its records typed Mountain Biking Trail (Wicklow 12, Limerick 5, Dublin 1, Galway 1 and Mayo 1, including Derroura in Galway and Rocky Mountain Way in Mayo in these counties) are already held as 20 official trails in the parent `ireland-and-northern-ireland` record (204 trails, 20 official, 3 areas) with source ie-sport-ireland-trails-mtb and are not republished; the remaining Sport Ireland Cycling Off Road records in these counties are off-road family cycles and greenways (for example Offaly Lough Boora cycle routes, Westmeath Old Rail Trail, Leitrim SLNCR greenways, Monaghan greenway), not MTB trails; Coillte's Recreation Information layer holds Mountain Biking segments for some counties, but its data.gov.ie entry says CC BY 4.0 while the Coillte ArcGIS item and public geoportal terms restrict use to research or private study and forbid commercial use without permission, so the licence is unresolved and the data are not used; Failte Ireland open data holds accommodation, activity and event listings with no route geometry; local authority datasets (Limerick local-area-plan cycleways, the Wexford TrailsOfWexford service which returned HTTP 404) and the NTA Active Travel cycle network are urban/on-road or unavailable, not MTB trails; trails.ie is a third-party re-publisher; community GPX and OSM are not official; the parent `ireland-and-northern-ireland` record and `ballyhoura-ireland` record are not changed; OSM map-only candidates for these 19 remaining counties stay map-only unless the overlap filter matches a parent or existing record at the same name and point",
    "sourceType": "Sport Ireland GetIrelandActive_TrailRoutes (CC BY 4.0) has 20 official MTB routes, but all are already in the parent ireland-and-northern-ireland record and are not republished; its other trails in these counties are family cycles and greenways, not MTB; Coillte Recreation Information has conflicting licence terms (CC BY 4.0 on data.gov.ie, restrictive ArcGIS item/portal terms) and is not used; Failte Ireland holds no route geometry; local authority and NTA cycle datasets are urban/on-road; trails.ie is a derivative; community GPX and OSM are not official; the parent record is not changed; OSM map-only trails stay map-only unless a parent or existing-record duplicate is found"
  },
  "jp": {
    "name": "MLIT (National Land Numerical Information / kokudo suchi joho, National Cycle Routes and Cycle Tourism Model Routes, BNDB-JP bicycle network), e-Gov / data.go.jp, Geospatial Information Authority of Japan (GSI), prefectural open data portals (including Tokushima), prefectural forestry and tourism agencies, plus OSM/HDX road datasets",
    "url": "https://nlftp.mlit.go.jp/ksj/gml/gml_datalist.html",
    "licence": "government-work-attribution",
    "licenceUrl": "https://nlftp.mlit.go.jp/ksj/other/agreement.html",
    "reason": "no reusable official open-licensed MTB route-line feed was found for these 26 Japanese prefectures: MLIT's Cycle Tourism Model Route index offers KML maps for some prefectures (Saga, Fukui, Ishikawa, Hyogo, Niigata and Miyazaki) but these are paved road touring routes, and the 12 National Cycle Routes are paved road routes; MLIT National Land Numerical Information (kokudo suchi joho) has road, rail, bus and port datasets but no cycling-road or trail dataset; MLIT's BNDB-JP bicycle network data covers urban on-road bike lanes and cycle paths, not MTB trails; GSI base map data has road and generic path centrelines with no MTB trail layer or dataset; Tokushima's open data portal publishes 26 official cycling courses as GPX/KML/TCX under CC BY, but they are paved road cycling courses, and its keyword search for mountain bike returns no dataset; Shimane cycling Navi and Yamaguchi Umiyama cycling GPX downloads are road courses without an open MTB licence; official MTB courses in Oita (Kenmin no Mori and Ume), Kochi (Sukumo), Hyogo (Chikusa Kogen) and Fukuoka MTB parks are published as text, PDF flyers, illustration maps or operator pages only, with no route geometry download or open licence; private and community sources (Trailforks Japan with 483 community trails, MTB Biyori, Japan MTB Association field list, private bike parks) are not official open data; the existing Japan region records chubu (2 map-only trails), chugoku (0), kansai (2), kanto (1), kyushu (0), shikoku (1), tohoku (0), hakuba-japan and nikko-japan are not changed; no Japan parent record exists; HDX layers are OSM roads only; OSM map-only candidates for these prefectures stay map-only unless the overlap filter matches an existing record at the same name and point",
    "sourceType": "MLIT model-route KML and National Cycle Routes are paved road/touring routes, not MTB; National Land Numerical Information has no cycling or trail dataset; GSI has no MTB layer; MLIT BNDB-JP is urban on-road bicycle network; Tokushima CC BY cycling GPX and Shimane/Yamaguchi GPX are road courses; official MTB courses (Oita, Kochi, Hyogo, Fukuoka) are text or PDF only; Trailforks and other community GPX are not official; existing Japan region records are not changed; OSM map-only trails stay map-only unless an existing-record duplicate is found"
  }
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
