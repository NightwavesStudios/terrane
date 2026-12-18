#!/usr/bin/env node
/**
 * Official-first checks for the forty-third queue batch: the next 25 queue
 * regions — 5 Tajikistan regions, 6 Lebanon governorates, 11 Armenia regions
 * and 3 Laos provinces.
 *
 * Tajikistan: Committee for Tourism Development lists named tourist routes as
 * text only without coordinates or track files; Travel Tajikistan describes
 * mountain biking without downloadable lines; no open geodata portal with
 * trails; community GPX sites are not official.
 *
 * Lebanon: Ministry of Environment protected-area pages list reserves and
 * walking/mountain-bike activities with PDF/JPG maps only; the Ministry of
 * Tourism open-data catalogue has tourism PDFs; the Lebanon Mountain Trail is
 * managed by a non-governmental association and its downloadable GPX tracks
 * have no open reuse licence; no government route-line feed.
 *
 * Armenia: State Tourism Committee bike-route pages on armenia.travel are
 * articles without line downloads; STCRA posts routes on Wikiloc and MTB
 * Project without an open reuse licence; the national open-data catalogue
 * carries a HIKEArmenia hiking-trail CSV with names and links but no bike
 * route geometry; community GPX platforms are not official open data.
 *
 * Laos: Tourism Laos and Luang Namtha Tourism describe the Luang Namtha Valley
 * Route and cycling products with a JPG map only and no downloadable GPX or
 * route-line file; national protected-area pages publish no trails; community
 * GPX sites are not official.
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
  "tj-leninabad",
  "tj-tadzhikistan-territories",
  "tj-gorno-badakhshan",
  "tj-khatlon",
  "tj-dushanbe",
  "lb-an-nabatiyah",
  "lb-south-lebanon",
  "lb-beqaa",
  "lb-north-lebanon",
  "lb-mount-lebanon",
  "lb-beirut",
  "am-tavush",
  "am-lori",
  "am-shirak",
  "am-gegharkunik",
  "am-vayots-dzor",
  "am-syunik",
  "am-ararat",
  "am-aragatsotn",
  "am-armavir",
  "am-kotayk",
  "am-erevan",
  "la-phongsali",
  "la-oudomxai",
  "la-louang-namtha",
];

const CHECKS_BY_PREFIX = {
  tj: {
    name: "Committee for Tourism Development under the Government of Tajikistan / Travel Tajikistan",
    url: "https://ctd.tj/en/2023/04/19/tourist-routes",
    licence: "government-work-attribution",
    licenceUrl: "https://ctd.tj/en/2023/04/19/tourist-routes",
    reason:
      "no reusable MTB route-line feed: the Committee for Tourism Development lists named tourist routes as text only without coordinates or track files, Travel Tajikistan describes mountain biking without downloadable lines, there is no open geodata portal with trails, and community GPX sites are not official",
    sourceType:
      "Committee for Tourism Development tourist-route pages list named routes in text tables without coordinates or track downloads; Travel Tajikistan sports-tourism pages describe mountain biking without route lines; national geoportal and open-data portals have no trail layer; community GPX platforms are not official",
  },
  lb: {
    name: "Lebanon Ministry of Environment / Ministry of Tourism / Open Data Lebanon",
    url: "https://www.moe.gov.lb/ProtectedAreas/index.htm",
    licence: "government-work-attribution",
    licenceUrl: "https://www.moe.gov.lb/ProtectedAreas/index.htm",
    reason:
      "no reusable MTB route-line feed: Ministry of Environment protected-area pages list reserves and guided hiking/mountain-bike activities with PDF/JPG maps only, Ministry of Tourism open-data entries are tourism PDFs, and Lebanon Mountain Trail tracks come from a non-governmental association with no open reuse licence",
    sourceType:
      "Ministry of Environment protected-area pages describe reserves and listed activities with PDF and JPG trail maps without line downloads; Ministry of Tourism datasets on Open Data Lebanon are PDF tourism documents without route geometry; Lebanon Mountain Trail Association is a non-governmental body and its GPX tracks have no open reuse licence; community GPX platforms are not official",
  },
  am: {
    name: "State Tourism Committee of the Republic of Armenia / Data Catalog Armenia",
    url: "https://armenia.travel/articles/biking-tours-in-armenia",
    licence: "government-work-attribution",
    licenceUrl: "https://armenia.travel/articles/biking-tours-in-armenia",
    reason:
      "no reusable MTB route-line feed: armenia.travel cycling pages are articles without line downloads, State Tourism Committee routes posted on Wikiloc and MTB Project carry no open reuse licence, and the national open-data catalogue only has a HIKEArmenia hiking-trail CSV of names and links with no bike route geometry",
    sourceType:
      "State Tourism Committee armenia.travel cycling pages describe routes in text without GPX/KML/GeoJSON downloads; STCRA accounts on Wikiloc and MTB Project host route tracks without an open reuse licence; Data Catalog Armenia has a HIKEArmenia hiking-trails CSV with names, descriptions and links only; community GPX platforms are not official open data",
  },
  la: {
    name: "Tourism Laos / Luang Namtha Tourism / Lao Parks",
    url: "https://tourismlaos.org/northern-provinces/luang-namtha-province/",
    licence: "government-work-attribution",
    licenceUrl: "https://tourismlaos.org/northern-provinces/luang-namtha-province/",
    reason:
      "no reusable MTB route-line feed: Tourism Laos and Luang Namtha Tourism describe the Luang Namtha Valley Route and cycling products with a JPG map only and no downloadable GPX or route-line file, Lao Parks publishes protected-area information without trail geometry, and community GPX sites are not official",
    sourceType:
      "Tourism Laos and Luang Namtha Tourism pages describe the Luang Namtha Valley Route and bicycle access routes with a JPG map only, no GPX/KML/GeoJSON; Lao Parks protected-area pages publish no trail layer; community GPX platforms are not official",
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
