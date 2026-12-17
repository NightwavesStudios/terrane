#!/usr/bin/env node
/**
 * Official-first checks for the fourteenth queue batch: the next 25 admin-1
 * entries in queue order — the last 2 Malta councils, 21 Montenegro
 * municipalities, and 2 North Macedonia municipalities (Struga and Centar
 * Župa).
 *
 * No reusable open MTB route-line feed exists for any of the three countries:
 * - Malta: national portals publish road cycle lanes / walking trails only.
 * - Montenegro: montenegro.travel's 5 national bike GPX routes are limited to
 *   personal/non-commercial use; TO Kolašin's 6 local MTB GPX files state no
 *   licence; park inventories are PDF/text only; the open staze.me register is
 *   hiking-only.
 * - North Macedonia: NP Mavrovo's free GPX files have no reuse licence and do
 *   not cover Struga or Centar Župa; the open CC BY geoportal has only
 *   topographic/cadastral layers; the councils publish no MTB geometry.
 *
 * All 25 regions keep OpenStreetMap map-only fill where present. The overlap
 * filter keeps existing country/region records unchanged.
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
  "mt-msida",
  "mt-birgu",
  "me-herceg-novi",
  "me-rozaje",
  "me-berane",
  "me-plav",
  "me-pljevlja",
  "me-bijelo-polje",
  "me-zabljak",
  "me-pluzine",
  "me-niksic",
  "me-kotor",
  "me-andrijevica",
  "me-podgorica",
  "me-bar",
  "me-ulcinj",
  "me-budva",
  "me-tivat",
  "me-mojkovac",
  "me-cetinje",
  "me-savnik",
  "me-kolasin",
  "me-danilovgrad",
  "mk-struga",
  "mk-centar-zupa",
];

const MT_CHECK = {
  name: "Malta GeoHub / Transport Malta / VisitMalta / Ambjent Malta National Trails",
  url: "https://geohub.gov.mt/",
  sourceType:
    "Malta GeoHub and Transport Malta publish on-road cycle lanes and Buskett paths under a custom licence; VisitMalta lists three cycling routes as text only; Ambjent Malta's 16 national trails are walking routes without open geometry",
  reason:
    "no reusable MTB route-line feed: official portals publish road cycle lanes or walking trails without an open MTB route layer, and VisitMalta gives cycling routes as text only",
};
const ME_CHECK = {
  name: "National Tourism Organisation of Montenegro (montenegro.travel) / TO Kolašin / National Parks of Montenegro / Register of Mountain Trails (staze.me)",
  url: "https://www.montenegro.travel/en/explore-montenegro/nature-and-adventure/biking-in-montenegro",
  sourceType:
    "montenegro.travel publishes 5 national bike routes with GPX under personal/non-commercial terms; TO Kolašin lists 6 local MTB trails with GPX without licence terms; national park MTB inventories are PDF or text only; staze.me open data covers hiking trails only",
  reason:
    "no reusable MTB route-line feed: official NTO and Kolašin MTB GPX files carry no reusable licence, national park routes lack vector geometry, and the open trail register covers hiking trails only",
};
const MK_CHECK = {
  name: "National Park Mavrovo GPX / Agency for Real Estate Cadastre geoportal / North Macedonia open data portal / Struga and Centar Župa municipalities",
  url: "https://nipp.katastar.gov.mk/nipp2/liczenczi/",
  sourceType:
    "NP Mavrovo publishes free marked-trail GPX but states no reuse licence and its routes do not cover Struga or Centar Župa; the CC BY 4.0 geoportal has only topographic/cadastral layers, and neither municipality publishes MTB geometry",
  reason:
    "no reusable MTB route-line feed: NP Mavrovo GPX has no licence and does not cover these municipalities, the open geoportal has no trail layer, and the councils publish no MTB geometry",
};
const CHECKS = {};
for (const id of REGIONS) {
  const template = id.startsWith("mt-") ? MT_CHECK : id.startsWith("me-") ? ME_CHECK : MK_CHECK;
  CHECKS[id] = { ...template, sourceId: `${id}-official-check` };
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
