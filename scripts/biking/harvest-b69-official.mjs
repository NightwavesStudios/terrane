#!/usr/bin/env node
/**
 * Official-first checks for the sixty-ninth queue batch: the remaining
 * Chad region of Batha, the 10 South Sudan states, the 12 Ethiopia regions
 * and 7 Latvia municipalities.
 *
 * Chad: unchanged from batch 68 — the national tourism ministry and ONPTA
 * tourism pages describe destinations and events in text with no
 * downloadable route files; the TREG Ennedi Trail is an event described in
 * press text; the World Bank Chad Roads dataset (CC BY 4.0) and OCHA/HDX
 * and OSM road layers hold general roads only; private and community trail
 * sites with GPX (Trailforks, Wikiloc, Komoot) are not official.
 *
 * South Sudan: the Ministry of Roads and Bridges publishes an interactive
 * road network map of national roads with no downloadable route lines; the
 * Ministry of Wildlife Conservation and Tourism describes national parks
 * and game reserves in a presentation PDF and text pages with no route
 * geometry; the World Bank South Sudan Roads dataset and OCHA/HDX and OSM
 * road layers hold general roads only; private and community trail sites
 * with GPX (Trailforks, Wikiloc, Komoot, Bikemap) are not official.
 *
 * Ethiopia: the Ministry of Culture and Tourism (mot.gov.et) and Visit
 * Ethiopia describe destinations, routes and national parks in text and
 * images with no downloadable route files; the Ethiopian Wildlife
 * Conservation Authority park pages describe parks in text; OSM/HDX and
 * GeoNode road layers hold general roads only; private and community trail
 * sites with GPX (Trailforks, MTB Project, Wikiloc, Bicycle Movement) are
 * not official.
 *
 * Latvia: unchanged from the earlier Latvia check — the Nature Conservation
 * Agency, LVM and Latvia.travel list cycle and nature routes without
 * route-line files for these municipalities; data.gov.lv holds CC0 open
 * data for LVM nature trails (walking trails) and Smiltene municipal cycle
 * routes (outside these municipalities) with no MTB route-line feed for
 * these regions; OSM/HDX road layers hold general roads only; private and
 * community trail sites with GPX (Trailforks, Wikiloc, Bikemap) are not
 * official.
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
  "td-batha",
  "ss-eastern-equatoria",
  "ss-western-bahr-el-ghazal",
  "ss-western-equatoria",
  "ss-central-equatoria",
  "ss-upper-nile",
  "ss-jonglei",
  "ss-unity",
  "ss-northern-bahr-el-ghazal",
  "ss-lakes",
  "ss-warrap",
  "et-southern-nations-nationalities-and-peoples",
  "et-somali",
  "et-afar",
  "et-amhara",
  "et-tigray",
  "et-benshangul-gumaz",
  "et-gambela-peoples",
  "et-oromiya",
  "et-dire-dawa",
  "et-addis-ababa",
  "et-harari-people",
  "lv-rujienas",
  "lv-mazsalacas",
  "lv-alojas",
  "lv-nauksenu",
  "lv-salacgrivas",
  "lv-apes",
  "lv-valkas",
  "lv-aluksne",
];

const CHECKS_BY_PREFIX = {
  td: {
    name: "Chad tourism ministry and ONPTA pages, World Bank Chad Roads and OSM/HDX road datasets",
    url: "https://data.humdata.org/dataset/hotosm_tcd_roads",
    licence: "open-database-licence",
    licenceUrl: "https://data.humdata.org/dataset/hotosm_tcd_roads",
    reason:
      "no reusable MTB route-line feed: the tourism ministry and ONPTA describe destinations and events in text with no downloadable route files; the TREG Ennedi Trail is an event described in press text; the World Bank Chad Roads dataset and OCHA/HDX and OSM road layers hold general roads only; private and community trail sites with GPX are not official",
    sourceType:
      "Chad's tourism ministry and ONPTA (Office National de Promotion Touristique et Artisanale) describe destinations and events in text with no downloadable route files or open route export, and the TREG Ennedi Trail is an event described in press text; the World Bank Chad Roads dataset (CC BY 4.0) and OCHA/HDX and OSM road layers hold general roads with no trail or cycling route layer; private and community trail sites such as Trailforks, Wikiloc and Komoot are not official",
  },
  ss: {
    name: "South Sudan Ministry of Roads and Bridges network map, Ministry of Wildlife Conservation and Tourism pages, World Bank South Sudan Roads and OSM/HDX road datasets",
    url: "https://data.humdata.org/dataset/hotosm_ssd_roads",
    licence: "open-database-licence",
    licenceUrl: "https://data.humdata.org/dataset/hotosm_ssd_roads",
    reason:
      "no reusable MTB route-line feed: the Ministry of Roads and Bridges interactive network map shows national roads with no downloadable route lines; the Ministry of Wildlife Conservation and Tourism describes national parks and game reserves in a presentation PDF and text pages with no route geometry; the World Bank South Sudan Roads dataset and OCHA/HDX and OSM road layers hold general roads only; private and community trail sites with GPX are not official",
    sourceType:
      "South Sudan's Ministry of Roads and Bridges publishes an interactive road network map of national roads with no downloadable route lines, and the Ministry of Wildlife Conservation and Tourism describes national parks and game reserves in a presentation PDF and text pages with no route geometry; the World Bank South Sudan Roads dataset (2017) and OCHA/HDX and OSM road layers hold general roads with no trail or cycling route layer; private and community trail sites such as Trailforks, Wikiloc, Komoot and Bikemap are not official",
  },
  et: {
    name: "Ethiopia Ministry of Culture and Tourism and EWCA national park pages, Visit Ethiopia and OSM/HDX road datasets",
    url: "https://data.humdata.org/dataset/hotosm_eth_roads",
    licence: "open-database-licence",
    licenceUrl: "https://data.humdata.org/dataset/hotosm_eth_roads",
    reason:
      "no reusable MTB route-line feed: the Ministry of Culture and Tourism and Visit Ethiopia describe destinations, routes and national parks in text and images with no downloadable route files; the Ethiopian Wildlife Conservation Authority park pages describe parks in text; OSM/HDX and GeoNode road layers hold general roads only; private and community trail sites with GPX are not official",
    sourceType:
      "Ethiopia's Ministry of Culture and Tourism (mot.gov.et) and Visit Ethiopia describe destinations, touring routes and national parks in text and images with no downloadable route files or open route export, and Ethiopian Wildlife Conservation Authority park pages describe parks in text; the national GeoNode road network and OSM/HDX road layers hold general roads with no trail or cycling route layer; private and community trail sites such as Trailforks, MTB Project, Wikiloc and Bicycle Movement are not official",
  },
  lv: {
    name: "Latvia Nature Conservation Agency, LVM and Latvia.travel route pages, data.gov.lv open data and OSM/HDX road datasets",
    url: "https://data.humdata.org/dataset/hotosm_lva_roads",
    licence: "open-database-licence",
    licenceUrl: "https://data.humdata.org/dataset/hotosm_lva_roads",
    reason:
      "no reusable MTB route-line feed: the Nature Conservation Agency, LVM and Latvia.travel list cycle and nature routes without route-line files for these municipalities; data.gov.lv holds CC0 open data for LVM nature trails (walking trails) and Smiltene municipal cycle routes outside these municipalities with no MTB route-line feed for these regions; OSM/HDX road layers hold general roads only; private and community trail sites with GPX are not official",
    sourceType:
      "Latvia's Nature Conservation Agency, the state forest company LVM and Latvia.travel list cycle and nature routes without route-line files for these municipalities; data.gov.lv publishes CC0 open data for LVM nature trails (walking trails) and Smiltene municipal cycle routes that lie outside these municipalities, with no MTB route-line feed for these regions; OSM/HDX road layers hold general roads with no trail or cycling route layer; private and community trail sites such as Trailforks, Wikiloc and Bikemap are not official",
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
