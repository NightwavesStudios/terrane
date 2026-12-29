#!/usr/bin/env node
/**
 * Official-first checks and harvest for batch 233: the next 35 regions of the
 * queue. All 35 are German districts: 5 in Bayern (Lindau through Oberallgau),
 * 19 in Brandenburg (Berlin through Uckermark), 2 in Bremen, Hamburg, and 8 in
 * Hessen (Darmstadt through Hochtaunuskreis). Boxes were checked against
 * germany.poly. Two new names collide with existing city-state regions:
 * Berlin and Hamburg, so only the new districts are renamed to
 * "Berlin, Germany" and "Hamburg, Germany" (like Brest/Vienne/Mayenne/Paris,
 * France).
 *
 * The crawl is map-only unless a source is found. Official-first check: no
 * national, regional or Land open-licensed bulk feed of named mountain-bike
 * route lines was found for these districts. The parent state records (admin1)
 * already hold the mapped trails from the same extract, so the overlap filter
 * withholds duplicates at the same name and first point.
 */
import { readFileSync, readdirSync, writeFileSync, existsSync } from "node:fs";
import path from "node:path";

const DATE = "2026-12-29";
const QUEUE_FILE = "data/biking/crawl/queue-admin3.json";
const queue = JSON.parse(readFileSync(QUEUE_FILE, "utf8"));
const sources = JSON.parse(readFileSync("data/biking/sources.json", "utf8"));
const access = JSON.parse(readFileSync("data/biking/crawl/access.json", "utf8"));
const ledger = JSON.parse(readFileSync("data/biking/crawl/ledger.json", "utf8"));
const regionMeta = new Map(queue.regions.map((r) => [r.id, r]));

const REGIONS = [
  "de-district-lindau-bodensee",
  "de-district-ostallgau",
  "de-district-unterallgau",
  "de-district-donau-ries",
  "de-district-oberallgau",
  "de-district-berlin",
  "de-district-brandenburg-an-der-havel-kreisfreie-stadt",
  "de-district-cottbus-kreisfreie-stadt",
  "de-district-frankfurt-oder-kreisfreie-stadt",
  "de-district-potsdam-kreisfreie-stadt",
  "de-district-barnim",
  "de-district-dahme-spreewald",
  "de-district-elbe-elster",
  "de-district-havelland",
  "de-district-markisch-oderland",
  "de-district-oberhavel",
  "de-district-oberspreewald-lausitz",
  "de-district-oder-spree",
  "de-district-ostprignitz-ruppin",
  "de-district-potsdam-mittelmark",
  "de-district-prignitz",
  "de-district-spree-nei-e",
  "de-district-teltow-flaming",
  "de-district-uckermark",
  "de-district-bremen-kreisfreie-stadt",
  "de-district-bremerhaven-kreisfreie-stadt",
  "de-district-hamburg",
  "de-district-darmstadt-kreisfreie-stadt",
  "de-district-frankfurt-am-main-kreisfreie-stadt",
  "de-district-offenbach-am-main-kreisfreie-stadt",
  "de-district-wiesbaden-kreisfreie-stadt",
  "de-district-bergstra-e",
  "de-district-darmstadt-dieburg",
  "de-district-gro-gerau",
  "de-district-hochtaunuskreis",
];

const DE_CHECK = {
  name: "German national, state and district open data (GovData, BayernAtlas, BayernCloud, LGL Baden-Wuerttemberg, state and district open data portals), plus OpenStreetMap",
  url: "https://www.govdata.de/",
  licence: "government-work-attribution",
  licenceUrl: "https://www.govdata.de/",
  reason:
    "no national, regional or Land open-licensed bulk feed of named mountain-bike route lines was found for these 35 Bavarian districts; OpenData portals and state geoportals publish base maps, terrain and forest data rather than a named MTB route-line feed with an open licence, regional tourism route pages are not an open bulk dataset, and the parent state records (admin1: Bayern) already hold the mapped trails from the same OSM extract and are not republished; OSM map-only candidates stay map-only unless the overlap filter matches an existing record (including the parent state records) at the same name and point, so heavy overlap with the state records is withheld as duplicates; no duplicate slugs; the extract guard and all filters are unchanged",
  sourceType:
    "the parent state records (admin1) already hold the mapped trails and are not republished; no per-district open-licensed MTB route-line feed was found; OSM map-only trails stay map-only unless an existing-record duplicate is found",
};
const CHECKS = {};
for (const id of REGIONS) {
  if (!regionMeta.has(id)) throw new Error(`queue has no region ${id}`);
  CHECKS[id] = { ...DE_CHECK, sourceId: `${id}-official-check` };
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

async function main() {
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
    const scope =
      rec.trails.length === 0
        ? `${c.reason}. No map-data trails were found.`
        : `${c.reason}. Map fallback: ${rec.trails.length} mapped trails stay map-only.`;
    access.regions[regionId] = {
      access: "map-only",
      source: null,
      sourceType: c.sourceType,
      scope,
    };
    entry.batch = DATE;
    entry.finished = DATE;
    entry.access = "map-only";
    entry.accessScope = scope;
    entry.source = null;
    entry.sourceType = c.sourceType;
    entry.trails = rec.trails.length;
    entry.official = officialCount;
    entry.mapOnly = mapOnly;
    entry.withheld = rec.rejected.length;
    entry.areas = rec.areas.length;
    entry.note = scope;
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
    regions: ledger.done.length + ledger.failed.length + ledger.queued.length,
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
await main();
