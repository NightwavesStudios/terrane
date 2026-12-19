#!/usr/bin/env node
/**
 * Official-first checks for the sixty-sixth queue batch: the last 8
 * Uzbekistan regions, 10 Lesotho districts and 7 Venezuela states.
 *
 * Uzbekistan: unchanged from batch 65 — the national road GIS register and
 * OSM/HDX road layers hold general roads with no recreational trail or
 * cycling route layer; tourism pages describe routes in text; private and
 * community trail sites with GPX (Tabiat Sari, Hoof Travel, Trailforks,
 * Komoot, Bikemap) are not official.
 *
 * Lesotho: Visit Lesotho describes the Sani Top–Sehlabathebe mountain-biking
 * / 4x4 route and other adventure routes in text only with no open GPX or
 * route-line files; the National Tourism Master Plan is a PDF that lists
 * riding areas without geometry; operator pages describe routes in text;
 * OSM/HDX road layers hold general roads only; community GPX platforms are
 * not official.
 *
 * Venezuela: MINTUR publishes tourism route validation forms in DOCX, XLS
 * and PDF with no route geometry; tourism pages describe riding locations in
 * text; OSM/HDX road layers hold general roads only; private and community
 * trail sites with GPX (Trailforks, Wikiloc, Komoot) are not official.
 */
import { readFileSync, readdirSync, writeFileSync, existsSync } from "node:fs";
import path from "node:path";

const DATE = "2026-12-19";
const queue = JSON.parse(readFileSync("data/biking/crawl/queue.json", "utf8"));
const sources = JSON.parse(readFileSync("data/biking/sources.json", "utf8"));
const access = JSON.parse(readFileSync("data/biking/crawl/access.json", "utf8"));
const ledger = JSON.parse(readFileSync("data/biking/crawl/ledger.json", "utf8"));
const regionMeta = new Map(queue.regions.map((r) => [r.id, r]));

const REGIONS = [
  "uz-samarkand",
  "uz-kashkadarya",
  "uz-surkhandarya",
  "uz-karakalpakstan",
  "uz-navoi",
  "uz-khorezm",
  "uz-bukhoro",
  "uz-tashkent-uzbekistan",
  "ls-mokhotlong",
  "ls-butha-buthe",
  "ls-leribe",
  "ls-qacha-s-nek",
  "ls-thaba-tseka",
  "ls-berea",
  "ls-maseru",
  "ls-mafeteng",
  "ls-mohale-s-hoek",
  "ls-quthing",
  "ve-delta-amacuro",
  "ve-bolivar-venezuela",
  "ve-amazonas",
  "ve-zulia",
  "ve-tachira",
  "ve-apure",
  "ve-merida",
];

const CHECKS_BY_PREFIX = {
  uz: {
    name: "Uzbekistan road GIS register (RAMS) and OSM/HDX road datasets",
    url: "https://data.humdata.org/dataset/hotosm_uzb_roads",
    licence: "government-work-attribution",
    licenceUrl: "https://data.humdata.org/dataset/hotosm_uzb_roads",
    reason:
      "no reusable MTB route-line feed: the national road GIS register and OSM/HDX road layers hold general roads with no recreational trail or cycling route layer; tourism pages describe routes in text; private and community trail sites with GPX are not official",
    sourceType:
      "Available Uzbekistan road layers are the RAMS national road GIS register and OSM/HDX community road exports, with no recreational trail or cycling route layer and no open route files; tourism pages describe routes in text; private and community trail sites such as Tabiat Sari, Hoof Travel, Trailforks, Komoot and Bikemap are not official",
  },
  ls: {
    name: "Lesotho Tourism Development Corporation (Visit Lesotho) and OSM/HDX road datasets",
    url: "https://www.visitlesotho.org.ls/place-to-visit/mountain-biking-4x4-route",
    licence: "government-work-attribution",
    licenceUrl: "https://www.visitlesotho.org.ls/place-to-visit/mountain-biking-4x4-route",
    reason:
      "no reusable MTB route-line feed: Visit Lesotho describes the Sani Top to Sehlabathebe mountain-biking/4x4 route and other adventure routes in text only with no open GPX or route-line files; the National Tourism Master Plan is a PDF that lists riding areas without geometry; operator pages describe routes in text; OSM/HDX road layers hold general roads only; community GPX platforms are not official",
    sourceType:
      "Visit Lesotho (Lesotho Tourism Development Corporation) describes its mountain-biking/4x4 route and other adventure routes in text only, the National Tourism Master Plan PDF lists riding areas without geometry, and operator pages such as Malealea Lodge and Afriski describe routes in text; OSM/HDX road layers hold general roads with no trail or cycling route layer; community GPX platforms such as Trailforks and Wikiloc are not official",
  },
  ve: {
    name: "Venezuela Ministry of Tourism (MINTUR) route pages and OSM/HDX road datasets",
    url: "https://www.mintur.gob.ve/ruta_turistica",
    licence: "government-work-attribution",
    licenceUrl: "https://www.mintur.gob.ve/ruta_turistica",
    reason:
      "no reusable MTB route-line feed: MINTUR publishes tourism route validation forms in DOCX, XLS and PDF with no route geometry; tourism pages describe riding locations in text; OSM/HDX road layers hold general roads only; private and community trail sites with GPX are not official",
    sourceType:
      "MINTUR (Venezuela Ministry of Tourism) publishes tourism route validation forms in DOCX, XLS and PDF format with no route geometry, and tourism pages describe riding locations in text; OSM/HDX road layers hold general roads with no trail or cycling route layer; private and community trail sites such as Trailforks, Wikiloc and Komoot are not official",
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
