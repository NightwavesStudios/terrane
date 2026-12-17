#!/usr/bin/env node
/**
 * Official-first checks for the thirteenth queue batch: the next 25 admin-1
 * regions in queue order, Malta local councils starting at Għargħur and
 * ending at Pietà.
 *
 * No reusable open MTB route-line feed exists for Malta (checked across the
 * national portals and tourism/forest pages). All 25 councils record the check
 * and keep OpenStreetMap map-only fill where present; none had trails after
 * the 0.35–60 km length filter, so this batch adds check records only and
 * changes no published trail or area.
 */
import { readFileSync, writeFileSync, existsSync } from "node:fs";

const DATE = "2026-12-17";
const queue = JSON.parse(readFileSync("data/biking/crawl/queue.json", "utf8"));
const sources = JSON.parse(readFileSync("data/biking/sources.json", "utf8"));
const access = JSON.parse(readFileSync("data/biking/crawl/access.json", "utf8"));
const ledger = JSON.parse(readFileSync("data/biking/crawl/ledger.json", "utf8"));
const regionMeta = new Map(queue.regions.map((r) => [r.id, r]));

const REGIONS = [
  "mt-g-arg-ur",
  "mt-san-gwann",
  "mt-iklin",
  "mt-birkirkara",
  "mt-balzan",
  "mt-santa-venera",
  "mt-amrun",
  "mt-marsa",
  "mt-luqa",
  "mt-mqabba",
  "mt-kirkop",
  "mt-safi",
  "mt-g-axaq",
  "mt-zejtun",
  "mt-fgura",
  "mt-tarxien",
  "mt-santa-lucija",
  "mt-gudja",
  "mt-paola",
  "mt-gzira",
  "mt-floriana",
  "mt-ta-xbiex",
  "mt-isla",
  "mt-cospicua",
  "mt-pieta",
];

const MT_CHECK = {
  name: "Malta GeoHub / Transport Malta / VisitMalta / Ambjent Malta National Trails",
  url: "https://geohub.gov.mt/",
  sourceType:
    "Malta GeoHub and Transport Malta publish on-road cycle lanes and Buskett paths under a custom licence; VisitMalta lists three cycling routes as text only; Ambjent Malta's 16 national trails are walking routes without open geometry",
  reason:
    "no reusable MTB route-line feed: official portals publish road cycle lanes or walking trails without an open MTB route layer, and VisitMalta gives cycling routes as text only",
};

function writeJson(file, obj) {
  writeFileSync(file, `${JSON.stringify(obj, null, 1)}\n`);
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

  for (const regionId of REGIONS) {
    const sourceId = `${regionId}-official-check`;
    sources[sourceId] = {
      name: MT_CHECK.name,
      url: MT_CHECK.url,
      tier: 3,
      licence: "government-work-attribution",
      licenceUrl: MT_CHECK.url,
      attribution: MT_CHECK.name,
      retrieved: DATE,
      reusable: true,
      note: `Official-first check ${DATE}: ${MT_CHECK.reason}`,
    };
  }

  for (const regionId of REGIONS) {
    const rec = JSON.parse(readFileSync(`data/biking/records/${regionId}.json`, "utf8"));
    const officialCount = rec.trails.filter((t) => t.accessKind === "official").length;
    const mapOnly = rec.trails.length - officialCount;
    const entry = ledger.done.find((e) => e.id === regionId);
    if (!entry) throw new Error(`ledger has no done entry for ${regionId}`);
    const check = {
      sourceType: MT_CHECK.sourceType,
      scope:
        rec.trails.length === 0
          ? `${MT_CHECK.reason}. No map-data trails were found.`
          : `${MT_CHECK.reason}. Map fallback: ${rec.trails.length} mapped trails stay map-only.`,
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
