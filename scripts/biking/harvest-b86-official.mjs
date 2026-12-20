#!/usr/bin/env node
/**
 * Official-first checks for the eighty-sixth queue batch: the last 2 Oman
 * governorates (completing Oman), 7 Qatar municipalities (completing Qatar),
 * 13 Saudi Arabia regions and 8 United Arab Emirates emirates and zones.
 *
 * Oman: unchanged from batch 85 — the Oman data portal holds no cycling route
 * geometry dataset; Experience Oman mountain-biking pages are text only; the
 * Ministry of Heritage and Tourism reports plans but publishes no route file;
 * OSM/HDX road layers hold general roads only.
 *
 * Qatar: unchanged from the earlier official check — the Qatar Cycling and
 * Triathlon Federation off-road pages name off-road areas rather than trails
 * with GPX; Visit Qatar lists venues and tracks in text; the Ministry of
 * Transport Bicycle Master Plan is plan-level only; Education City lists one
 * 4 km loop in text; OSM/HDX road layers hold general roads only.
 *
 * Saudi Arabia: unchanged from the earlier official check — the Aseer Region
 * Development Authority outdoor activities guide (PDF) lists three trails
 * with coordinates but no route lines; Royal Commission for AlUla pages
 * provide no GPX or KML; Saudi Tourism Authority pages are text only; the
 * national open data portal data.gov.sa did not respond; OSM/HDX road layers
 * hold general roads only.
 *
 * United Arab Emirates: unchanged from the earlier official check — Dubai
 * Municipality Hatta and Mushrif pages and the Visit Hatta trail map PDF give
 * route names, grades and a distance table but no route-line file; Dubai RTA
 * lists urban cycling tracks in text; data.gov.ae did not respond; OSM/HDX
 * road layers hold general roads only.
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
  "om-al-batnah-south",
  "om-ad-dakhliyah",
  "qa-ar-rayyan",
  "qa-al-wakrah",
  "qa-ad-dawhah",
  "qa-al-daayen",
  "qa-al-khawr",
  "qa-madinat-ach-shamal",
  "qa-umm-salal",
  "sa-ash-sharqiyah-saudi-arabia",
  "sa-al-hudud-ash-shamaliyah",
  "sa-al-jawf-saudi-arabia",
  "sa-najran",
  "sa-asir",
  "sa-jizan",
  "sa-tabuk",
  "sa-al-madinah",
  "sa-makkah",
  "sa-ar-riyad",
  "sa-al-quassim",
  "sa-ha-il",
  "sa-al-bahah",
  "ae-fujayrah",
  "ae-sharjah",
  "ae-ras-al-khaymah",
  "ae-dubay",
  "ae-neutral-zone",
  "ae-neutral-zone-united-arab-emirates",
  "ae-abu-dhabi",
  "ae-umm-al-qaywayn",
];

const CHECKS_BY_PREFIX = {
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
  qa: {
    name: "Qatar Cycling and Triathlon Federation off-road pages, Visit Qatar cycling pages, Ministry of Transport and OSM/HDX road datasets",
    url: "https://data.humdata.org/dataset/hotosm_qat_roads",
    licence: "open-database-licence",
    licenceUrl: "https://data.humdata.org/dataset/hotosm_qat_roads",
    reason:
      "no reusable MTB route-line feed: the Qatar Cycling and Triathlon Federation off-road page names off-road areas such as Zekreet, Inland Sea, Al Khor and Fuwairit rather than trails, with no fixed trail inventory, route lines or GPX; Visit Qatar lists cycling venues and tracks in text; the Ministry of Transport publishes the Qatar Bicycle Master Plan at plan level only; Qatar Foundation Education City lists one 4 km off-road loop in text without a route file; the national open data portal data.gov.qa did not respond; OSM/HDX road layers hold general roads only; private and community trail sites with GPX are not official",
    sourceType:
      "The Qatar Cycling and Triathlon Federation off-road page names off-road areas (Zekreet, Inland Sea, Al Khor, Fuwairit and others) rather than named trails and publishes no route lines or GPX; Visit Qatar lists cycling venues and tracks in text with no GPX or KML lines; the Ministry of Transport Bicycle Master Plan page is plan-level only; Qatar Foundation Education City lists one 4 km off-road loop in text; the national open data portal data.gov.qa did not respond; OSM/HDX road layers hold general roads with no trail or cycling route layer; private and community trail sites such as Trailforks, Wikiloc and Komoot are not official",
  },
  sa: {
    name: "Aseer Region Development Authority and Royal Commission for AlUla cycling guides, Saudi Tourism Authority pages and OSM/HDX road datasets",
    url: "https://data.humdata.org/dataset/hotosm_sau_roads",
    licence: "open-database-licence",
    licenceUrl: "https://data.humdata.org/dataset/hotosm_sau_roads",
    reason:
      "no reusable MTB route-line feed: the Aseer Region Development Authority outdoor activities guide (PDF) lists three trails with coordinates but no route lines; Royal Commission for AlUla pages provide no GPX or KML; Saudi Tourism Authority pages are text only; the national open data portal data.gov.sa did not respond and the Ministry of Tourism site returned 403; OSM/HDX road layers hold general roads only; private and community trail sites with GPX are not official",
    sourceType:
      "The Aseer Region Development Authority outdoor activities guide (PDF) lists three trails with coordinates but no route lines; Royal Commission for AlUla pages provide no GPX or KML; Saudi Tourism Authority pages describe places in text only; the national open data portal data.gov.sa did not respond and the Ministry of Tourism site returned 403; OSM/HDX road layers hold general roads with no trail or cycling route layer; private and community trail sites such as Trailforks, Wikiloc and Komoot are not official",
  },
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
