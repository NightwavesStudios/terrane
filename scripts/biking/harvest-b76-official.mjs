#!/usr/bin/env node
/**
 * Official-first checks for the seventy-sixth queue batch: the last 2
 * Malawi districts (completing Malawi), 8 Pakistan regions, 18 Bosnia and
 * Herzegovina regions and 2 Somalia regions.
 *
 * Malawi: unchanged from batch 75 — Malawi Tourism describes cycling in
 * text; Dzalanyama GPX files come from a private lodge with no open licence;
 * OSM/HDX road layers hold general roads only; private and community sites
 * are not official.
 *
 * Pakistan: the Islamabad Wildlife Management Board publishes trail pages
 * with PDF and JPG maps only; PTDC publishes geo-tagged destination points;
 * provincial road maps are PDF; OSM/HDX road layers hold general roads only;
 * private and community trail sites with GPX are not official.
 *
 * Bosnia and Herzegovina: the FBiH Federal Geodetic Administration
 * GeoPortal and WFS services cover boundaries, orthophoto, cadastre and
 * main roads only; the Republika Srpska tourist organisation lists cycling
 * routes in text; OSM/HDX road layers hold general roads only; association
 * route portals and community trail sites with GPX are not official.
 *
 * Somalia: the Department of Tourism website publishes no route files or
 * route geometry; OSM/HDX road layers hold general roads only; private and
 * community trail sites with GPX are not official.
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
  "mw-blantyre",
  "mw-ntchisi",
  "pk-northern-areas",
  "pk-k-p",
  "pk-f-a-t-a",
  "pk-baluchistan",
  "pk-punjab",
  "pk-sind",
  "pk-azad-kashmir",
  "pk-f-c-t",
  "ba-herzegovina-neretva",
  "ba-trebinje",
  "ba-foca",
  "ba-banja-luka",
  "ba-una-sana",
  "ba-doboj",
  "ba-posavina",
  "ba-brcko-distrikt",
  "ba-bijeljina",
  "ba-west-bosnia",
  "ba-west-herzegovina",
  "ba-vlasenica",
  "ba-central-bosnia",
  "ba-zenica-doboj",
  "ba-tuzla",
  "ba-sarajevo-romanija",
  "ba-sarajevo",
  "ba-bosnian-podrinje",
  "so-nugaal",
  "so-mudug",
];

const CHECKS_BY_PREFIX = {
  lv: {
    name: "Latvia Nature Conservation Agency, LVM and Latvia.travel route pages, data.gov.lv open data and OSM/HDX road datasets",
    url: "https://data.humdata.org/dataset/hotosm_lva_roads",
    licence: "open-database-licence",
    licenceUrl: "https://data.humdata.org/dataset/hotosm_lva_roads",
    reason:
      "no reusable MTB route-line feed: data.gov.lv holds CC0 open data for LVM recreation sites (walking nature trails) and the Smiltenes velotakas GPX dataset that covers Smiltenes only; Sigulda tourism publishes cycling and hiking GPX downloads with no stated reuse licence; Cēsis, Valmiera, Tukums and other tourism pages publish route text and PDF maps only; OSM/HDX road layers hold general roads only; private and community trail sites with GPX are not official",
    sourceType:
      "Latvia's open data portal data.gov.lv publishes CC0 data for LVM recreation sites (walking nature trails, SHP) and the Smiltenes velotakas GPX dataset that covers Smiltenes only, with no route-line feed for these municipalities; the Sigulda tourism page offers cycling and hiking GPX downloads with no stated reuse licence; Cēsis, Valmiera, Tukums and other tourism pages publish route text and PDF maps only; OSM/HDX road layers hold general roads with no trail or cycling route layer; private and community trail sites such as Trailforks, Wikiloc and Bikemap are not official",
  },
  lk: {
    name: "Sri Lanka Tourism Development Authority cycling and mountain-biking guideline, NSDI transport map services and OSM/HDX road datasets",
    url: "https://data.humdata.org/dataset/hotosm_lka_roads",
    licence: "open-database-licence",
    licenceUrl: "https://data.humdata.org/dataset/hotosm_lka_roads",
    reason:
      "no reusable MTB route-line feed: the Sri Lanka Tourism Development Authority publishes a Leisure Cycling and Mountain Biking guideline PDF for registration with no route lines or GPX files; the NSDI transport map service and OSM/HDX road layers hold general roads only; private and community trail sites with GPX are not official",
    sourceType:
      "The Sri Lanka Tourism Development Authority publishes a Leisure Cycling and Mountain Biking guideline PDF that sets trail selection and registration rules with no route geometry or downloadable route files; the Sri Lanka NSDI transport map service and OSM/HDX road layers hold general roads with no trail or cycling route layer; private and community trail sites such as Trailforks, Wikiloc and Komoot are not official",
  },
  py: {
    name: "Paraguay SENATUR tourism plans and MOPC Red Vial road maps, OSM/HDX road datasets",
    url: "https://data.humdata.org/dataset/hotosm_pry_roads",
    licence: "open-database-licence",
    licenceUrl: "https://data.humdata.org/dataset/hotosm_pry_roads",
    reason:
      "no reusable MTB route-line feed: SENATUR publishes departmental tourism plans and a rural tourism brochure in PDF with no route geometry; MOPC Red Vial publishes PDF road maps and KMZ archives of national roads only; OSM/HDX road layers hold general roads only; private and community trail sites with GPX are not official",
    sourceType:
      "Paraguay's SENATUR (Secretaria Nacional de Turismo) publishes departmental tourism development plans and a rural tourism brochure in PDF with no route geometry or downloadable route files; MOPC (Ministerio de Obras Publicas y Comunicaciones) Red Vial publishes PDF road maps and KMZ archives of national roads only; OSM/HDX road layers hold general roads with no trail or cycling route layer; private and community trail sites such as Trailforks, Wikiloc and Komoot are not official",
  },
  mw: {
    name: "Malawi Tourism cycling pages, Department of National Parks and Wildlife park information and OSM/HDX road datasets",
    url: "https://data.humdata.org/dataset/hotosm_mwi_roads",
    licence: "open-database-licence",
    licenceUrl: "https://data.humdata.org/dataset/hotosm_mwi_roads",
    reason:
      "no reusable MTB route-line feed: Malawi Tourism describes cycling and mountain biking in text and points to lodge and park operators; Nyika National Park biking information comes from DNPW and Chelinda operators without downloadable route files; Dzalanyama Forest Reserve GPX and KML routes come from a private lodge with no open licence; OSM/HDX road layers hold general roads only; private and community trail sites with GPX are not official",
    sourceType:
      "Malawi Tourism describes cycling and mountain biking in text and points to forest lodge and national park operators, with no downloadable route files or open route export; Nyika National Park mountain-bike information comes from the Department of National Parks and Wildlife and Chelinda operators without route geometry files, and the Dzalanyama Forest Reserve GPX and KML routes are published by a private lodge with no open licence; OSM/HDX road layers hold general roads with no trail or cycling route layer; private and community trail sites such as Trailforks, Wikiloc and Komoot are not official",
  },
  pk: {
    name: "Pakistan Islamabad Wildlife Management Board trail pages, PTDC geo-mapped sites and OSM/HDX road datasets",
    url: "https://data.humdata.org/dataset/hotosm_pak_roads",
    licence: "open-database-licence",
    licenceUrl: "https://data.humdata.org/dataset/hotosm_pak_roads",
    reason:
      "no reusable MTB route-line feed: the Islamabad Wildlife Management Board publishes trail pages with PDF and JPG maps only; PTDC publishes geo-tagged destination points; provincial road maps are PDF; OSM/HDX road layers hold general roads only; private and community trail sites with GPX are not official",
    sourceType:
      "Pakistan's Islamabad Wildlife Management Board publishes trail pages with downloadable PDF and JPG maps but no GPX or route geometry under an open licence; the Pakistan Tourism Development Corporation geo-mapped sites page lists destination points only; provincial communication and works departments publish PDF road maps; OSM/HDX road layers hold general roads with no trail or cycling route layer; private and community trail sites such as Trailforks, Wikiloc, Bikemap and PakTrails are not official",
  },
  ba: {
    name: "Bosnia and Herzegovina FBiH GeoPortal and WFS services, Republika Srpska tourist organisation cycling pages and OSM/HDX road datasets",
    url: "https://data.humdata.org/dataset/hotosm_bih_roads",
    licence: "open-database-licence",
    licenceUrl: "https://data.humdata.org/dataset/hotosm_bih_roads",
    reason:
      "no reusable MTB route-line feed: the FBiH Federal Geodetic Administration GeoPortal and WFS services cover boundaries, orthophoto, cadastre and main roads only; the Republika Srpska tourist organisation lists cycling routes in text; OSM/HDX road layers hold general roads only; association route portals and community trail sites with GPX are not official",
    sourceType:
      "The GeoPortal and WFS services of the Federal Administration for Geodetic and Real Property Affairs of FBiH publish boundaries, orthophoto, cadastre, relief and main road routes only, with no trail or cycling route layer; the Tourist Organisation of Republika Srpska lists cycling routes in text; OSM/HDX road layers hold general roads with no trail or cycling route layer; association route portals such as HerzegovinaBike and community trail sites such as Trailforks, Wikiloc and Komoot are not official",
  },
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
