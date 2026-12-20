#!/usr/bin/env node
/**
 * Official-first checks for the seventy-seventh queue batch: the last 11
 * Somalia regions (completing Somalia), 9 Mali regions, 9 Bolivia
 * departments and Macao.
 *
 * Somalia: unchanged from batch 76 — the Department of Tourism website
 * publishes no route files or route geometry; OSM/HDX road layers hold
 * general roads only; private and community trail sites with GPX are not
 * official.
 *
 * Mali: no Malian tourism or sports authority publishes route geometry or
 * an open route export; the Ministry of Youth and Sports portal publishes no
 * route files; OSM/HDX road layers hold general roads only; private and
 * community trail sites with GPX are not official.
 *
 * Bolivia: SERNAP protected-area pages publish no trail or cycling route
 * geometry; the national open data portal datos.gob.bo returned HTTP 403 to
 * scripted searches and no open cycling-route dataset was found; OSM/HDX
 * road layers hold general roads only; private and community trail sites
 * with GPX are not official.
 *
 * Macao: the Government Tourism Office describes cycling in text; the
 * data.gov.mo Municipal Activity Venues open dataset lists walking trails
 * and cycle tracks as single point locations only; the DSCC Online Map
 * walking and cycling trail layers are all-rights-reserved and cover
 * walking trails and waterfront cycle tracks, not MTB routes; OSM/HDX road
 * layers hold general roads only; private and community trail sites with
 * GPX are not official.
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
  "so-galguduud",
  "so-hiiraan",
  "so-bakool",
  "so-gedo",
  "so-bari",
  "so-jubbada-hoose",
  "so-jubbada-dhexe",
  "so-shabeellaha-hoose",
  "so-banaadir",
  "so-shabeellaha-dhexe",
  "so-bay",
  "ml-kayes",
  "ml-timbuktu",
  "ml-gao",
  "ml-mopti",
  "ml-segou",
  "ml-sikasso",
  "ml-koulikoro",
  "ml-kidal",
  "ml-bamako",
  "bo-la-paz-bolivia",
  "bo-oruro",
  "bo-potosi",
  "bo-tarija",
  "bo-santa-cruz-bolivia",
  "bo-chuquisaca",
  "bo-pando",
  "bo-el-beni",
  "bo-cochabamba",
  "mo-macau-macao-s-a-r",
];

const CHECKS_BY_PREFIX = {
  so: {
    name: "Somalia tourism pages and OSM/HDX road datasets",
    url: "https://data.humdata.org/dataset/hotosm_som_roads",
    licence: "open-database-licence",
    licenceUrl: "https://data.humdata.org/dataset/hotosm_som_roads",
    reason:
      "no reusable MTB route-line feed: the Somalia Department of Tourism website publishes no route files or route geometry; OSM/HDX road layers hold general roads only; private and community trail sites with GPX are not official",
    sourceType:
      "The Somalia Department of Tourism website publishes no route files or route geometry and no national tourism or transport body publishes route-line files or an open route export; OSM/HDX road layers hold general roads with no trail or cycling route layer; private and community trail sites such as Trailforks, Wikiloc and Komoot are not official",
  },
  ml: {
    name: "Mali Ministry of Youth and Sports portal, national tourism web pages and OSM/HDX road datasets",
    url: "https://data.humdata.org/dataset/hotosm_mli_roads",
    licence: "open-database-licence",
    licenceUrl: "https://data.humdata.org/dataset/hotosm_mli_roads",
    reason:
      "no reusable MTB route-line feed: the Ministry of Youth and Sports portal publishes no route files and the national tourism web domains did not resolve, so no official route geometry or open route export was found; OSM/HDX road layers hold general roads only; private and community trail sites with GPX are not official",
    sourceType:
      "Mali has no national open data portal and the national tourism web domains did not resolve; the Ministry of Youth and Sports portal publishes no route-line files or cycling route geometry, so no official route feed with an open licence was found; OSM/HDX road layers hold general roads with no trail or cycling route layer; private and community trail sites such as Trailforks, Wikiloc and Komoot are not official",
  },
  bo: {
    name: "Bolivia SERNAP protected-area pages, national open data portal and OSM/HDX road datasets",
    url: "https://data.humdata.org/dataset/hotosm_bol_roads",
    licence: "open-database-licence",
    licenceUrl: "https://data.humdata.org/dataset/hotosm_bol_roads",
    reason:
      "no reusable MTB route-line feed: SERNAP protected-area pages publish no trail or cycling route geometry; the national open data portal datos.gob.bo returned HTTP 403 to scripted searches and no open cycling-route dataset was found; OSM/HDX road layers hold general roads only; private and community trail sites with GPX are not official",
    sourceType:
      "Bolivia's SERNAP (Servicio Nacional de Areas Protegidas) publishes protected-area information without trail or cycling route geometry or downloadable route files; the national open data portal datos.gob.bo returned HTTP 403 to scripted requests and no open cycling-route dataset was found; OSM/HDX road layers hold general roads with no trail or cycling route layer; private and community trail sites such as Trailforks, Wikiloc and Komoot are not official",
  },
  mo: {
    name: "Macao Government Tourism Office cycling page, data.gov.mo open data platform and OSM/HDX road datasets",
    url: "https://data.humdata.org/dataset/hotosm_mac_roads",
    licence: "open-database-licence",
    licenceUrl: "https://data.humdata.org/dataset/hotosm_mac_roads",
    reason:
      "no reusable MTB route-line feed: the Macao Government Tourism Office describes cycling in text; the data.gov.mo Municipal Activity Venues open dataset lists walking trails and cycle tracks as single point locations only; the DSCC Online Map walking and cycling trail layers are all-rights-reserved and cover walking trails and waterfront cycle tracks, not MTB routes; OSM/HDX road layers hold general roads only; private and community trail sites with GPX are not official",
    sourceType:
      "The Macao Government Tourism Office describes cycling in text with no route files; the data.gov.mo open data platform (Municipal Affairs Bureau Municipal Activity Venues dataset, JSON, completely open with free use and redistribution on attribution) lists walking trails and cycle tracks with one point coordinate each and no route lines; the Cartography and Cadastre Bureau Online Map walking and cycling trail layers are served under an all-rights-reserved notice and cover walking trails and waterfront cycle tracks rather than MTB routes; OSM/HDX road layers hold general roads with no trail or cycling route layer; private and community trail sites such as Trailforks, Wikiloc, Bikemap and Komoot are not official",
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
