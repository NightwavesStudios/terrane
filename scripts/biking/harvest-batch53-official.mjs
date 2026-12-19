#!/usr/bin/env node
/**
 * Official-first checks for the fifty-third queue batch: 22 more Burkina Faso
 * provinces and first 3 Angola provinces.
 *
 * Burkina Faso: unchanged from batch 52 — IGB's BNDT topographic base, BDOT
 * land-cover base and general tourist maps publish roads, localities,
 * hydrography and land cover but no trail or cycling layer and no open route
 * files; tourism pages describe circuits in text; OSM/HDX roads are not an
 * official route-line feed; community GPX platforms are not official.
 *
 * Angola: the Angola GeoPortal (Esri Africa) and IGCA topographic and
 * administrative mapping publish base maps, old maps, boundaries and
 * topocadastral layers but no recreational trail or cycling layer and no
 * official GPX/route downloads; tourism pages describe destinations in text;
 * OSM/HDX roads are not an official route-line feed and community GPX
 * platforms are not official.
 */
import { readFileSync, readdirSync, writeFileSync, existsSync } from "node:fs";
import path from "node:path";

const DATE = "2026-12-19";
const queue = JSON.parse(readFileSync("data/biking/crawl/queue.json", "utf8"));
const sources = JSON.parse(readFileSync("data/biking/sources.json", "utf8"));
const access = JSON.parse(readFileSync("data/biking/crawl/access.json", "utf8"));
const ledger = JSON.parse(readFileSync("data/biking/crawl/ledger.json", "utf8"));
const regionMeta = new Map(queue.regions.map((r) => [r.id, r]));

const REGIONS = [
  "bf-bale",
  "bf-sanguie",
  "bf-tuy",
  "bf-bougouriba",
  "bf-mou-houn",
  "bf-kouritenga",
  "bf-ganzourgou",
  "bf-zoundweogo",
  "bf-ziro",
  "bf-boulkiemde",
  "bf-kadiogo",
  "bf-oubritenga",
  "bf-gourma",
  "bf-gnagna",
  "bf-bazega",
  "bf-kourweogo",
  "bf-nayala",
  "bf-passore",
  "bf-zondoma",
  "bf-namentenga",
  "bf-sanmatenga",
  "bf-bam",
  "ao-cabinda",
  "ao-cuando-cubango",
  "ao-moxico",
];

const CHECKS_BY_PREFIX = {
  bf: {
    name: "Institut Géographique du Burkina (IGB) / Ministère du Tourisme du Burkina Faso",
    url: "https://www.igb.bf/bases-de-donnees-spatiales",
    licence: "government-work-attribution",
    licenceUrl: "https://www.igb.bf/",
    reason:
      "no reusable MTB route-line feed: the Ministry of Tourism and IGB tourism pages describe destinations and circuits in text and general tourist maps; IGB's digital bases are the BNDT topographic base and BDOT land-cover base, which publish roads, localities, hydrography and land cover but no recreational trail or cycling layer and no open route files; OSM/HDX roads are not an official route-line feed; community GPX platforms are not official",
    sourceType:
      "IGB publishes the BNDT topographic base, BDOT land-cover base and a general tourist map series at 1:300,000 to 1:1,000,000 covering roads, localities, hydrography and land cover, with no trail or cycling layer and no downloadable route files; the SDG Data Hub holds statistical layers; tourism pages describe circuits in text and community GPX platforms are not official",
  },
  ao: {
    name: "Angola GeoPortal / Instituto Geográfico e Cadastral de Angola (IGCA)",
    url: "https://angola-geoportal-powered-by-esri-africa.hub.arcgis.com/",
    licence: "government-work-attribution",
    licenceUrl: "https://angola-geoportal-powered-by-esri-africa.hub.arcgis.com/",
    reason:
      "no reusable MTB route-line feed: the Angola GeoPortal and IGCA topographic and administrative mapping publish base maps, old maps, boundaries, hydrography and topocadastral layers but no recreational trail or cycling layer and no official GPX/route downloads; tourism pages describe destinations in text; OSM/HDX roads are not an official route-line feed and community GPX platforms are not official",
    sourceType:
      "The Angola GeoPortal (Esri Africa) and IGCA mapping publish base maps, old maps, administrative boundaries, hydrography and 1:25,000 topographic sheets but no trail or cycling layer and no open route files; tourism pages describe destinations in text; OSM/HDX roads are not an official trail feed and community GPX platforms are not official",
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
