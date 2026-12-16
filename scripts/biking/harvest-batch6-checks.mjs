#!/usr/bin/env node
/**
 * Official-first checks and ledger close-out for the sixth 15-region queue
 * batch (2026-12-16): tiny island territories and the Spanish enclaves
 * Ceuta and Melilla, plus Monaco. All 15 Geofabrik extracts are below the
 * crawler's 1 MB minimum; the collector read each extract directly. No
 * region has a usable named MTB route-line feed, so the 1 mapped trail in
 * Melilla stays map-only and the other 14 worksheets stay empty.
 */
import { readFileSync, readdirSync, writeFileSync } from "node:fs";

const DATE = "2026-12-16";
const queue = JSON.parse(readFileSync("data/biking/crawl/queue.json", "utf8"));
const sources = JSON.parse(readFileSync("data/biking/sources.json", "utf8"));
const access = JSON.parse(readFileSync("data/biking/crawl/access.json", "utf8"));
const ledger = JSON.parse(readFileSync("data/biking/crawl/ledger.json", "utf8"));
const regionMeta = new Map(queue.regions.map((r) => [r.id, r]));

const REGIONS = [
  "ile-de-clipperton",
  "heard-island-and-mcdonald-islands-hm",
  "pitcairn-islands",
  "tokelau",
  "coral-sea-islands",
  "christmas-island",
  "cocos-islands",
  "nauru",
  "norfolk-island-nf",
  "tuvalu",
  "niue",
  "wallis-et-futuna",
  "ceuta",
  "monaco",
  "melilla",
];

