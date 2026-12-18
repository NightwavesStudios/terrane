#!/usr/bin/env node
/**
 * Official-first checks for the thirty-second queue batch: the next 25 admin-1
 * regions in queue order: the last 8 Gabon provinces (completes Gabon with 9
 * provinces), all 6 Greenland regions, all 4 eSwatini regions (completes
 * eSwatini) and 7 Mauritania regions.
 *
 * Gabon: no reusable open MTB route-line feed (see batch 31 check).
 *
 * Greenland: no reusable named MTB route-line feed. Dataforsyningen's Åbent
 * Land Grønland is CC BY 4.0 with GeoPackage line objects for unnamed roads,
 * wheel tracks and paths, and Asiaq settlement basic maps have paths with free
 * attribution terms, but neither has named routes, route IDs or cycling
 * designations; NunaGIS web services list no trail or cycling layer;
 * Naalakkersuisut Grunddata registers cover addresses, buildings, place names
 * and areas without paths; Visit Greenland describes MTB areas in prose with no
 * route files or licence; hiking.gl, Arctic Circle Trail and Visit Nuuk publish
 * hiking GPX tracks under copyright with no reuse licence; South Greenland
 * publishes PDF map sheets only; Qeqqata's Arctic Circle road and Avannaata's
 * municipal plan trail networks are text and PDF maps only.
 *
 * eSwatini: no reusable MTB route-line feed. Eswatini Tourism Authority pages
 * name MTB areas in prose and offer PDF tourist maps only under terms that
 * require permission for reproduction; the Eswatini National Trust Commission
 * park pages describe Malolotja and Mlawula trails and offer rate-card PDFs
 * without GPX or geometry; the National Geospatial Information Authority
 * publishes cadastral and topographic mapping without a public trail download
 * service; no national open data portal exists and the DRDB GeoNode covers
 * hazard and risk layers only; Big Game Parks describes 13 Mlilwane trails but
 * sells maps in its shops and publishes only Imvelo elevation profiles;
 * Mbuluzi Game Reserve publishes PNG maps without GPX or licence; Lubombo Eco
 * Trails has a promotional brochure only; the World Bank road network is CC BY
 * road centre lines, not MTB routes.
 *
 * Mauritania: no reusable MTB route-line feed. the Office National du Tourisme
 * publishes prose region pages about trekking, camel and 4x4 tourism without a
 * VTT page, GPX or geometry and no licence; Parc National du Banc d'Arguin
 * holds boundary coordinates in text and management plans promise GIS capacity
 * without published route data under all rights reserved; the Open Data for
 * Africa portal has statistical tables under open terms but no geospatial
 * layers; no national open-data portal runs under the 2023 data strategy;
 * TAMKIN is a private statistical platform without route data; Ramsar and
 * UNESCO hold site polygons and centroids only; the Raid TransMauritania
 * fatbike event keeps its GPS traces private for registered participants.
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
  "ga-ogooue-ivindo",
  "ga-haut-ogooue",
  "ga-ogooue-lolo",
  "ga-ngounie",
  "ga-nyanga",
  "ga-estuaire",
  "ga-ogooue-maritime",
  "ga-moyen-ogooue",
  "gl-kommuneqarfik-sermersooq",
  "gl-nationalparken",
  "gl-qaasuitsup-kommunia",
  "gl-pituffik",
  "gl-qeqqata-kommunia",
  "gl-kommune-kujalleq",
  "sz-lubombo",
  "sz-hhohho",
  "sz-manzini",
  "sz-shiselweni",
  "mr-tiris-zemmour",
  "mr-dakhlet-nouadhibou",
  "mr-adrar",
  "mr-brakna",
  "mr-trarza",
  "mr-gorgol",
  "mr-guidimaka",
];

const GA_CHECK = {
  name: "ANPN / AGEOS / Gabon Tourism / Gabon Eco / UGEO / WRI Atlas Forestier",
  url: "https://ageos.ga/",
  sourceType:
    "ANPN park pages could not be retrieved and park trails appear as named walks in reports without coordinate files, while Minkebe's management plan lists trail geometry as a data gap; AGEOS publishes news and service descriptions for an imagery geoportal with no public vector catalogue or licence; no national geoportal or open data portal exists and Gabon Eco offers statistical indicators only; UGEO is a university GeoNode whose 12 layers are OSM and GADM derivatives; tourism sites are promotional or a hobby Vercel map with point markers only; the WRI Atlas Forestier roads and park boundaries are unlicensed for redistribution and not MTB routes; Gabon VTT and Nomad coverage is journalistic with no geometry",
  reason:
    "no reusable MTB route-line feed: ANPN has no public trail geometry, AGEOS is imagery only, no national geoportal or open-data portal exists, UGEO is OSM-derived, tourism content is promotional, and the Atlas Forestier layers are roads and boundaries under restrictive terms",
};
const GL_CHECK = {
  name: "Dataforsyningen (Klimadatastyrelsen/SDFI) / Asiaq Kortforsyning / NunaGIS / Naalakkersuisut Grunddata / Visit Greenland / hiking.gl / Arctic Circle Trail / municipal plans",
  url: "https://dataforsyningen.dk/data/4771",
  sourceType:
    "Dataforsyningen's Åbent Land Grønland is CC BY 4.0 with GeoPackage line objects for unnamed roads, wheel tracks and paths, and Asiaq settlement basic maps have paths with free attribution terms, but neither has named routes, route IDs or cycling designations; NunaGIS web services list no trail or cycling layer; Naalakkersuisut Grunddata registers cover addresses, buildings, place names and areas without paths; Visit Greenland describes MTB areas in prose with no route files or licence; hiking.gl, Arctic Circle Trail and Visit Nuuk publish hiking GPX tracks under copyright with no reuse licence; South Greenland publishes PDF map sheets only; Qeqqata's Arctic Circle road and Avannaata's municipal plan trail networks are text and PDF maps only",
  reason:
    "no reusable named MTB route-line feed: SDFI and Asiaq open layers are unnamed paths and tracks, NunaGIS and Grunddata have no trail layer, tourism bodies have prose or PDF maps, and hiking GPX files carry copyright with no reuse licence",
};
const SZ_CHECK = {
  name: "Eswatini Tourism Authority / Eswatini National Trust Commission / National Geospatial Information Authority / DRDB GeoNode / Big Game Parks / Mbuluzi Game Reserve / Lubombo Eco Trails",
  url: "https://www.thekingdomofeswatini.com/eswatini-experiences/adventure/cycling/",
  sourceType:
    "Eswatini Tourism Authority pages name MTB areas in prose and offer PDF tourist maps only under terms that require permission for reproduction; the Eswatini National Trust Commission park pages describe Malolotja and Mlawula trails and offer rate-card PDFs without GPX or geometry; the National Geospatial Information Authority publishes cadastral and topographic mapping without a public trail download service; no national open data portal exists and the DRDB GeoNode covers hazard and risk layers only; Big Game Parks describes 13 Mlilwane trails but sells maps in its shops and publishes only Imvelo elevation profiles; Mbuluzi Game Reserve publishes PNG maps without GPX or licence; Lubombo Eco Trails has a promotional brochure only; the World Bank road network is CC BY road centre lines, not MTB routes",
  reason:
    "no reusable MTB route-line feed: tourism has prose and PDF maps under restrictive terms, ENTC publishes park rate-card PDFs, the national mapping agency has no trail download and no open-data portal exists, the DRDB GeoNode is hazard-focused, and park operators sell maps or publish PNG images without licences",
};
const MR_CHECK = {
  name: "Office National du Tourisme / Parc National du Banc d'Arguin / Ministry of Environment / Mauritania Data Portal / no national open data portal / TAMKIN",
  url: "https://visitmauritania.com/",
  sourceType:
    "the Office National du Tourisme publishes prose region pages about trekking, camel and 4x4 tourism without a VTT page, GPX or geometry and no licence; Parc National du Banc d'Arguin holds boundary coordinates in text and management plans promise GIS capacity without published route data under all rights reserved; the Open Data for Africa portal has statistical tables under open terms but no geospatial layers; no national open-data portal runs under the 2023 data strategy; TAMKIN is a private statistical platform without route data; Ramsar and UNESCO hold site polygons and centroids only; the Raid TransMauritania fatbike event keeps its GPS traces private for registered participants",
  reason:
    "no reusable MTB route-line feed: ONT has prose only, PNBA holds boundaries and internal GIS plans, the statistics portal has no geodata, no national open-data portal exists, TAMKIN is private, and the fatbike event keeps its tracks private",
};
const CHECKS = {};
for (const id of REGIONS) {
  const prefix = id.slice(0, 2);
  const base =
    prefix === "ga" ? GA_CHECK
    : prefix === "gl" ? GL_CHECK
    : prefix === "sz" ? SZ_CHECK
    : MR_CHECK;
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
