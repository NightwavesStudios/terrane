#!/usr/bin/env node
/**
 * Official-first checks for the twenty-eighth queue batch: the next 25 admin-1
 * regions in queue order: the last 5 Samoa districts (completes Samoa with 11)
 * and 20 Maldives atolls.
 *
 * Samoa: no reusable open MTB route-line feed (see batch 27 check).
 *
 * Maldives: no reusable open MTB route-line feed. OneMap publishes island,
 * reef, lagoon, control point and protected-area layers under its Data Usage
 * License but no road, trail, cycleway or route layer; the HDC GIS portal's
 * Hulhumalé Road Centerline is a plain urban road layer with no cycle attribute
 * and no licence, and marked bicycle lanes on Malé and Hulhumalé roads are not
 * published as a named network layer; Visit Maldives and atoll sites describe
 * scenic cycling in prose without maps or geometry under all rights reserved;
 * Addu City Council's land-use plan shows a proposed bicycle route as a
 * map-only PDF without digital geometry or licence; the EPA protected-areas
 * portal uses JPG maps only; data.gov.mv is statistical with no transport-line
 * data; Malé City's ESCAP guidelines propose cycling infrastructure as text
 * only.
 *
 * Each region records its check and keeps OpenStreetMap map-only fill where
 * present; the overlap filter keeps existing country and admin-1 records
 * unchanged.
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
  "ws-atua",
  "ws-va-a-o-fonoti",
  "ws-tuamasaga",
  "ws-a-ana",
  "ws-aiga-i-le-tai",
  "mv-addu",
  "mv-gnaviyani",
  "mv-gaafu-dhaalu",
  "mv-gaafu-alifu",
  "mv-alifu-dhaalu",
  "mv-kaafu",
  "mv-alifu-alifu",
  "mv-baa",
  "mv-lhaviyani",
  "mv-raa",
  "mv-shaviyani",
  "mv-laamu",
  "mv-thaa",
  "mv-dhaalu",
  "mv-meemu",
  "mv-faafu",
  "mv-vaavu",
  "mv-male",
  "mv-noonu",
  "mv-haa-dhaalu",
];

const WS_CHECK = {
  name: "Samoa Tourism Authority / MNRE Spatial Information Agency / Ministry of Lands and Survey / Samoa Country Data Hub / Samoa Environment Data Portal / Outdoor Samoa",
  url: "https://www.samoa.travel/plan-book/getting-around-samoa/biking",
  sourceType:
    "Samoa Tourism Authority biking and tracks-and-trails pages are prose and PDF leaflets with no named MTB trails, geometry or reuse licence; MNRE's Spatial Information Agency releases spatial data only through signed bilateral licence agreements under the Spatial Information Agency Act 2010 and publishes topographic/cadastral data without a recreation trail layer; the Ministry of Lands and Survey site has no download portal; the Samoa Country Data Hub has about 29 statistics and global reference datasets with no trail or cycling data; the SPREP-hosted environment portal offers open terms but its only trail or road layers are OpenStreetMap extracts; Outdoor Samoa sells packaged road touring itineraries and paid app trail info",
  reason:
    "no reusable MTB route-line feed: STA has prose and PDF leaflets, MNRE releases spatial data only by signed licence agreement with no trail layer, the lands site has no downloads, the Country Data Hub has no trail data, the environment portal's only trail or road layers are OpenStreetMap extracts, and operator routes are paid or on sealed roads",
};
const MV_CHECK = {
  name: "OneMap Geomatics Department / HDC GIS Portal / Visit Maldives / Addu City Council / EPA protected areas / national open data portal / Malé City",
  url: "https://readme.onemap.mv/",
  sourceType:
    "OneMap publishes island, reef, lagoon, control point and protected-area layers under its Data Usage License but no road, trail, cycleway or route layer; the HDC GIS portal's Hulhumalé Road Centerline is a plain urban road layer with no cycle attribute and no licence, and marked bicycle lanes on Malé and Hulhumalé roads are not published as a named network layer; Visit Maldives and atoll sites describe scenic cycling in prose without maps or geometry under all rights reserved; Addu City Council's land-use plan shows a proposed bicycle route as a map-only PDF without digital geometry or licence; the EPA protected-areas portal uses JPG maps only; data.gov.mv is statistical with no transport-line data; Malé City's ESCAP guidelines propose cycling infrastructure as text only",
  reason:
    "no reusable MTB route-line feed: OneMap has an open licence but no road or trail layers, HDC's Road Centerline is unlicensed plain urban roads, official tourism and councils describe cycling in prose or map-only planning PDFs, and the national open-data portal is statistical only",
};
const CHECKS = {};
for (const id of REGIONS) {
  const base = id.startsWith("ws-") ? WS_CHECK : MV_CHECK;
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
