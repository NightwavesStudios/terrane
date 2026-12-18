#!/usr/bin/env node
/**
 * Official-first checks for the forty-fifth queue batch: remaining 9 Papua
 * New Guinea provinces, 13 Namibia regions and first 3 Uruguay departments.
 *
 * Papua New Guinea: unchanged from batch 44 — CEPA PNG Environment Data Portal
 * has roads/tracks and topography layers under SPREP Public Licence but no
 * recreational trails or MTB routes; tourism and Kokoda Track Authority pages
 * have no route-line downloads.
 *
 * Namibia: Namibia Tourism Board and Ministry of Environment, Forestry and
 * Tourism pages describe adventure and mountain biking without downloadable
 * route lines; Amazing Trails Namibia (trails.com.na) is a privately owned
 * Cycletec member directory with all rights reserved and PDF/JPG maps only,
 * not an official open-data source; no government open-data portal publishes
 * MTB trail geometry; community GPX sites are not official.
 *
 * Uruguay: Rocha and national tourism pages describe cycling itineraries and
 * circuits in text with photographs only, no downloadable GPX or route-line
 * files; the national open-data catalogue and IDE publish national roads,
 * urban cycle lanes (Montevideo bicicircuitos) and bicycle counts, but no
 * mountain-bike trail dataset for these departments; community GPX platforms
 * are not official.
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
  "pg-west-new-britain",
  "pg-east-new-britain",
  "pg-new-ireland",
  "pg-manus",
  "pg-chimbu",
  "pg-enga",
  "pg-western-highlands",
  "pg-southern-highlands",
  "pg-eastern-highlands",
  "na-karas",
  "na-kunene",
  "na-omusati",
  "na-ohangwena",
  "na-kavango",
  "na-caprivi",
  "na-hardap",
  "na-otjozondjupa",
  "na-omaheke",
  "na-erongo",
  "na-khomas",
  "na-oshana",
  "na-oshikoto",
  "uy-paysandu",
  "uy-artigas",
  "uy-salto",
];

const CHECKS_BY_PREFIX = {
  pg: {
    name: "Papua New Guinea Conservation and Environment Protection Authority (CEPA) / PNG Environment Data Portal / PNG Tourism Promotion Authority / Kokoda Track Authority",
    url: "https://png-data.sprep.org/dataset/png-roads",
    licence: "government-work-attribution",
    licenceUrl: "https://pacific-data.sprep.org/resource/public-data-license-agreement-0",
    reason:
      "no reusable MTB route-line feed: CEPA's PNG Environment Data Portal (SPREP Public Licence) publishes PNG Roads (OpenStreetMap and National Mapping Bureau road/track network) and the MGCP topographic dataset with roads and runways, plus admin and environmental layers, but no recreational trails or MTB routes; PNG Tourism Promotion Authority pages describe trekking in text without track downloads; the Kokoda Track Authority publishes no GPX or route-line dataset; the Biodiversity and Climate Geoportal has environmental layers, not trails; community GPX sites are not official",
    sourceType:
      "PNG Environment Data Portal publishes PNG Roads under SPREP Public Licence from OpenStreetMap and the National Mapping Bureau (primary, secondary and tertiary roads and tracks) and the MGCP topographic dataset (transportation: roads, runways); no layer contains recreational trails, cycle tracks or MTB routes; PNG Tourism Promotion Authority pages describe trekking and the Kokoda Track in text without downloadable track files; Kokoda Track Authority is a trek permit authority with no route-line dataset; Biodiversity and Climate Geoportal holds natural-resource layers, not trails",
  },
  na: {
    name: "Namibia Tourism Board / Ministry of Environment, Forestry and Tourism / Namibia Statistics Agency",
    url: "https://www.trails.com.na/about-us",
    licence: "government-work-attribution",
    licenceUrl: "https://www.trails.com.na/about-us",
    reason:
      "no reusable MTB route-line feed: Namibia Tourism Board and Ministry of Environment, Forestry and Tourism pages describe adventure and mountain biking without downloadable route lines; Amazing Trails Namibia (trails.com.na) is a privately owned Cycletec member directory marked all rights reserved with PDF/JPG maps only and is not an official open-data source; no government open-data portal publishes MTB trail geometry; community GPX sites are not official",
    sourceType:
      "Namibia Tourism Board and Ministry of Environment, Forestry and Tourism pages describe adventure activities and mountain biking without GPX/KML/GeoJSON links; Amazing Trails Namibia is a private Cycletec member platform with all rights reserved, listing lodge trails with coordinates, elevation graphs and PDF/JPG downloads but no open licence or reusable route lines; no national open-data portal publishes MTB trails; community GPX platforms are not official",
  },
  uy: {
    name: "Ministerio de Turismo de Uruguay / Turismo Rocha / Catálogo de Datos Abiertos / IDE Uruguay",
    url: "https://turismorocha.gub.uy/en/attractions/sports/cycling-and-mountain-biking-adventures-through-the-ranges-hills-and-circuits-on-two-wheels-in-rocha-uruguay",
    licence: "government-work-attribution",
    licenceUrl: "https://catalogodatos.gub.uy/",
    reason:
      "no reusable MTB route-line feed: national and departmental tourism pages describe cycling itineraries and marked circuits in text with photographs only and no downloadable GPX or route-line files; the national open-data catalogue and spatial data infrastructure publish national roads, Montevideo urban cycle lanes and bicycle counts, but no mountain-bike trail dataset for these departments; community GPX platforms are not official",
    sourceType:
      "Ministerio de Turismo and Turismo Rocha pages describe cycling itineraries and the Cerro Aspero marked circuit in text without map coordinates or GPX downloads; Catálogo de Datos Abiertos and IDE Uruguay publish MTOP national roads and Montevideo bicicircuitos/bicycle counts but no recreational MTB trail layer; community GPX platforms are not official",
  },
};

const CHECKS = {};
for (const id of REGIONS) {
  const c = CHECKS_BY_PREFIX[id.slice(0, 2)];
  if (!c) throw new Error(`no country check for ${id}`);
  CHECKS[id] = { ...c, sourceId: `${id}-official-check` };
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
      licence: c.licence,
      licenceUrl: c.licenceUrl,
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
