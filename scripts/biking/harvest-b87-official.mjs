#!/usr/bin/env node
/**
 * Official-first checks for the eighty-seventh queue batch: Ajman in the
 * United Arab Emirates (completing the UAE), 26 Peru regions and 3 Myanmar
 * regions.
 *
 * United Arab Emirates: unchanged from batch 86 — Dubai Municipality Hatta
 * and Mushrif pages and the Visit Hatta trail map PDF give route names and
 * distances but no route-line file; Dubai RTA lists urban tracks in text;
 * data.gov.ae did not respond; OSM/HDX road layers hold general roads only.
 *
 * Peru: SERNANP protected-area cycling pages name 2 to 4 routes in text with
 * no GPX, KML or GeoJSON; PROMPERÚ peru.travel cycling pages describe routes
 * in text; MINCETUR and IPD pages publish no route files; the national open
 * data portal datosabiertos.gob.pe holds no MTB route geometry (the only
 * cycling dataset found earlier is a Lima urban cycle lanes CSV); OSM/HDX
 * road layers hold general roads only.
 *
 * Myanmar: Ministry of Hotels and Tourism (tourism.gov.mm) ecotourism pages
 * mention cycling at sites without named trails, distances or GPX lines;
 * data.gov.mm did not respond; myanmartravel.com returned 403; the Forest
 * Department ecotourism policy PDF lists no cycling routes; OSM/HDX road
 * layers hold general roads only.
 */
import { readFileSync, readdirSync, writeFileSync, existsSync } from "node:fs";
import path from "node:path";

const DATE = "2026-12-21";
const queue = JSON.parse(readFileSync("data/biking/crawl/queue.json", "utf8"));
const sources = JSON.parse(readFileSync("data/biking/sources.json", "utf8"));
const access = JSON.parse(readFileSync("data/biking/crawl/access.json", "utf8"));
const ledger = JSON.parse(readFileSync("data/biking/crawl/ledger.json", "utf8"));
const regionMeta = new Map(queue.regions.map((r) => [r.id, r]));

const REGIONS = [
  "ae-ajman",
  "pe-tacna",
  "pe-madre-de-dios",
  "pe-loreto",
  "pe-amazonas-peru",
  "pe-cajamarca",
  "pe-tumbes",
  "pe-piura",
  "pe-ucayali",
  "pe-puno",
  "pe-moquegua",
  "pe-arequipa",
  "pe-ica",
  "pe-lima",
  "pe-lima-province",
  "pe-callao",
  "pe-ancash",
  "pe-la-libertad-peru",
  "pe-lambayeque",
  "pe-cusco",
  "pe-ayacucho",
  "pe-apurimac",
  "pe-huancavelica",
  "pe-san-martin",
  "pe-huanuco",
  "pe-pasco",
  "pe-junin",
  "mm-rakhine",
  "mm-chin",
  "mm-kachin",
];

const CHECKS_BY_PREFIX = {
  ae: {
    name: "Dubai Municipality Hatta and Mushrif mountain-bike pages, Visit Hatta trail map, Dubai RTA cycling pages and OSM/HDX road datasets",
    url: "https://data.humdata.org/dataset/hotosm_are_roads",
    licence: "open-database-licence",
    licenceUrl: "https://data.humdata.org/dataset/hotosm_are_roads",
    reason:
      "no reusable MTB route-line feed: the earlier official check found Dubai Municipality Hatta and Mushrif pages and a Visit Hatta trail map PDF with 21 numbered Hatta routes over 53 km and 3 Mushrif tracks, with distances and grades but no accessible route-line file; Dubai RTA lists urban cycling tracks in text; data.gov.ae and visitdubai.com did not respond or returned 403; OSM/HDX road layers hold general roads only; private and community trail sites with GPX are not official",
    sourceType:
      "Dubai Municipality Hatta and Mushrif mountain-bike pages and the Visit Hatta trail map PDF give route names, grades and a distance table for 21 numbered Hatta routes over 53 km and 3 Mushrif tracks, but no GPX, KML or GeoJSON route-line file; Dubai RTA lists urban cycling tracks in text; data.gov.ae and visitdubai.com did not respond or returned 403; OSM/HDX road layers hold general roads with no trail or cycling route layer; private and community trail sites such as Trailforks, Wikiloc and Komoot are not official",
  },
  pe: {
    name: "SERNANP cycling pages, PROMPERÚ peru.travel cycling pages, MINCETUR and OSM/HDX road datasets",
    url: "https://data.humdata.org/dataset/hotosm_per_roads",
    licence: "open-database-licence",
    licenceUrl: "https://data.humdata.org/dataset/hotosm_per_roads",
    reason:
      "no reusable MTB route-line feed: SERNANP protected-area cycling pages name 2 to 4 routes in text with no GPX, KML or GeoJSON downloads; PROMPERÚ peru.travel cycling pages describe routes in text only; MINCETUR and IPD pages publish no route files; the national open data portal datosabiertos.gob.pe holds no MTB route geometry (the only cycling dataset found earlier is a Lima urban cycle lanes CSV); OSM/HDX road layers hold general roads only; private and community trail sites with GPX are not official",
    sourceType:
      "SERNANP protected-area cycling pages (visitaareasnaturales.sernanp.gob.pe) name 2 to 4 cycling routes in text with no downloadable GPX, KML or GeoJSON; PROMPERÚ peru.travel cycling pages describe routes in text only; MINCETUR and Instituto Peruano del Deporte pages publish no route files; the national open data portal datosabiertos.gob.pe holds no MTB route geometry, the only cycling dataset found earlier being a Lima urban cycle lanes CSV; OSM/HDX road layers hold general roads with no trail or cycling route layer; private and community trail sites such as Trailforks, Wikiloc and Komoot are not official",
  },
  mm: {
    name: "Myanmar Ministry of Hotels and Tourism ecotourism pages and OSM/HDX road datasets",
    url: "https://data.humdata.org/dataset/hotosm_mmr_roads",
    licence: "open-database-licence",
    licenceUrl: "https://data.humdata.org/dataset/hotosm_mmr_roads",
    reason:
      "no reusable MTB route-line feed: the Ministry of Hotels and Tourism (tourism.gov.mm) ecotourism pages mention cycling at sites without named trails, distances or GPX lines; data.gov.mm did not respond and myanmartravel.com returned 403; the Forest Department ecotourism policy PDF lists no cycling routes; OSM/HDX road layers hold general roads only; private and community trail sites with GPX are not official",
    sourceType:
      "The Ministry of Hotels and Tourism Myanmar (tourism.gov.mm) ecotourism pages mention cycling at sites without named trails, distances or GPX lines; the national open data portal domain data.gov.mm did not respond and myanmartravel.com returned 403; the Forest Department ecotourism policy and management strategy PDF lists no cycling routes; OSM/HDX road layers hold general roads with no trail or cycling route layer; private and community trail sites such as Trailforks, Wikiloc and Komoot are not official",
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