const CHECKS = {
  "ile-de-clipperton": {
    sourceId: "pf-clipperton-tourism-tefenua",
    name: "Service du tourisme de Polynésie française / TeFenua open data / Ministère des Outre-Mer (Clipperton)",
    url: "https://www.tefenua.data.gov.pf/",
    sourceType: "pedestrian trail programme only; TeFenua line data are roads and topography; Clipperton is an uninhabited permit-controlled island",
    reason: "no MTB route-line source: the official trail programme is pedestrian-only, TeFenua line data are road and topographic layers with no named MTB routes, and Clipperton is an uninhabited permit-controlled island.",
  },
  "heard-island-and-mcdonald-islands-hm": {
    sourceId: "hm-heard-mcdonald-antarctic-parks",
    name: "Australian Antarctic Program / Heard Island and McDonald Islands Management Plan",
    url: "https://www.antarctica.gov.au/antarctic-operations/stations-and-field-locations/heard-island",
    sourceType: "uninhabited strict nature reserve; permit-controlled access for low-impact walking only; no cycling or trails",
    reason: "no trail or MTB source: Heard and McDonald Islands are an uninhabited strict nature reserve with permit-controlled access for low-impact walking only and no cycling or trails.",
  },
  "pitcairn-islands": {
    sourceId: "pn-pitcairn-tourism-fcdo",
    name: "Pitcairn Islands Tourism / UK Foreign, Commonwealth and Development Office",
    url: "https://www.visitpitcairn.pn/activities",
    sourceType: "official visitor activities are walking and eco-trails plus quad-bike tours; no named MTB network or route geometry",
    reason: "no MTB route-line source: official visitor activities are walking and eco-trails plus quad-bike tours, with no designated MTB network or published route geometry.",
  },
  tokelau: {
    sourceId: "tk-tokelau-government-tourism",
    name: "Tokelau Government — Tourist Information and FAQs",
    url: "https://www.tokelau.org.nz/Tokelau+Government/Visiting+Tokelau/Tourist+Information.html",
    sourceType: "no trail dataset or marked MTB network; transport by boat and a few vehicles on coral tracks",
    reason: "no trail or MTB source: the government publishes no trail dataset or MTB network, and transport is by boat and a few vehicles on coral tracks.",
  },
  "coral-sea-islands": {
    sourceId: "au-coral-sea-islands-parks",
    name: "Australian Government Department of Infrastructure / Parks Australia — Coral Sea Islands",
    url: "https://www.infrastructure.gov.au/territories-regions/territories/coral-sea-islands",
    sourceType: "small cays and reefs; only Willis Island has resident staff and land access is prohibited; islands closed",
    reason: "no trail or MTB source: the territory is almost entirely small cays and reefs, only Willis Island has resident staff and land access is prohibited.",
  },
  "christmas-island": {
    sourceId: "cx-christmas-island-parks-wa-roads",
    name: "Parks Australia / Christmas Island Tourism / WA Landgate Christmas Island road network",
    url: "https://christmasislandnationalpark.gov.au/things-do/activities/walks",
    sourceType: "official tourism promotes MTB on shared roads and walking tracks; open line data are the general road and field-track network, not named MTB routes",
    reason: "no MTB-specific route-line feed: official tourism promotes MTB riding on shared roads and walking tracks, and the open line dataset is the general road and field-track network, not named MTB routes.",
  },
  "cocos-islands": {
    sourceId: "cc-cocos-tourism-wa-catalogue",
    name: "Cocos Keeling Islands Tourism / WA Landgate Cocos data / Shire of Cocos",
    url: "https://catalogue.data.wa.gov.au/dataset/cocos-keeling-islands-data-list",
    sourceType: "official spatial data cover roads and contours without MTB routes; off-road cycling appears only as a future master-plan action",
    reason: "no MTB route-line source: official spatial data cover roads and contours without MTB routes, and off-road cycling appears only as a future master-plan action.",
  },
  nauru: {
    sourceId: "nr-nauru-government-sprep",
    name: "Nauru Government — Visiting Nauru / Nauru Environment Data Portal",
    url: "https://nauru-data.sprep.org/",
    sourceType: "visitor information covers general transport; environment data portal has land and environment layers without named MTB trail geometry",
    reason: "no MTB route-line source: official visitor and environment data cover transport and land and environment layers, with no named MTB trail geometry.",
  },
  "norfolk-island-nf": {
    sourceId: "nf-nirc-parks-australia",
    name: "Norfolk Island Regional Council / Parks Australia — Norfolk Island National Park walks",
    url: "https://norfolkislandnationalpark.gov.au/things-do/walks",
    sourceType: "MTB network is a consultant-proposed masterplan, not a live route dataset; official pages publish walking tracks and general cycling only",
    reason: "no MTB route-line source: the MTB network is a consultant-proposed masterplan, not a live route dataset, and official pages publish walking tracks and general cycling only.",
  },
  tuvalu: {
    sourceId: "tv-timeless-tuvalu-data-hub",
    name: "Timeless Tuvalu / Tuvalu Country Data Hub",
    url: "https://tuvalu-country-data-hub1-sdg.hub.arcgis.com/",
    sourceType: "official tourism promotes motorbike and scooter touring; national ArcGIS hub has no MTB route layer",
    reason: "no MTB route-line source: official tourism promotes motorbike and scooter touring, and the national ArcGIS hub has no MTB route layer.",
  },
  niue: {
    sourceId: "nu-niue-tourism-map",
    name: "Niue Tourism — official island map",
    url: "https://www.niueisland.com/library/files/niuemapnew.pdf",
    sourceType: "bike-track lines appear only on a static PDF map with no GPX/GeoJSON/WFS download or open licence",
    reason: "no reusable MTB route-line source: the official island map shows bike-track lines only on a static PDF with no GPX/GeoJSON/WFS download or open licence.",
  },
  "wallis-et-futuna": {
    sourceId: "wf-tourisme-prefecture-cartographies",
    name: "Tourisme à Wallis et Futuna / Préfecture — Cartographies",
    url: "https://www.wallis-futuna.travel/a-voir-a-faire/itineraires-conseilles/16-itineraires-wallis",
    sourceType: "official route content is hiking itineraries; official maps are PDF tourist maps without MTB geometry or open geospatial service",
    reason: "no MTB route-line source: official route content is hiking itineraries and official maps are PDF tourist maps without MTB geometry or an open geospatial service.",
  },
  ceuta: {
    sourceId: "es-ceuta-ide-cnig-imba",
    name: "IDECeuta / Ciudad de Ceuta Centro BTT / CNIG IMBA",
    url: "https://ide.ceuta.es/",
    sourceType: "CNIG IMBA returns zero features for Ceuta; city Centro BTT was still being designed; no named MTB route-line layer",
    reason: "no official MTB route-line feed: CNIG IMBA returns zero features for Ceuta and the city Centro BTT was still being designed.",
  },
  monaco: {
    sourceId: "mc-monaco-open-data-walks",
    name: "Monaco Open Data / Your Monaco walks and trails / official cycling pages",
    url: "https://data.gouvernement.mc/catalogue",
    sourceType: "open-data catalogue has no MTB trail layer; trails guide is app-based without bulk GPX/GeoJSON; cycling material covers urban cycle paths",
    reason: "no MTB route-line source: the official open-data catalogue has no MTB trail layer, the trails guide is app-based without bulk GPX/GeoJSON, and cycling material covers urban cycle paths.",
  },
  melilla: {
    sourceId: "es-melilla-open-data-cnig-imba",
    name: "Melilla Open Data / Melilla Turismo / CNIG IMBA",
    url: "https://melilla-datosabiertos.tao.es/dataset",
    sourceType: "CNIG IMBA returns zero features for Melilla; official open data and tourism list events and itineraries without a named MTB route-line layer",
    reason: "no official MTB route-line feed: CNIG IMBA returns zero features for Melilla and official open-data and tourism sources list events and itineraries without a named MTB route layer; mapped trails stay map-only.",
  },
};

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
  const rec = (id) => JSON.parse(readFileSync(`${recDir}/${id}.json`, "utf8"));
  const geo = (id) => JSON.parse(readFileSync(`${geoDir}/${id}.json`, "utf8"));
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
    const r = rec(id);
    const g = geo(id);
    for (const t of r.trails ?? []) {
      const k = keyFor(t, g.lines ?? {});
      if (k) oldKeys.add(k);
    }
  }
  const newKeys = new Set();
  let dropped = 0;
  for (const id of [...REGIONS].sort()) {
    const r = rec(id);
    const g = geo(id);
    g.lines ??= {};
    const keep = [];
    for (const t of r.trails) {
      const k = keyFor(t, g.lines);
      if (k && (oldKeys.has(k) || newKeys.has(k))) {
        r.rejected.push({
          name: t.name,
          reason: "duplicate of an existing region record at the same point",
        });
        delete g.lines[t.id];
        dropped += 1;
      } else {
        if (k) newKeys.add(k);
        keep.push(t);
      }
    }
    if (keep.length !== r.trails.length) {
      r.trails = keep;
      for (const a of r.areas) {
        a.trails = r.trails.filter((t) => t.parentAreaId === a.id).length;
      }
      r.areas = r.areas.filter((a) => r.trails.some((t) => t.parentAreaId === a.id));
      writeJson(`${recDir}/${id}.json`, r);
      writeJson(`${geoDir}/${id}.json`, g);
    }
  }
  console.log(`overlap filter dropped ${dropped}`);
}

