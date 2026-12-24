#!/usr/bin/env node
/**
 * Official-first checks and harvest for batch 146: the next 45 queued
 * regions in order, starting at si-murska-sobota — 45 Slovenia municipalities.
 *
 * Slovenia: no reusable official open-licensed MTB route-line feed was found.
 * OPSI/podatki.gov.si cycling datasets in these municipalities (Koper cycle
 * paths, Maribor cycle lanes/tourist routes/corridors/TRIBUTE alternatives)
 * are WMS-only or carry no licence and hold street cycle infrastructure or
 * road touring routes, not named MTB trails. PZS maPZS/STKP, Slovenia Outdoor,
 * GURS/eProstor, DRSI and municipal/tourism portals publish no open-licensed
 * MTB route-line feed. OSM map-only candidates stay map-only unless the
 * overlap filter matches an existing record at the same name and point.
 */
import { readFileSync, readdirSync, writeFileSync, existsSync } from "node:fs";
import path from "node:path";

const DATE = "2026-12-24";
const queue = JSON.parse(readFileSync("data/biking/crawl/queue.json", "utf8"));
const sources = JSON.parse(readFileSync("data/biking/sources.json", "utf8"));
const access = JSON.parse(readFileSync("data/biking/crawl/access.json", "utf8"));
const ledger = JSON.parse(readFileSync("data/biking/crawl/ledger.json", "utf8"));
const regionMeta = new Map(queue.regions.map((r) => [r.id, r]));

const REGIONS = [
  "si-murska-sobota",
  "si-sveti-andraz-v-slovenskih-goricah",
  "si-brezovica",
  "si-dobrova-polhov-gradec",
  "si-gorenja-vas-poljane",
  "si-logatec",
  "si-trnovska-vas",
  "si-destrnik",
  "si-race-fram",
  "si-starse",
  "si-vransko",
  "si-velenje",
  "si-polzela",
  "si-smartno-ob-paki",
  "si-mozirje",
  "si-vitanje",
  "si-vojnik",
  "si-zrece",
  "si-mislinja",
  "si-zasavska",
  "si-litija",
  "si-gornji-grad",
  "si-cerknica",
  "si-velike-lasce",
  "si-borovnica",
  "si-postojna",
  "si-pivka",
  "si-dobrna",
  "si-celje",
  "si-nazarje",
  "si-domzale",
  "si-ivancna-gorica",
  "si-ljubljana",
  "si-smartno-in-litiji",
  "si-ig",
  "si-dol-pri-ljubljani",
  "si-prebold",
  "si-moravce",
  "si-dobrepolje",
  "si-radece",
  "si-store",
  "si-slovenske-konjice",
  "si-ziri",
  "si-oplotnica",
  "si-cerkno",
];

const SI_CHECK = {
  name: "Slovenia open data portal (OPSI/podatki.gov.si) municipal cycling datasets, PZS maPZS trail register and Slovenska turnokolesarska pot (STKP), Slovenia Outdoor / slovenia.info, GURS eProstor/geoportal.gov.si/INSPIRE, DRSI state cycling connections (DKP), municipal and regional tourism portals, plus OSM/HDX road datasets",
  url: "https://podatki.gov.si/",
  licence: "government-work-attribution",
  licenceUrl: "https://podatki.gov.si/",
  reason:
    "no reusable official open-licensed MTB route-line feed was found for these 45 Slovenian municipalities: OPSI/podatki.gov.si has 21 cycling datasets, 15 open; in these municipalities they are Ljubljana's 'Urejene kolesarske poti v Mestni obcini Ljubljana' (ZIP with no licence stated), Brezovica's 'Urejene kolesarske poti v obcini Brezovica' (ZIP with no licence stated), Logatec's 'Urejene kolesarske poti v obcini Logatec' (SHP with no licence stated), Domzale's 'Kolesarske poti v Obcini Domzale' (SHP with no licence stated, made for the municipal cycle-path map) and Dobrova-Polhov Gradec's 'Kolesarske poti v obcini Dobrova-Polhov Gradec' (HTML PISO viewer link only), which are registries of maintained street cycle paths and cycle-path map data with condition, type, surface, width and length attributes, not named MTB trails; no turnokolesarska MTB dataset exists on OPSI for any of these municipalities; PZS maPZS trail register has an official Turnokolesarska pot MTB category and per-track GPX/KML download including STKP, and STKP publishes 43 stage GPX files, but no open licence or documented bulk API is stated; Slovenia Outdoor / slovenia.info uses Outdooractive and its terms forbid reuse beyond personal non-commercial use; GURS eProstor/geoportal.gov.si and INSPIRE WFS cover cadastre, spatial units, addresses, public infrastructure and RoadLink with no recreation/MTB route layer; DRSI state cycling connection register (DKP) is a statutory road-cycling network, not an MTB trail feed; regional and municipal tourism portals publish GPX or JPG maps without a stated open licence; community GPX sites (skritepoti.com) and Trailforks are not official; no existing Slovenia parent record exists; OSM map-only candidates for these municipalities stay map-only unless the overlap filter matches an existing record at the same name and point; no duplicate slugs; HDX layers are OSM roads only; the extract guard and all filters are unchanged",
  sourceType:
    "OPSI municipal cycling datasets in these municipalities hold street cycle-path infrastructure registries or map data without a licence stated (Ljubljana, Brezovica, Logatec, Domzale) or a viewer link only (Dobrova-Polhov Gradec), not named MTB trails; PZS maPZS and STKP publish official MTB GPX without an open licence or bulk API; Slovenia Outdoor terms forbid reuse; GURS/eProstor and DRSI hold base or road-cycling data with no MTB route layer; regional and municipal portals publish GPX/maps without open licences; OSM map-only trails stay map-only unless an existing-record duplicate is found",
};

const CHECKS = {};
for (const id of REGIONS) {
  if (!id.startsWith("si-")) throw new Error(`unexpected country for ${id}`);
  CHECKS[id] = { ...SI_CHECK, sourceId: `${id}-official-check` };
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

function main() {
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
