#!/usr/bin/env node
/**
 * Official-first checks for the thirty-fourth queue batch: the next 25 admin-1
 * regions in queue order: the remaining 11 Republic of the Congo departments
 * (completes Congo with 12 departments) and all 14 El Salvador departments
 * (completes El Salvador).
 *
 * Republic of the Congo: no reusable MTB route-line feed (see batch 33 check).
 *
 * El Salvador: no reusable MTB route-line feed. MITUR download pages hold only
 * PDF memories and manuals and its Ruta de las Flores branding is prose without
 * track files or licence; ISTU park pages name Cerro Verde trails and the Madre
 * Cacao trail restricted to mountain bikes at Walter Thilo Deininger park in
 * prose only under all rights reserved; MARN publishes protected-area polygons
 * under a non-commercial share-alike licence and its geo-environmental data are
 * fee-based with hazard and hydrology layers; CNR geoportal downloads cover
 * boundaries, roads, hydrography and relief without trail layers or an express
 * licence; OPAMSS geoportal has San Salvador commuter slope analysis and
 * traffic desire lines, not MTB routes; MOP/FOVIAL cycleway plans are press
 * releases; datos.gob.sv does not resolve and the open-data policy was dropped
 * after 2019; the Esri El Salvador en Datos hub is an unofficial demonstration.
 *
 * Each region records its check and keeps OpenStreetMap map-only fill where
 * present; the overlap filter keeps existing country and admin-1 records
 * unchanged.
 */
import { readFileSync, readdirSync, writeFileSync, existsSync } from "node:fs";
import path from "node:path";

const DATE = "2026-12-18";
const queue = JSON.parse(readFileSync("data/biking/crawl/queue.json", "utf8"));
const sources = JSON.parse(readFileSync("data/biking/sources.json", "utf8"));
const access = JSON.parse(readFileSync("data/biking/crawl/access.json", "utf8"));
const ledger = JSON.parse(readFileSync("data/biking/crawl/ledger.json", "utf8"));
const regionMeta = new Map(queue.regions.map((r) => [r.id, r]));

const REGIONS = [
  "cg-cuvette",
  "cg-plateaux",
  "cg-pool",
  "cg-brazzaville",
  "cg-bouenza",
  "cg-niari",
  "cg-kouilou",
  "cg-sangha",
  "cg-cuvette-ouest",
  "cg-lekoumou",
  "cg-pointe-noire",
  "sv-ahuachapan",
  "sv-santa-ana",
  "sv-chalatenango",
  "sv-cabanas",
  "sv-morazan",
  "sv-san-miguel",
  "sv-la-union",
  "sv-sonsonate",
  "sv-la-libertad",
  "sv-la-paz",
  "sv-san-vicente",
  "sv-usulutan",
  "sv-cuscatlan",
  "sv-san-salvador-el-salvador",
];

const CG_CHECK = {
  name: "Republique du Congo IGN geoportal / Forest Atlas of Congo / Ministere du Tourisme et des Loisirs / WCS Nouabale-Ndoki / African Parks Odzala-Kokoua / no national open data portal",
  url: "https://cog.atlas-forestier.org/",
  sourceType:
    "the national IGN Africa GeoPortal has 18 datasets, all OSM-derived service layers or population data, with no trail or cycling layer; the Forest Atlas of Congo is CC BY 4.0 but its 13 datasets are forest concessions, protected areas and land-use layers with no current roads or trails; the Ministry of Tourism portal publishes site promotion without GPX or licence; the national tourism master plan PDF names river and walking circuits in Likouala and Odzala without coordinates or geometry; WCS Nouabale-Ndoki and African Parks Odzala-Kokoua describe gorilla trekking, forest walks and boat trips without cycling products or tracks; no national open-data portal with geodata exists",
  reason:
    "no reusable MTB route-line feed: the national geoportal holds OSM-derived layers only, the CC BY Forest Atlas has no route layer, tourism plans and ministry pages have prose circuits without geometry, and park sites publish no cycling tracks",
};
const SV_CHECK = {
  name: "MITUR / CORSATUR / ISTU / MARN / CNR / OPAMSS / MOP-FOVIAL / datos.gob.sv",
  url: "https://istu.gob.sv/parques-tematicos/parque-de-aventuras-surf-city-walter-thilo-deininger",
  sourceType:
    "MITUR download pages hold only PDF memories and manuals and its Ruta de las Flores branding is prose without track files or licence; ISTU park pages name Cerro Verde trails and the Madre Cacao trail restricted to mountain bikes at Walter Thilo Deininger park in prose only under all rights reserved; MARN publishes protected-area polygons under a non-commercial share-alike licence and its geo-environmental data are fee-based with hazard and hydrology layers; CNR geoportal downloads cover boundaries, roads, hydrography and relief without trail layers or an express licence; OPAMSS geoportal has San Salvador commuter slope analysis and traffic desire lines, not MTB routes; MOP/FOVIAL cycleway plans are press releases; datos.gob.sv does not resolve and the open-data policy was dropped after 2019; the Esri El Salvador en Datos hub is an unofficial demonstration",
  reason:
    "no reusable MTB route-line feed: tourism and ISTU have prose only, MARN and CNR layers are protected-area polygons, fee-based hazard data or general roads without trail layers, OPAMSS has urban slope analysis, the national open-data portal does not resolve, and the Esri hub is unofficial",
};
const CHECKS = {};
for (const id of REGIONS) {
  const base = id.startsWith("cg-") ? CG_CHECK : SV_CHECK;
  CHECKS[id] = { ...base, sourceId: `${id}-official-check` };
}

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

  overlapFilter();

  for (const regionId of REGIONS) {
    const rec = JSON.parse(readFileSync(`data/biking/records/${regionId}.json`, "utf8"));
    const officialCount = rec.trails.filter((t) => t.accessKind === "official").length;
    const mapOnly = rec.trails.length - officialCount;
    const entry = ledger.done.find((e) => e.id === regionId);
    if (!entry) throw new Error(`ledger has no done entry for ${regionId}`);
    const c = CHECKS[regionId];
    const check = {
      sourceType: c.sourceType,
      scope:
        rec.trails.length === 0
          ? `${c.reason}. No map-data trails were found.`
          : `${c.reason}. Map fallback: ${rec.trails.length} mapped trails stay map-only.`,
    };
    access.regions[regionId] = {
      access: "map-only",
      source: null,
      sourceType: check.sourceType,
      scope: check.scope,
    };
    entry.batch = DATE;
    entry.finished = DATE;
    entry.access = "map-only";
    entry.accessScope = check.scope;
    entry.source = null;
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
