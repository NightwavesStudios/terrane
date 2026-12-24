#!/usr/bin/env node
/**
 * Official-first checks and harvest for batch 147: the next 45 queued
 * regions in order, starting at si-bled — 42 Slovenia municipalities and
 * 3 South Africa provinces (Northern Cape, KwaZulu-Natal, Free State).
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
  "si-bled",
  "si-ajdovscina",
  "si-divaca",
  "si-idrija",
  "si-vipava",
  "si-bloke",
  "si-sentjur-pri-celju",
  "si-kozje",
  "si-smarje-pri-jelsah",
  "si-sevnica",
  "si-mirna-pec",
  "si-trebnje",
  "si-zuzemberk",
  "si-turnisce",
  "si-radenci",
  "si-sveti-jurij",
  "si-velika-polana",
  "si-beltinci",
  "si-verzej",
  "si-odranci",
  "si-grosuplje",
  "si-skofljica",
  "si-hrastnik",
  "si-zalec",
  "si-trbovlje",
  "si-braslovce",
  "si-tabor",
  "si-krsko-slovenia",
  "si-hajdina",
  "si-ptuj",
  "si-majsperk",
  "si-slovenska-bistrica",
  "si-markovci",
  "si-kidricevo",
  "si-dornava",
  "si-krizevci",
  "si-jursinci",
  "si-semic",
  "si-dolenjske-toplice",
  "si-sodrazica",
  "si-ribnica",
  "si-skocjan",
  "za-northern-cape",
  "za-kwazulu-natal",
  "za-free-state",
];

const SI_CHECK = {
  name: "Slovenia open data portal (OPSI/podatki.gov.si) municipal cycling datasets, PZS maPZS trail register and Slovenska turnokolesarska pot (STKP), Slovenia Outdoor / slovenia.info, GURS eProstor/geoportal.gov.si/INSPIRE, DRSI state cycling connections (DKP), municipal and regional tourism portals, plus OSM/HDX road datasets",
  url: "https://podatki.gov.si/",
  licence: "government-work-attribution",
  licenceUrl: "https://podatki.gov.si/",
  reason:
    "no reusable official open-licensed MTB route-line feed was found for these 42 Slovenian municipalities: OPSI/podatki.gov.si has 21 cycling datasets, 15 open; in these municipalities the only one is Idrija's 'Kolesarske poti v obcini Idrija' (CSV and KMZ with no licence stated; described as a list of municipal cycle paths with links to Google My Maps), which is a cycle-path registry, not a named MTB trail feed; no turnokolesarska MTB dataset exists on OPSI for any of these municipalities; PZS maPZS trail register has an official Turnokolesarska pot MTB category and per-track GPX/KML download including STKP, and STKP publishes 43 stage GPX files, but no open licence or documented bulk API is stated; Slovenia Outdoor / slovenia.info uses Outdooractive and its terms forbid reuse beyond personal non-commercial use; GURS eProstor/geoportal.gov.si and INSPIRE WFS cover cadastre, spatial units, addresses, public infrastructure and RoadLink with no recreation/MTB route layer; DRSI state cycling connection register (DKP) is a statutory road-cycling network, not an MTB trail feed; regional and municipal tourism portals (including Bled, Bohinj and Ptuj tourism) publish GPX or JPG maps without a stated open licence; community GPX sites (skritepoti.com) and Trailforks are not official; no existing Slovenia parent record exists; OSM map-only candidates for these municipalities stay map-only unless the overlap filter matches an existing record at the same name and point; no duplicate slugs; HDX layers are OSM roads only; the extract guard and all filters are unchanged",
  sourceType:
    "OPSI municipal cycling data in these municipalities is only Idrija's cycle-path list (CSV/KMZ, no licence stated), not named MTB trails; PZS maPZS and STKP publish official MTB GPX without an open licence or bulk API; Slovenia Outdoor terms forbid reuse; GURS/eProstor and DRSI hold base or road-cycling data with no MTB route layer; regional and municipal portals publish GPX/maps without open licences; OSM map-only trails stay map-only unless an existing-record duplicate is found",
};
const ZA_CHECK = {
  name: "South African National Parks (SANParks) park pages and website terms, Ezemvelo KZN Wildlife data page, KZN provincial GIS and transport portals, eThekwini Municipality open data catalogue, Msunduzi/Pietermaritzburg GIS, Karkloof Country Club, Free State provincial/municipal and tourism portals, Northern Cape provincial/municipal and tourism portals, SANBI metadata catalogue, CSIR, data.gov.za, plus OSM/HDX road datasets",
  url: "https://www.sanparks.org/legal/terms-conditions",
  licence: "government-work-attribution",
  licenceUrl: "https://www.sanparks.org/legal/terms-conditions",
  reason:
    "no reusable official open-licensed MTB route-line feed was found for Northern Cape, KwaZulu-Natal and Free State: SANParks website terms require prior written consent to reproduce or distribute website content and data; SANParks GIS data are request-based under a data-user agreement, and its park pages (Augrabies Falls, Namaqua, Mokala, Tankwa Karoo, Richtersveld, Golden Gate Highlands) describe cycling or state that no formal trails exist, with no named route-line feed or open dataset; Ezemvelo KZN Wildlife's data page says supplied data may not be redistributed or used beyond the requested purpose and must be requested, with no public MTB route layer; KZN provincial GIS and transport portals hold road and biodiversity data; eThekwini open data catalogue entries use varying, no or custom licences and no cycling/MTB route-line dataset was found; Msunduzi/Pietermaritzburg publishes maps and PDFs only; Karkloof Country Club confirms a large trail network but publishes no open route-line feed, and Trailforks is third-party community content; Free State and Northern Cape tourism and provincial sites describe routes (Bokpoort MTB trail, Leliefontein and Nourivier routes) as pages, maps or PDFs under all rights reserved with no line geometry; SANBI metadata and data.gov.za have no matching route dataset; the existing south-africa parent record holds 166 map-only trails and is not changed or republished; OSM map-only candidates for these provinces stay map-only unless the overlap filter matches an existing record at the same name and point; no duplicate slugs; HDX layers are OSM roads only; the extract guard and all filters are unchanged",
  sourceType:
    "SANParks terms forbid reuse without written consent and GIS data are request-based, with no named route-line feed; Ezemvelo KZN Wildlife data may not be redistributed and has no public MTB layer; eThekwini and Msunduzi publish no open cycling/MTB route lines; Karkloof and Trailforks are official club/community pages without an open feed; Free State and Northern Cape portals publish route descriptions/maps under all rights reserved; SANBI and data.gov.za have no matching dataset; OSM map-only trails stay map-only unless an existing-record duplicate is found",
};
const CHECKS_BY_PREFIX = { si: SI_CHECK, za: ZA_CHECK };
const CHECKS = {};
for (const id of REGIONS) {
  const c = CHECKS_BY_PREFIX[id.slice(0, 2)];
  if (!c) throw new Error(`unexpected country for ${id}`);
  CHECKS[id] = { ...c, sourceId: `${id}-official-check` };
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
