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
  "jp-ibaraki",
  "jp-chiba",
  "jp-tokyo",
  "jp-kanagawa",
  "jp-shizuoka",
  "jp-aichi",
  "jp-mie",
  "jp-wakayama",
  "jp-osaka",
  "jp-okayama",
  "jp-hiroshima",
  "jp-okinawa",
  "jp-gunma",
  "jp-nagano",
  "jp-tochigi",
  "jp-gifu",
  "jp-shiga",
  "jp-saitama",
  "jp-yamanashi",
  "jp-nara",
  "mx-sonora",
  "mx-baja-california",
  "mx-chihuahua",
  "mx-coahuila",
  "mx-tamaulipas",
  "mx-nuevo-leon",
  "mx-quintana-roo",
  "mx-campeche",
  "mx-tabasco",
  "mx-chiapas",
  "mx-colima",
  "mx-nayarit",
  "mx-baja-california-sur",
  "mx-sinaloa",
  "mx-yucatan",
  "mx-veracruz",
  "mx-jalisco",
  "mx-michoacan",
  "mx-guerrero",
  "mx-oaxaca",
  "mx-puebla",
  "mx-morelos",
  "mx-queretaro",
  "mx-hidalgo",
  "mx-guanajuato",
];

const CHECKS_BY_PREFIX = {
  "jp": {
    "name": "MLIT (National Land Numerical Information / kokudo suchi joho, National Cycle Routes, Cycle Tourism Model Routes, Pacific Coast Cycle Road, BNDB-JP), e-Gov / data.go.jp, GSI, prefectural open data portals (Tokyo, Kanagawa, Shizuoka, Aichi, Yamanashi, Okinawa and others), prefectural forestry and tourism agencies, plus OSM/HDX road datasets",
    "url": "https://nlftp.mlit.go.jp/ksj/gml/gml_datalist.html",
    "licence": "government-work-attribution",
    "licenceUrl": "https://nlftp.mlit.go.jp/ksj/other/agreement.html",
    "reason": "no reusable official open-licensed MTB route-line feed was found for these 20 remaining Japanese prefectures: MLIT's Cycle Tourism Model Route index and the Pacific Coast Cycle Road per-prefecture KML downloads (Chiba, Kanagawa, Shizuoka, Aichi, Mie and Wakayama) are paved road/touring routes, not MTB trails; MLIT National Land Numerical Information (kokudo suchi joho) has road, rail, bus and port datasets but no cycling-road or trail dataset; MLIT's BNDB-JP bicycle network covers urban on-road bike lanes and cycle paths and Tokyo's CC BY 4.0 cycling shapefiles are on-road bicycle space and priority sections, not MTB trails; GSI base map data has road and generic path centrelines with no MTB trail layer or dataset; Yamanashi Prefecture's road-department model routes offer KML/GPX but are paved road courses, and Aichi's Higashimikawa Outdoor Route GPX files under CC BY are paved road cycling courses; Osaka, Nara, Shiga and Okayama prefectural cycling pages give PDF or JPG maps only, and Okayama City posts routes on Google My Maps and Ride with GPS without an open licence; Kanagawa hands route geometry to the private Japan Eco Track app/API; official and operator MTB courses in these prefectures (Hakuba Iwatake, Hakuba47 and Fujimi Panorama in Nagano; Norikura Community MTB Trails in Nagano; Ichikawa Park MTB Field in Yamanashi; Osugi MTB Trail Park in Gifu; Chichibu-Takizawa Cycle Park in Saitama; Ushiharayama MTB Course in Shizuoka; Hitachiota Furusato no Mori MTB Course in Ibaraki; the Akiota Tatara Kaido MTB trail concept in Hiroshima) are published only as PDF flyers, illustration maps, HTML course descriptions or event notices with no route geometry download or open licence; private and community sources (Trailforks, Japan Eco Track, MTB Biyori, Japan MTB Association field list) are not official open data; the existing `kanto` record (1 map-only trail, 1 area), `hakuba-japan` and `nikko-japan` are not changed; no Japan parent record exists; HDX layers are OSM roads only; OSM map-only candidates for these prefectures stay map-only unless the overlap filter matches an existing record at the same name and point",
    "sourceType": "MLIT model-route KML, National Cycle Routes and Pacific Coast Cycle Road are paved road/touring routes, not MTB; National Land Numerical Information has no cycling or trail dataset; GSI has no MTB layer; MLIT BNDB-JP and Tokyo cycling shapefiles are urban on-road bicycle space; Yamanashi road KML/GPX and Aichi Higashimikawa GPX are paved road courses; Osaka/Nara/Shiga/Okayama pages are PDF/JPG; official and operator MTB courses in Nagano, Yamanashi, Gifu, Saitama, Shizuoka, Ibaraki and Hiroshima are PDF/HTML only; Trailforks and other community GPX are not official; existing Japan records are not changed; OSM map-only trails stay map-only unless an existing-record duplicate is found"
  },
  "mx": {
    "name": "datos.gob.mx, INEGI (geospatial data and Red Nacional de Caminos), CONANP SIG/SIMEC, CONAFOR/IDEFOR, SECTUR, state tourism agencies and state open data portals (Jalisco IIEG, Nuevo Leon CIG, Puebla, Hidalgo and others), plus OSM/HDX road datasets",
    "url": "https://datos.gob.mx/",
    "licence": "government-work-attribution",
    "licenceUrl": "https://datos.gob.mx/",
    "reason": "no reusable official open-licensed MTB route-line feed was found for these 25 Mexican states: datos.gob.mx returns zero datasets for searches on ciclismo, ciclismo de montana and sendero (while a control search for rutas returns 583 road or ferry datasets); INEGI's Red Nacional de Caminos (GDF 5.0) is a routing-grade road network of highways, streets and rustic roads with no named MTB trail layer, and its Ruteo API returns road routes only; CONANP SIG/SIMEC publishes protected-area polygons, zoning and management plans, with trail content as hiking guide PDFs or text only and no GPX/KML trail lines; CONAFOR/IDEFOR holds forest and road layers with no trail layer; SECTUR's mountain-bike content is a 2005 design guide PDF and state tourism catalogues (for example Puebla) are PDFs; state tourism pages give MTB or hiking routes as text or PDF only (Baja California Senderos Homologados text, Oaxaca Sierra Juarez PDF guide, Sonora Novatrack Bike Park MTB text page, Chihuahua press coverage); state open data and geospatial portals hold roads or urban cycling infrastructure only (Jalisco IIEG road atlas, Nuevo Leon CIG, Puebla capital Infraestructura Ciclista urban cycle-lane CSVs, Hidalgo bicycle plan PDF, Coahuila and Nuevo Leon municipal cycle-lane spreadsheets), not MTB trails; CDMX's CC BY ciclovia geometry is urban bike lanes and CDMX is not in this batch; civil-association hiking GPX (Senderos y Caminos de Mexico) and community sites (Trailforks with 3,352 trails, MTB Project, Wikiloc, ChipinqueTrails unofficial maps, BiciMapas) are not official open data; the existing `mexico` record (411 map-only trails, 1 area) is not changed; HDX layers are OSM roads only; OSM map-only candidates for these states stay map-only unless the overlap filter matches an existing record at the same name and point",
    "sourceType": "datos.gob.mx has no cycling or trail datasets; INEGI Red Nacional de Caminos is a road network, not named MTB trails; CONANP publishes protected-area polygons and hiking PDFs; CONAFOR/IDEFOR has no trail layer; SECTUR and state tourism pages are PDF or text; state portals hold roads or urban cycle lanes, not MTB trails; civil-association hiking GPX and community GPX sites are not official; the existing mexico record is not changed; OSM map-only trails stay map-only unless an existing-record duplicate is found"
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
