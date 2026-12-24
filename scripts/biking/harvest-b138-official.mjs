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
  "id-nusa-tenggara-timur",
  "id-kalimantan-barat",
  "id-jawa-timur",
  "id-nusa-tenggara-barat",
  "id-sulawesi-selatan",
  "id-jawa-tengah",
  "id-jawa-barat",
  "id-jakarta-raya",
  "id-banten",
  "id-yogyakarta",
  "id-sulawesi-tenggara",
  "id-papua-barat",
  "id-sulawesi-tengah",
  "id-maluku-utara",
  "id-kepulauan-riau",
  "id-riau",
  "id-gorontalo",
  "id-sulawesi-utara",
  "id-sulawesi-barat",
  "id-jambi",
  "id-sumatera-selatan",
  "id-lampung",
  "id-bengkulu",
  "id-sumatera-barat",
  "id-sumatera-utara",
  "id-aceh",
  "id-kalimantan-tengah",
  "id-kalimantan-selatan",
  "id-bali",
  "id-bangka-belitung",
  "ie-donegal",
  "ie-leitrim",
  "ie-cavan",
  "ie-monaghan",
  "ie-louth",
  "ie-dublin",
  "ie-dun-laoghaire-rathdown",
  "ie-wicklow",
  "ie-wexford",
  "ie-kilkenny",
  "ie-waterford",
  "ie-cork",
  "ie-cork-ireland",
  "ie-kerry",
  "ie-limerick",
];

const CHECKS_BY_PREFIX = {
  "id": {
    "name": "Indonesia open data (data.go.id), Ina-Geoportal / Ina-SDI, provincial geoportals (Bali, DIY, Kalsel, Jabar, Jakarta, Bandung), Kemenparekraf / JADESTA, KLHK SIGAP, Kemenhub, plus OSM/HDX road datasets",
    "url": "https://data.go.id/",
    "licence": "government-work-attribution",
    "licenceUrl": "https://data.go.id/",
    "reason": "no reusable official open-licensed MTB route-line feed was found for these 30 Indonesian provinces: data.go.id and Ina-Geoportal/Ina-SDI download catalogues hold base maps, boundaries, roads and land cover without an MTB trail or cycling route line layer; provincial geoportals (Bali TARUBALI, Yogyakarta, Kalsel, Jabar, Jakarta and Bandung) hold administrative, transport and urban bike-lane layers, not MTB trails; Kemenparekraf's geospatial portal holds only point attractions and JADESTA lists real MTB routes (for example Agam, Palopo, Jember and Buleleng) as text or points with no geometry or open licence; KLHK SIGAP holds forestry layers under restricted dissemination and Kemenhub holds only a Jabodetabek bike-lane statistic; Jakarta and Bandung publish urban road bike lanes (Pergub 128/2019 corridors) which are not MTB trails; community GPX and route-sharing sites (Bimakan, AllTrails, Rutein, CariRute, astacala, Trailforks, MTB Project) and OSM route=mtb relations are not official; the existing `kalimantan` record (12 map-only trails, 0 official) is not changed; no Indonesia parent record exists; HDX layers are OSM roads only; OSM map-only candidates for these provinces stay map-only unless the overlap filter matches an existing record at the same name and point",
    "sourceType": "data.go.id, Ina-Geoportal and provincial geoportals hold base maps, boundaries, roads, land cover and urban bike lanes without an MTB trail layer; Kemenparekraf/JADESTA lists MTB routes as text or points with no geometry or open licence; KLHK data are restricted; Kemenhub holds only statistics; community GPX and OSM are not official; the existing kalimantan record is not changed; OSM map-only trails stay map-only unless an existing-record duplicate is found"
  },
  "ie": {
    "name": "Sport Ireland Get Ireland Active National Trails Register (GetIrelandActive_TrailRoutes), Coillte Recreation Information, Failte Ireland open data, local authority open data portals (Dublin, DLR, Limerick, Wexford and others), plus OSM/HDX road datasets",
    "url": "https://data.gov.ie/dataset/getirelandactive_trailroutes",
    "licence": "CC-BY-4.0",
    "licenceUrl": "https://creativecommons.org/licenses/by/4.0/",
    "reason": "Sport Ireland's GetIrelandActive_TrailRoutes feed (CC BY 4.0) is an official open-licensed route-line feed, but its 20 records typed Mountain Biking Trail (Wicklow 12: Ballinastoe and Belmont; Limerick 5: Ballyhoura loops; Dublin 1: Ticknock; Galway 1: Derroura; Mayo 1: Rocky Mountain Way) are already held as 20 official trails in the parent `ireland-and-northern-ireland` record (204 trails, 20 official, 3 areas) with source ie-sport-ireland-trails-mtb and are not republished; the remaining Sport Ireland Cycling Off Road records in these counties are off-road family cycles and greenways (Monaghan Raon Rothar don Chlann, Leitrim Glenfarne Demesne cycle/walk, Wicklow Avondale Family Cycle, Louth Carlingford Greenway), not MTB trails; Coillte's Recreation Information layer holds Mountain Biking segments for Wicklow, Dublin/DLR, Cork and Limerick, but its data.gov.ie entry says CC BY 4.0 while the Coillte ArcGIS item and public geoportal terms restrict use to research or private study and forbid commercial use without permission, so the licence is unresolved and the data are not used; Failte Ireland open data holds accommodation, activity and event listings with no route geometry; local authority datasets (Limerick local-area-plan cycleways, Wexford TrailsOfWexford service which returned HTTP 404) are urban cycle networks or unavailable, not MTB trails; NTA Active Travel cycle network and greenways are on-road/urban and not MTB; trails.ie is a third-party re-publisher; community GPX and OSM are not official; the parent `ireland-and-northern-ireland` record is not changed; OSM map-only candidates for these 15 counties stay map-only unless the overlap filter matches a parent or existing record at the same name and point",
    "sourceType": "Sport Ireland GetIrelandActive_TrailRoutes (CC BY 4.0) has 20 official MTB routes, but all are already in the parent ireland-and-northern-ireland record and are not republished; its other trails in these counties are family cycles and greenways, not MTB; Coillte Recreation Information has conflicting licence terms (CC BY 4.0 on data.gov.ie, restrictive ArcGIS item/portal terms) and is not used; Failte Ireland holds no route geometry; local authority and NTA cycle datasets are urban/on-road; trails.ie is a derivative; community GPX and OSM are not official; the parent record is not changed; OSM map-only trails stay map-only unless a parent or existing-record duplicate is found"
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
