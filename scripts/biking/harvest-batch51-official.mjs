#!/usr/bin/env node
/**
 * Official-first checks for the fifty-first queue batch: last 4 Kyrgyzstan
 * provinces, all 8 Niger regions and first 13 Syria governorates.
 *
 * Kyrgyzstan: unchanged from batch 50 — tourism agency pages have no route
 * line files; Visit Kyrgyzstan and the Jyrgalan PDF have no GPX/vector
 * tracks; the national geoportal has no MTB trail layer; community GPX sites
 * are not official.
 *
 * Niger: the Office National du Tourisme / Visit Niger pages describe
 * attractions and circuits in text without coordinates or GPX downloads;
 * NigerData is a directory of open platforms and the official geospatial
 * sources publish boundaries, roads (World Bank/OSM) and humanitarian layers
 * but no recreational trail or cycling layer; community GPX platforms are
 * not official.
 *
 * Syria: the Ministry of Tourism "Tourism Paths" pages give day-by-day text
 * itineraries for governorates without coordinates, route lines or GPX/KML
 * downloads; no open official geospatial trail layer exists; roads from OSM
 * or the UN Geoportal are not an official MTB route feed, and community GPX
 * platforms are not official.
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
  "kg-talas",
  "kg-jalal-abad",
  "kg-batken",
  "kg-bishkek",
  "ne-tahoua",
  "ne-dosso",
  "ne-diffa",
  "ne-maradi",
  "ne-zinder",
  "ne-tillaberi",
  "ne-agadez",
  "ne-niamey",
  "sy-undof",
  "sy-homs-hims",
  "sy-tartus",
  "sy-rif-dimashq",
  "sy-hasaka-al-haksa",
  "sy-ar-raqqah",
  "sy-aleppo",
  "sy-idlib",
  "sy-lattakia",
  "sy-as-suwayda",
  "sy-dar-a",
  "sy-dayr-az-zawr",
  "sy-quneitra",
];

const CHECKS_BY_PREFIX = {
  kg: {
    name: "State Agency for Tourism Development of Kyrgyzstan / Visit Kyrgyzstan / National Geoportal",
    url: "https://tourism.gov.kg/",
    licence: "government-work-attribution",
    licenceUrl: "https://tourism.gov.kg/",
    reason:
      "no reusable MTB route-line feed: the State Agency for Tourism Development publishes statistics, strategy and destination promotion without route-line files; Visit Kyrgyzstan describes mountain-bike rides in text without GPX downloads; the Destination Jyrgalan Kyrgyzstan Biking Trails catalog is a PDF without vector tracks; Silk Road Mountain Race tracks sit on a private event's Ride with GPS account; the national geoportal has base, cadastral and thematic layers but no MTB trail layer; freebike.kg and other GPX sites are community platforms, not official",
    sourceType:
      "The State Agency for Tourism Development (tourism.gov.kg) publishes tourism statistics, strategy and destination promotion without trail geometry or downloads; Visit Kyrgyzstan and Destination Jyrgalan pages describe mountain-bike routes in text and a PDF catalog without GPX or vector tracks; Silk Road Mountain Race tracks sit on a private event's Ride with GPS account; the national geoportal publishes base, cadastral and thematic layers but no recreational trail layer; community GPX platforms are not official",
  },
  ne: {
    name: "Office National du Tourisme du Niger / Visit Niger / Niger open geospatial sources",
    url: "https://visit-niger.com/",
    licence: "government-work-attribution",
    licenceUrl: "https://visit-niger.com/",
    reason:
      "no reusable MTB route-line feed: Visit Niger and tourism pages describe attractions and circuits in text without coordinates or GPX/KML downloads; open geospatial sources for Niger publish boundaries, World Bank and OpenStreetMap roads, and humanitarian layers but no recreational trail or cycling layer; community GPX platforms and cycling guides are not official",
    sourceType:
      "Visit Niger attraction pages confirm sites and approximate distances in text without GPX or route-line downloads; NigerData is a directory of platforms, and the available official geospatial layers cover boundaries, roads and humanitarian themes with no trail or cycling layer; community GPX platforms and private cycling guides are not official",
  },
  sy: {
    name: "Syrian Ministry of Tourism (MOTS) Tourism Paths",
    url: "https://mots.gov.sy/en/list/57225/Tourism-Paths",
    licence: "government-work-attribution",
    licenceUrl: "https://mots.gov.sy/en/",
    reason:
      "no reusable MTB route-line feed: Ministry of Tourism Tourism Paths pages give day-by-day text itineraries for governorates without coordinates, route lines or GPX/KML downloads; no open official geospatial trail layer exists; OpenStreetMap and UN Geoportal roads are not an official MTB route feed; community GPX platforms are not official",
    sourceType:
      "Ministry of Tourism Tourism Paths pages describe multi-day itineraries for governorates in text without coordinates, maps or downloadable GPX/KML tracks; no open official geospatial trail layer exists; road layers from OpenStreetMap and the UN Geoportal are not an official trail feed, and community GPX platforms are not official",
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
