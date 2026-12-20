#!/usr/bin/env node
/**
 * Official-first checks for the eightieth queue batch: the last 5 Zimbabwe
 * provinces (completing Zimbabwe), 17 Sudan states and 8 Cameroon regions.
 *
 * Zimbabwe: unchanged from batch 79 — the Zimbabwe Tourism Authority and
 * ZimParks portals describe parks and destinations in text with no route
 * geometry or GPX under an open licence; OSM/HDX road layers hold general
 * roads only; private and community trail sites with GPX are not official.
 *
 * Sudan: the national government portal publishes no route geometry or GPX
 * under an open licence and the tourism ministry site did not respond;
 * OSM/HDX road layers hold general roads only; private and community trail
 * sites with GPX are not official.
 *
 * Cameroon: the Ministry of Tourism and Leisure portal publishes tourism
 * news and destination text with no GPX or route geometry; the National
 * Cartography Institute geoportal refused scripted requests and no open
 * cycling-route dataset was found; OSM/HDX road layers hold general roads
 * only; private and community trail sites with GPX are not official.
 */
import { readFileSync, readdirSync, writeFileSync, existsSync } from "node:fs";
import path from "node:path";

const DATE = "2026-12-20";
const queue = JSON.parse(readFileSync("data/biking/crawl/queue.json", "utf8"));
const sources = JSON.parse(readFileSync("data/biking/sources.json", "utf8"));
const access = JSON.parse(readFileSync("data/biking/crawl/access.json", "utf8"));
const ledger = JSON.parse(readFileSync("data/biking/crawl/ledger.json", "utf8"));
const regionMeta = new Map(queue.regions.map((r) => [r.id, r]));

const REGIONS = [
  "zw-mashonaland-east",
  "zw-manicaland",
  "zw-midlands",
  "zw-harare",
  "zw-bulawayo",
  "sd-central-darfur",
  "sd-southern-darfur",
  "sd-gedarif",
  "sd-blue-nile",
  "sd-sennar",
  "sd-northern-sudan",
  "sd-river-nile",
  "sd-north-darfur",
  "sd-western-darfur",
  "sd-red-sea",
  "sd-kassala",
  "sd-white-nile",
  "sd-south-kordufan",
  "sd-eastern-darfur",
  "sd-gezira",
  "sd-khartoum",
  "sd-north-kordufan",
  "cm-sud-cameroon",
  "cm-extreme-nord",
  "cm-nord-cameroon",
  "cm-adamaoua",
  "cm-nord-ouest-cameroon",
  "cm-sud-ouest",
  "cm-est",
  "cm-littoral-cameroon",
];

const CHECKS_BY_PREFIX = {
  zw: {
    name: "Zimbabwe Tourism Authority and ZimParks portals and OSM/HDX road datasets",
    url: "https://data.humdata.org/dataset/hotosm_zwe_roads",
    licence: "open-database-licence",
    licenceUrl: "https://data.humdata.org/dataset/hotosm_zwe_roads",
    reason:
      "no reusable MTB route-line feed: the Zimbabwe Tourism Authority and ZimParks portals publish park and destination information with no route geometry or GPX under an open licence; no national open data portal with cycling route geometry was found; OSM/HDX road layers hold general roads only; private and community trail sites with GPX are not official",
    sourceType:
      "The Zimbabwe Tourism Authority and ZimParks (Zimbabwe Parks and Wildlife Management Authority) portals publish park, destination and activity information with no downloadable trail or cycling route files or open route export; no national open data portal with cycling route geometry was found; OSM/HDX road layers hold general roads with no trail or cycling route layer; private and community trail sites such as Trailforks, Wikiloc and Komoot are not official",
  },
  sd: {
    name: "Sudan national government portal, tourism pages and OSM/HDX road datasets",
    url: "https://data.humdata.org/dataset/hotosm_sdn_roads",
    licence: "open-database-licence",
    licenceUrl: "https://data.humdata.org/dataset/hotosm_sdn_roads",
    reason:
      "no reusable MTB route-line feed: the national government portal publishes no route geometry or GPX under an open licence and the tourism ministry site did not respond; no national open data portal with cycling route geometry was found; OSM/HDX road layers hold general roads only; private and community trail sites with GPX are not official",
    sourceType:
      "Sudan's national government portal publishes government news and service information with no trail or cycling route geometry or open route export, and the tourism ministry web domain did not respond; no national open data portal with cycling route geometry was found; OSM/HDX road layers hold general roads with no trail or cycling route layer; private and community trail sites such as Trailforks, Wikiloc and Komoot are not official",
  },
  cm: {
    name: "Cameroon Ministry of Tourism and Leisure portal, National Cartography Institute geoportal and OSM/HDX road datasets",
    url: "https://data.humdata.org/dataset/hotosm_cmr_roads",
    licence: "open-database-licence",
    licenceUrl: "https://data.humdata.org/dataset/hotosm_cmr_roads",
    reason:
      "no reusable MTB route-line feed: the Ministry of Tourism and Leisure portal publishes tourism news and destination text with no GPX or route geometry; the National Cartography Institute geoportal refused scripted requests and no open cycling-route dataset was found; OSM/HDX road layers hold general roads only; private and community trail sites with GPX are not official",
    sourceType:
      "Cameroon's Ministry of Tourism and Leisure portal (mintoul.gov.cm) publishes tourism news, destinations and events in text with no downloadable GPX or route geometry; the National Cartography Institute geoportal (geoportail.cm) refused scripted requests and no open cycling-route dataset was found; OSM/HDX road layers hold general roads with no trail or cycling route layer; private and community trail sites such as Trailforks, Wikiloc and Komoot are not official",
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
