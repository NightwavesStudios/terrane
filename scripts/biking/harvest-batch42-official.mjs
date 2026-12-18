#!/usr/bin/env node
/**
 * Official-first checks for the forty-second queue batch: the next 25 queue
 * regions, 13 Azerbaijan districts and all 12 Benin departments.
 *
 * Azerbaijan: no reusable MTB route-line feed, unchanged from batches 39-41.
 *
 * Benin: IGN Benin national geographic catalogue publishes 14 open GeoJSON
 * datasets under Licence Ouverte 2.0 (Etalab): administrative limits,
 * localities, protected areas, hydrography, GNSS stations, and three transport
 * layers (motorable tracks, classified road network, complete road network).
 * The protected areas and hydrography layers are extracts of OpenStreetMap.
 * No layer contains recreational trails, MTB routes or cycle tracks. The
 * national tourism board and protected-area pages (Pendjari, W) describe
 * guided safari and walking circuits without downloadable track files, and
 * community GPX sites are not official sources.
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
  "az-ucar",
  "az-qobustan",
  "az-ismay-ll",
  "az-yevlakh-rayon",
  "az-g-nc",
  "az-ming-cevir",
  "az-goycay",
  "az-agdas",
  "az-agcab-di",
  "az-stepanakert",
  "az-yevlakh",
  "az-naftalan",
  "az-s-ki-azerbaijan",
  "bj-alibori",
  "bj-borgou",
  "bj-plateau",
  "bj-collines",
  "bj-oueme",
  "bj-atakora",
  "bj-donga",
  "bj-zou",
  "bj-kouffo",
  "bj-mono",
  "bj-atlantique",
  "bj-littoral",
];

const AZ_CHECK = {
  name: "Azerbaijan Tourism Board / Ministry of Ecology and Natural Resources / State Statistics Committee / Geodesy and Cartography Agency / AYNA / National Geoportal",
  url: "https://nationalparks.az/marsrutlar",
  licence: "government-work-attribution",
  licenceUrl: "https://nationalparks.az/marsrutlar",
  reason:
    "no reusable MTB route-line feed: Tourism Board pages have no line downloads and forbid reuse, park route lists are text only without coordinates, opendata.az has statistics and park points but no trails, AYNA cycle lanes are urban Baku only, the national geoportal has no public endpoint, and resort pages have no open data",
  sourceType:
    "Azerbaijan Tourism Board trail pages offer image/PDF maps without GPX/KML/GeoJSON and its terms prohibit reuse without written consent; the tourism digital map is a Baku trip planner with no route export; Ministry of Ecology and Natural Resources and national park route lists describe hiking/riding routes by name and length without coordinates or track files; opendata.az has CC0 statistical tourism tables and CC BY park coordinate points, not trails; AYNA publishes a CC0 KMZ of Baku urban bicycle lanes, not mountain-bike trails; the national geoportal has no public download or WFS endpoint and the cadastre portal is paid; Shahdag and Tufandag resort pages are commercial with no open trail data",
};
const BJ_CHECK = {
  name: "IGN Bénin (Institut Géographique National) / Office National du Tourisme / Agence Nationale des Parcs Nationaux",
  url: "https://ign.bj/donnees",
  licence: "LOV2",
  licenceUrl: "https://ign.bj/legal/licences",
  reason:
    "no reusable MTB route-line feed: the IGN Benin open catalogue has 14 GeoJSON datasets under Licence Ouverte 2.0 (administrative limits, localities, protected areas, hydrography, GNSS stations and three road layers - motorable tracks, classified roads and complete road network) with no trails, MTB routes or cycle tracks; protected areas and hydrography are OpenStreetMap extracts; national park and tourism pages describe guided safari and walking circuits without downloadable tracks; community GPX sites are not official",
  sourceType:
    "IGN Benin national catalogue publishes 14 open GeoJSON datasets under Licence Ouverte 2.0 (Etalab): administrative limits, localities, protected areas, hydrography, GNSS stations, motorable tracks, classified road network and complete road network; protected areas and hydrography are OpenStreetMap extracts; no recreational trails, MTB routes or cycle tracks exist in the catalogue; Office National du Tourisme and national park pages describe guided safari and walking circuits without downloadable track files; community GPX sites are not official",
};
const CHECKS = {};
for (const id of REGIONS) {
  const c = id.startsWith("az-") ? AZ_CHECK : BJ_CHECK;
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
