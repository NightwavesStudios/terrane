#!/usr/bin/env node
/**
 * Official-first checks for the forty-seventh queue batch: remaining 13
 * Mongolia aimags, all 5 Togo regions and first 7 Nicaragua departments.
 *
 * Mongolia: unchanged from batch 46 — Ministry of Environment and Tourism and
 * tourism pages describe cycling tours without downloadable route lines; the
 * Unified Open Data Portal and ALAGaC have basic spatial data (boundaries,
 * roads, land, imagery) but no recreational MTB trail layer; private guesthouse
 * GPS libraries and community GPX platforms are not official.
 *
 * Togo: geodata.gouv.tg publishes 177 public infrastructure datasets (CSV,
 * XLSX, KML, GeoJSON, SHP) across 15 sectors including culture/tourism,
 * transport and sports, but they cover socio-economic infrastructure —
 * classified roads, road network, buildings, protected forests — with no
 * recreational trails or MTB routes. opendata.gouv.tg holds statistics and
 * administrative datasets. Togo Tourisme describes VTT as an activity without
 * route files; the Togo Jungle Challenge article describes an event without
 * GPX tracks; community GPX sites are not official.
 *
 * Nicaragua: INTUR news and visitanicaragua pages describe cycling routes and
 * events in text without downloadable tracks; INETER's IDEC geospatial portal
 * publishes cadastre, boundaries and infrastructure layers but no MTB trail
 * layer; community GPX platforms are not official.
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
  "mn-bulgan",
  "mn-uvs",
  "mn-selenge",
  "mn-dzavhan",
  "mn-hentiy",
  "mn-darhan-uul",
  "mn-tov",
  "mn-arhangay",
  "mn-orhon",
  "mn-dundgovi",
  "mn-ovorhangay",
  "mn-govi-sumber",
  "mn-ulaanbaatar",
  "tg-savanes",
  "tg-kara",
  "tg-centre-togo",
  "tg-plateaux-togo",
  "tg-maritime",
  "ni-rio-san-juan",
  "ni-atlantico-norte",
  "ni-jinotega",
  "ni-nueva-segovia",
  "ni-chinandega",
  "ni-madriz",
  "ni-rivas",
];

const CHECKS_BY_PREFIX = {
  mn: {
    name: "Mongolia Ministry of Environment and Tourism / ALAGaC Geodesy and Cartography Agency / Unified Open Data Portal",
    url: "https://en.gazar.gov.mn/p/oron-zajn-neelttej-g-gd-l",
    licence: "government-work-attribution",
    licenceUrl: "https://en.gazar.gov.mn/p/oron-zajn-neelttej-g-gd-l",
    reason:
      "no reusable MTB route-line feed: the Ministry of Environment and Tourism and tourism pages describe cycling tours without downloadable route lines; the Unified Open Data Portal and ALAGaC geospatial data have basic spatial datasets (boundaries, roads, land, imagery) but no recreational MTB trail layer; private guesthouse GPS libraries and community GPX platforms are not official",
    sourceType:
      "Ministry of Environment and Tourism and tourism pages describe cycling tours and itineraries in text without GPX/KML/GeoJSON downloads; ALAGaC and the Unified Open Data Portal publish basic spatial data (geodesy, cadastre, land management, boundaries, roads) but no trail layer; private guesthouse GPS track libraries and community GPX platforms are not official open data",
  },
  tg: {
    name: "République Togolaise Géodata / opendata.gouv.tg / Ministère de l'Industrie et du Tourisme / Togo Tourisme",
    url: "https://geodata.gouv.tg/donnees",
    licence: "government-work-attribution",
    licenceUrl: "https://geodata.gouv.tg/informations-juridiques",
    reason:
      "no reusable MTB route-line feed: geodata.gouv.tg publishes 177 public infrastructure datasets (CSV, XLSX, KML, GeoJSON, SHP) across 15 sectors including culture/tourism, transport and sport, but only socio-economic infrastructure such as classified roads, road network, buildings and protected forests — no recreational trails or MTB routes; opendata.gouv.tg holds statistics and administrative datasets; Togo Tourisme describes VTT as an activity without route files; the Togo Jungle Challenge article describes an event without GPX tracks; community GPX sites are not official",
    sourceType:
      "Géodata Togo open-data portal publishes infrastructure census layers with CSV/XLSX/KML/GeoJSON/SHP downloads (classified roads, road network, sidewalks, transport buildings, sports facilities, classified forests) but no trail or MTB route layer; opendata.gouv.tg publishes public statistics and directories without trail geometry; Togo Tourisme destination pages mention VTT without downloadable maps or tracks; RepubliqueTogolaise.tg news describes the Togo Jungle Challenge event without route files",
  },
  ni: {
    name: "INTUR Nicaragua / Visit Nicaragua / INETER IDEC",
    url: "https://www.intur.gob.ni/2016/03/15/ciclismo-montana-recreativo",
    licence: "government-work-attribution",
    licenceUrl: "https://www.intur.gob.ni/",
    reason:
      "no reusable MTB route-line feed: INTUR news and visitanicaragua pages describe cycling routes and events in text without downloadable tracks; INETER's IDEC geospatial portal publishes cadastre, boundaries and infrastructure layers but no MTB trail layer; community GPX platforms are not official",
    sourceType:
      "INTUR Nicaragua news, event pages and Visit Nicaragua cycling articles describe routes in text without GPX/KML/GeoJSON downloads; INETER's IDEC geospatial infrastructure portal publishes cadastre, boundaries and base layers but no recreational trail or MTB route layer; community GPX platforms are not official",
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
