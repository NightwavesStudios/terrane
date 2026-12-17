#!/usr/bin/env node
/**
 * Official-first checks for the eighteenth queue batch: the next 25 admin-1
 * regions in queue order: the last 7 North Macedonia municipalities, 12
 * Albanian counties and 6 Moldovan districts.
 *
 * North Macedonia: no reusable open MTB route-line feed (NP Mavrovo GPX has no
 * reuse licence; the open geoportal has no trail layer; open data has no trail
 * dataset; municipal pages publish no geometry).
 *
 * Albania: Albanian Trails (AKZM) exports GPX/KML/GeoJSON but for hiking trails
 * with no MTB designation and no reuse licence; akt.gov.al has descriptive
 * pages only; ASIG geoportal and opendata.gov.al have no trail layer or
 * cycling dataset; Berat's 11 bike trails are PDF maps without vector download
 * or licence; Cross Border Biking has no downloadable files; Transdinarica
 * tracks are paid.
 *
 * Moldova: moldova.travel (ANTRIM) publishes GPX for C2-C5 road/gravel touring
 * routes but its terms forbid reuse without permission; turism.gov.md bicycle
 * routes give village lists with no geometry or licence; dataset.gov.md has no
 * cycling or trail datasets; AGCC has no trail layer; Moldsilva publishes no
 * files.
 *
 * Every region records its check and keeps OpenStreetMap map-only fill where
 * present; the overlap filter keeps existing country and admin-1 records
 * unchanged.
 */
import { readFileSync, readdirSync, writeFileSync, existsSync } from "node:fs";
import path from "node:path";

const DATE = "2026-12-17";
const queue = JSON.parse(readFileSync("data/biking/crawl/queue.json", "utf8"));
const sources = JSON.parse(readFileSync("data/biking/sources.json", "utf8"));
const access = JSON.parse(readFileSync("data/biking/crawl/access.json", "utf8"));
const ledger = JSON.parse(readFileSync("data/biking/crawl/ledger.json", "utf8"));
const regionMeta = new Map(queue.regions.map((r) => [r.id, r]));

const REGIONS = [
  "mk-veles",
  "mk-demir-kapija",
  "mk-vinica",
  "mk-bosilovo",
  "mk-radovis",
  "mk-vasilevo",
  "mk-konce",
  "al-diber",
  "al-kukes",
  "al-korce",
  "al-elbasan",
  "al-gjirokaster",
  "al-vlore",
  "al-shkoder",
  "al-fier",
  "al-tirane",
  "al-durres",
  "al-lezhe",
  "al-berat",
  "md-briceni",
  "md-edinet",
  "md-riscani",
  "md-glodeni",
  "md-falesti",
  "md-ungheni",
];

const MK_CHECK = {
  name: "National Park Mavrovo GPX / Agency for Real Estate Cadastre geoportal / North Macedonia open data portal / municipal pages",
  url: "https://nipp.katastar.gov.mk/nipp2/liczenczi/",
  sourceType:
    "NP Mavrovo publishes free marked-trail GPX but states no reuse licence; the CC BY 4.0 geoportal has only topographic/cadastral layers; the national open-data portal has no trail dataset; municipal pages publish no named MTB geometry",
  reason:
    "no reusable MTB route-line feed: NP Mavrovo GPX has no licence, the open geoportal has no trail layer, the open-data portal has no trail dataset, and municipal pages publish no named MTB geometry",
};
const AL_CHECK = {
  name: "Albanian Trails (AKZM) / National Tourism Agency / ASIG geoportal / opendata.gov.al / Municipality of Berat / Cross Border Biking / Transdinarica",
  url: "https://albaniantrails.al/en/trails/",
  sourceType:
    "Albanian Trails (AKZM) exports GPX/KML/GeoJSON for hiking trails but has no MTB-designated routes and no reuse licence; akt.gov.al gives descriptive cycling pages only; ASIG geoportal and opendata.gov.al have no trail layer or cycling dataset; Berat's 11 bike trails are PDF maps with no vector download or licence; Cross Border Biking has no downloadable files; Transdinarica tracks are paid",
  reason:
    "no reusable MTB route-line feed: AKZM GPX/KML are hiking trails with no licence, akt.gov.al has no files, ASIG and opendata have no trail layer or dataset, Berat bike trails are PDF only with no licence, Cross Border Biking has no downloads, and Transdinarica tracks are paid",
};
const MD_CHECK = {
  name: "moldova.travel (ANTRIM) / National Tourism Office turism.gov.md / dataset.gov.md / AGCC geospatial portal / Moldsilva",
  url: "https://moldova.travel/en/cycling-routes-in-moldova",
  sourceType:
    "moldova.travel publishes GPX for C2-C5 road/gravel touring routes but its terms forbid reuse without permission; turism.gov.md bicycle routes give village lists and a Google Maps link only, without geometry or a reuse licence; dataset.gov.md has no cycling or trail datasets; the AGCC portal has no trail layer; Moldsilva publishes route descriptions without files",
  reason:
    "no reusable MTB route-line feed: moldova.travel GPX are road/gravel touring routes with no reuse permission, turism.gov.md has no geometry or licence, dataset.gov.md has no trail dataset, AGCC has no trail layer, and Moldsilva publishes no files",
};
const CHECKS = {};
for (const id of REGIONS) {
  const base = id.startsWith("mk-") ? MK_CHECK : id.startsWith("al-") ? AL_CHECK : MD_CHECK;
  CHECKS[id] = { ...base, sourceId: `${id}-official-check` };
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
      licence: "government-work-attribution",
      licenceUrl: c.url,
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
