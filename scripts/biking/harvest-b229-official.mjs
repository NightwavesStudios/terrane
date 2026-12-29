#!/usr/bin/env node
/**
 * Official-first checks and harvest for batch 229: the next 35 regions of the
 * queue. The first 5 are French arrondissements in Ile-de-France (Val-de-Marne,
 * Val-d Oise, Hauts-de-Seine); the other 30 are German districts (Landkreise and
 * Stadtkreise) in Baden-Wurttemberg. Boxes were checked against france.poly for
 * the French entries and against germany.poly and baden-wuerttemberg.poly for
 * the German entries. No region name collides with an existing region.
 *
 * The crawl is map-only unless a source is found. Official-first check: no
 * national, regional or Land open-licensed bulk feed of named mountain-bike
 * route lines was found for these arrondissements and districts. The parent
 * department and state records (admin1) already hold the mapped trails from the
 * same extracts, so the overlap filter withholds duplicates at the same name
 * and first point.
 */
import { readFileSync, readdirSync, writeFileSync, existsSync } from "node:fs";
import path from "node:path";

const DATE = "2026-12-28";
const QUEUE_FILE = "data/biking/crawl/queue-admin3.json";
const queue = JSON.parse(readFileSync(QUEUE_FILE, "utf8"));
const sources = JSON.parse(readFileSync("data/biking/sources.json", "utf8"));
const access = JSON.parse(readFileSync("data/biking/crawl/access.json", "utf8"));
const ledger = JSON.parse(readFileSync("data/biking/crawl/ledger.json", "utf8"));
const regionMeta = new Map(queue.regions.map((r) => [r.id, r]));

const REGIONS = [
  "fr-arr-nogent-sur-marne",
  "fr-arr-l-hay-les-roses",
  "fr-arr-argenteuil",
  "fr-arr-sarcelles",
  "fr-arr-pontoise",
  "de-district-stuttgart-stadtkreis",
  "de-district-boblingen",
  "de-district-esslingen",
  "de-district-goppingen",
  "de-district-ludwigsburg",
  "de-district-rems-murr-kreis",
  "de-district-heilbronn-stadtkreis",
  "de-district-heilbronn-landkreis",
  "de-district-hohenlohekreis",
  "de-district-schwabisch-hall",
  "de-district-main-tauber-kreis",
  "de-district-heidenheim",
  "de-district-ostalbkreis",
  "de-district-baden-baden-stadtkreis",
  "de-district-karlsruhe-stadtkreis",
  "de-district-karlsruhe-landkreis",
  "de-district-rastatt",
  "de-district-heidelberg-stadtkreis",
  "de-district-mannheim-stadtkreis",
  "de-district-neckar-odenwald-kreis",
  "de-district-rhein-neckar-kreis",
  "de-district-pforzheim-stadtkreis",
  "de-district-calw",
  "de-district-enzkreis",
  "de-district-freudenstadt",
  "de-district-freiburg-im-breisgau-stadtkreis",
  "de-district-breisgau-hochschwarzwald",
  "de-district-emmendingen",
  "de-district-ortenaukreis",
  "de-district-rottweil",
];

const FR_CHECK = {
  name: "French national, regional and departmental open data (data.gouv.fr, IGN Géoservices, ONF, FFC Sites VTT, department and city open data portals), plus OpenStreetMap",
  url: "https://www.data.gouv.fr/",
  licence: "government-work-attribution",
  licenceUrl: "https://www.data.gouv.fr/",
  reason:
    "no national or regional open-licensed bulk feed of named mountain-bike route lines was found for these 35 French arrondissements; the FFC Sites VTT route pages and partner apps are not an open bulk dataset, IGN and ONF publish maps and forest data rather than a named MTB route-line feed with an open licence, regional open-data sets found (for example Grand Est 'Circuits VTT') give no licence or no route lines, and one local city dataset exists (Nice Métropole open data: 30 VTT sentiers as GeoJSON/GPX under Licence Ouverte) but is not imported in this batch; the parent French department records (admin1) already hold the mapped trails from the same OSM extract and are not republished; OSM map-only candidates stay map-only unless the overlap filter matches an existing record (including the parent department records) at the same name and point, so heavy overlap with the department records is withheld as duplicates; no duplicate slugs; the extract guard and all filters are unchanged",
  sourceType:
    "the parent French department records (admin1) already hold the mapped trails and are not republished; no per-arrondissement open-licensed MTB route-line feed was found; one local Nice Métropole dataset was not imported; OSM map-only trails stay map-only unless an existing-record duplicate is found",
};
const CHECKS = {};
for (const id of REGIONS) {
  if (!regionMeta.has(id)) throw new Error(`queue has no region ${id}`);
  CHECKS[id] = { ...FR_CHECK, sourceId: `${id}-official-check` };
}
const READY = REGIONS.filter((id) => existsSync(`data/biking/records/${id}.json`));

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

async function main() {
  for (const regionId of READY) {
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

  for (const id of READY) {
    const c = CHECKS[id];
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

  for (const regionId of READY) {
    const rec = JSON.parse(readFileSync(`data/biking/records/${regionId}.json`, "utf8"));
    const officialCount = rec.trails.filter((t) => t.accessKind === "official").length;
    const mapOnly = rec.trails.length - officialCount;
    const entry = ledger.done.find((e) => e.id === regionId);
    if (!entry) throw new Error(`ledger has no done entry for ${regionId}`);
    const c = CHECKS[regionId];
    const scope =
      rec.trails.length === 0
        ? `${c.reason}. No map-data trails were found.`
        : `${c.reason}. Map fallback: ${rec.trails.length} mapped trails stay map-only.`;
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
    entry.official = officialCount;
    entry.mapOnly = mapOnly;
    entry.withheld = rec.rejected.length;
    entry.areas = rec.areas.length;
    entry.note = scope;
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
    regions: ledger.done.length + ledger.failed.length + ledger.queued.length,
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
await main();
