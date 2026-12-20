#!/usr/bin/env node
/**
 * Official-first checks for the eighty-fifth queue batch: the remaining 10
 * Mozambique provinces (completing Mozambique), 5 Bahrain governorates, 6
 * Kuwait governorates and 9 Oman governorates.
 *
 * Mozambique: unchanged from batch 84 — Visit Mozambique (INATUR) tourism
 * pages describe cycling and national tourist routes in text; the ANE road
 * catalogue holds general roads only; OSM/HDX road layers hold general roads
 * only.
 *
 * Bahrain: the Bahrain Open Data Portal (data.gov.bh) has 515 datasets and
 * none holds cycling or mountain-bike route geometry; the Bahrain Tourism and
 * Exhibitions Authority (btea.bh) publishes destination pages in text; the
 * Nasser bin Hamad Loop page gives a length and video but no route file;
 * OSM/HDX road layers hold general roads only.
 *
 * Kuwait: the national open data portal (data.gov.kw) did not respond; the
 * Ministry of Information (media.gov.kw) publishes general pages with no
 * cycling route geometry; OSM/HDX road layers hold general roads only.
 *
 * Oman: the Oman data portal (data.gov.om) responded but holds no cycling
 * route geometry dataset; Experience Oman mountain-biking pages are text
 * only; the Ministry of Heritage and Tourism reports plans for a
 * mountain-bike trail but publishes no route file; OSM/HDX road layers hold
 * general roads only.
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
  "mz-cabo-delgado",
  "mz-niassa",
  "mz-tete",
  "mz-manica",
  "mz-gaza",
  "mz-zambezia",
  "mz-maputo-mozambique",
  "mz-inhambane",
  "mz-sofala",
  "mz-nampula",
  "bh-al-manamah",
  "bh-ash-shamaliyah",
  "bh-al-janubiyah",
  "bh-al-wusta",
  "bh-al-muharraq",
  "kw-al-jahrah",
  "kw-al-ahmadi",
  "kw-mubarak-al-kabeer",
  "kw-hawalli",
  "kw-al-asimah",
  "kw-al-farwaniyah",
  "om-musandam",
  "om-al-batnah-north",
  "om-al-buraymi",
  "om-al-dhahira",
  "om-dhofar",
  "om-al-wusta-oman",
  "om-ash-sharqiyah-south",
  "om-ash-sharqiyah-north",
  "om-muscat",
];

const CHECKS_BY_PREFIX = {
  mz: {
    name: "Visit Mozambique (INATUR) tourism pages, Portal do Governo de Mocambique and OSM/HDX road datasets",
    url: "https://data.humdata.org/dataset/hotosm_moz_roads",
    licence: "open-database-licence",
    licenceUrl: "https://data.humdata.org/dataset/hotosm_moz_roads",
    reason:
      "no reusable MTB route-line feed: Visit Mozambique (INATUR) tourism pages describe cycling and national tourist routes in text only with no GPX or route geometry; the ANE road catalogue (catalogo.mozgis.gov.mz) holds general roads only; the official tourism and government sites did not respond to direct requests; OSM/HDX road layers hold general roads only; private and community trail sites with GPX are not official",
    sourceType:
      "Visit Mozambique (INATUR, I.P.) publishes cycling and national tourist route pages in text only, with no downloadable GPX or route geometry; the ANE road catalogue (catalogo.mozgis.gov.mz) holds general roads only; the official tourism and government sites did not respond to direct requests; OSM/HDX road layers hold general roads with no trail or cycling route layer; private and community trail sites such as Trailforks, Wikiloc and Komoot are not official",
  },
  bh: {
    name: "Bahrain Open Data Portal, Bahrain Tourism and Exhibitions Authority and OSM/HDX road datasets",
    url: "https://data.humdata.org/dataset/hotosm_bhr_roads",
    licence: "open-database-licence",
    licenceUrl: "https://data.humdata.org/dataset/hotosm_bhr_roads",
    reason:
      "no reusable MTB route-line feed: the Bahrain Open Data Portal (data.gov.bh) holds 515 datasets and a catalogue search found no cycling or mountain-bike route geometry, its Transportation datasets being vehicle and driving-licence records; the Bahrain Tourism and Exhibitions Authority (btea.bh) publishes destination pages in text with no GPX or KML route files; the Nasser bin Hamad Loop page gives only a length and a video with no route geometry file; OSM/HDX road layers hold general roads only; private and community trail sites with GPX are not official",
    sourceType:
      "The Bahrain Open Data Portal (data.gov.bh) holds 515 datasets and no cycling or mountain-bike route geometry dataset was found; its Transportation datasets hold vehicle and driving-licence records; the Bahrain Tourism and Exhibitions Authority (btea.bh) publishes destination pages in text; the Supreme Council for Youth and Sports page for the Nasser bin Hamad Loop gives a length and a video but no downloadable GPX or route geometry; OSM/HDX road layers hold general roads with no trail or cycling route layer; private and community trail sites such as Trailforks, Wikiloc and Komoot are not official",
  },
  kw: {
    name: "Kuwait Ministry of Information portal and OSM/HDX road datasets",
    url: "https://data.humdata.org/dataset/hotosm_kwt_roads",
    licence: "open-database-licence",
    licenceUrl: "https://data.humdata.org/dataset/hotosm_kwt_roads",
    reason:
      "no reusable MTB route-line feed: the national open data portal (data.gov.kw) did not respond and no official open data portal with cycling route geometry was found; the Ministry of Information (media.gov.kw) publishes general pages with no cycling or mountain-bike route geometry or GPX downloads; OSM/HDX road layers hold general roads only; private and community trail sites with GPX are not official",
    sourceType:
      "The national open data portal of Kuwait (data.gov.kw) did not respond and no official open data portal with cycling route geometry was found; the Ministry of Information portal (media.gov.kw) publishes general information with no cycling or mountain-bike route geometry or GPX downloads; OSM/HDX road layers hold general roads with no trail or cycling route layer; private and community trail sites such as Trailforks, Wikiloc and Komoot are not official",
  },
  om: {
    name: "Oman data portal, Ministry of Heritage and Tourism Experience Oman pages and OSM/HDX road datasets",
    url: "https://data.humdata.org/dataset/hotosm_omn_roads",
    licence: "open-database-licence",
    licenceUrl: "https://data.humdata.org/dataset/hotosm_omn_roads",
    reason:
      "no reusable MTB route-line feed: the Oman data portal (data.gov.om) responded but no cycling or mountain-bike route geometry dataset was found; Experience Oman (Ministry of Heritage and Tourism) mountain-biking pages describe routes in text only with no GPX or KML downloads; the Ministry reported plans to develop a mountain-bike trail but publishes no route file; operator networks such as Jebel Sifah are private; OSM/HDX road layers hold general roads only; private and community trail sites with GPX are not official",
    sourceType:
      "The Oman data portal (data.gov.om) responded but no cycling or mountain-bike route geometry dataset was found; Experience Oman (Ministry of Heritage and Tourism) mountain-biking pages describe paths in text only with no downloadable GPX or KML; the Ministry of Heritage and Tourism has reported plans for a dedicated mountain-bike trail but no route-line feed exists yet; operator trail networks such as Jebel Sifah are private; OSM/HDX road layers hold general roads with no trail or cycling route layer; private and community trail sites such as Trailforks, Wikiloc and Komoot are not official",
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