function main() {
  for (const regionId of REGIONS) {
    if (!regionMeta.has(regionId)) throw new Error(`queue has no region ${regionId}`);
    if (!ledger.failed.some((e) => e.id === regionId)) {
      console.log(`${regionId}: not in failed list (may already be closed)`);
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
      note: `Official-first check 2026-12-16: ${c.reason}`,
    };
  }

  overlapFilter();

  for (const regionId of REGIONS) {
    const rec = JSON.parse(readFileSync(`data/biking/records/${regionId}.json`, "utf8"));
    const officialCount = rec.trails.filter((t) => t.accessKind === "official").length;
    if (officialCount !== 0) throw new Error(`${regionId} has unexpected official trails`);
    const mapOnly = rec.trails.length;
    const entry = ledger.done.find((e) => e.id === regionId);
    if (!entry) throw new Error(`ledger has no done entry for ${regionId}`);
    const c = CHECKS[regionId];
    const scope =
      mapOnly === 0
        ? `${c.reason} No map-data trails were found.`
        : `${c.reason} Map fallback: ${mapOnly} mapped trail${mapOnly === 1 ? "" : "s"} stay${mapOnly === 1 ? "s" : ""} map-only.`;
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
    entry.official = 0;
    entry.mapOnly = mapOnly;
    entry.withheld = rec.rejected.length;
    entry.areas = rec.areas.length;
    entry.note = scope;
  }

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
  writeJson("data/biking/sources.json", sources);
  writeJson("data/biking/crawl/access.json", access);
  writeJson("data/biking/crawl/ledger.json", ledger);

  for (const regionId of REGIONS) {
    const rec = JSON.parse(readFileSync(`data/biking/records/${regionId}.json`, "utf8"));
    console.log(
      `${regionId}: trails ${rec.trails.length}, official 0, mapOnly ${rec.trails.length}, withheld ${rec.rejected.length}, areas ${rec.areas.length}`,
    );
  }
  console.log("LEDGER COUNTS", JSON.stringify(ledger.counts));
}

main();
