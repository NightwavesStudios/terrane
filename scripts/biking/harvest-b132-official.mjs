#!/usr/bin/env node
/**
 * Official-first checks for the hundred-and-thirty-second queue batch: the next 45 queued regions
 * in order, starting at tr-sivas — 35 more Turkey provinces (from Sivas to Gümüşhane) and the
 * first 10 Argentina provinces (Entre Ríos, Salta, Jujuy, Formosa, Misiones, Chaco, Corrientes,
 * Catamarca, La Rioja and San Juan).
 *
 * Turkey: no official open-licensed MTB route-line feed was found in batch 131 (OGM/DKMP
 * ecotourism pages give KML for a few areas without a stated open licence; the İstanbul and
 * İzmir open-data bicycle GeoJSON show urban bicycle paths and recorded urban rides; no national
 * MTB catalogue). The parent `turkey` record holds its 72 map-only trails. OSM map-only
 * candidates stay map-only unless the overlap filter matches a parent record.
 *
 * Argentina: the parent country record `argentina` was already checked (source
 * `ar-apn-nahuel-huapi-mtb`: the Nahuel Huapi MTB page offers GPX/KML/GeoJSON without a stated
 * licence and the APN open-data catalogue has no route geometry). A fresh check of these ten
 * provinces found no official open-licensed cycling or MTB route-line feed in datos.gob.ar,
 * provincial open-data portals, provincial tourism ministries or APN pages (APN's cicloturismo
 * page is text; park pages give map viewers without licensed cycling-route files, for example
 * El Palmar). Buenos Aires City open data publishes ciclovías GeoJSON under CC BY 2.5 AR, but
 * these are urban bike lanes in the federal capital, not mountain-bike trails and not in these
 * provinces. The parent `argentina` record holds its 133 map-only trails. OSM map-only
 * candidates stay map-only unless the overlap filter matches a parent record.
 */
import { readFileSync, readdirSync, writeFileSync, existsSync } from "node:fs";
import path from "node:path";

const DATE = "2026-12-23";
const queue = JSON.parse(readFileSync("data/biking/crawl/queue.json", "utf8"));
const sources = JSON.parse(readFileSync("data/biking/sources.json", "utf8"));
const access = JSON.parse(readFileSync("data/biking/crawl/access.json", "utf8"));
const ledger = JSON.parse(readFileSync("data/biking/crawl/ledger.json", "utf8"));
const regionMeta = new Map(queue.regions.map((r) => [r.id, r]));

const REGIONS = [
  "tr-sivas",
  "tr-corum",
  "tr-amasya",
  "tr-kutahya",
  "tr-konya",
  "tr-karaman",
  "tr-nigde",
  "tr-kayseri",
  "tr-isparta",
  "tr-manisa",
  "tr-denizli",
  "tr-burdur",
  "tr-aksaray",
  "tr-nevsehir",
  "tr-yozgat",
  "tr-kirsehir",
  "tr-usak",
  "tr-erzincan",
  "tr-tunceli",
  "tr-afyonkarahisar",
  "tr-kinkkale",
  "tr-k-maras",
  "tr-mus",
  "tr-erzurum",
  "tr-malatya",
  "tr-elazig",
  "tr-bitlis",
  "tr-bingol",
  "tr-osmaniye",
  "tr-adiyaman",
  "tr-diyarbakir",
  "tr-batman",
  "tr-siirt",
  "tr-bayburt",
  "tr-gumushane",
  "ar-entre-rios",
  "ar-salta",
  "ar-jujuy",
  "ar-formosa",
  "ar-misiones-argentina",
  "ar-chaco",
  "ar-corrientes",
  "ar-catamarca",
  "ar-la-rioja-argentina",
  "ar-san-juan-argentina",
];

const CHECKS_BY_PREFIX = {
  tr: {
    name: "Orman Genel Müdürlüğü (OGM) / DKMP ecotourism route pages, Ministry of Culture and Tourism, Turkish Cycling Federation, İstanbul Metropolitan Municipality open data (data.ibb.gov.tr), İzmir Metropolitan Municipality open data (acikveri.bizizmir.com), data.gov.tr and OSM/HDX road datasets",
    url: "https://benimormanim.ogm.gov.tr/ekoturizm-rotalari/aksaray-hasandagi-ekoturizm-alani-866",
    licence: "government-work-attribution",
    licenceUrl: "https://benimormanim.ogm.gov.tr/",
    reason:
      "Turkey was already checked for the parent country record `turkey` (source `tr-ogm-ekoturizm-mtb`) and was checked again for this batch: no reusable official MTB route-line feed with a stated open licence was found; OGM/DKMP ecotourism pages offer per-area KML for a few facilities (for example Kalkım and Aksaray Hasandağı dağ bisikleti areas) without a stated open licence and there is no national MTB route catalogue; İstanbul Metropolitan Municipality open data publishes the bicycle-path network GeoJSON and Bicification ride-route GeoJSON under the İBB open data licence and İzmir Metropolitan Municipality open data publishes the bicycle-path GeoJSON under CC BY 4.0, but these describe urban bicycle infrastructure and recorded urban rides, not mountain-bike trails; the Ministry of Culture and Tourism, DKMP national parks and the Turkish Cycling Federation publish no open MTB route lines; community GPX on Wikiloc, Komoot and Trailforks is not official; HDX layers are OSM roads only; the parent `turkey` record holds its 72 map-only trails and 0 official trails; OSM map-only candidates for this province stay map-only unless the overlap filter matches a parent record at the same name and point",
    sourceType:
      "The parent `turkey` record check `tr-ogm-ekoturizm-mtb` and the batch check found no reusable official MTB route-line feed with a stated open licence: OGM/DKMP ecotourism pages offer per-area KML for a few facilities without a stated open licence or national catalogue; İBB and İzmir open-data GeoJSON cover urban bicycle paths and recorded urban rides, not MTB trails; tourism, national-park and federation pages publish text; community GPX sites are not official; HDX layers are OSM roads; OSM map-only trails stay map-only unless a parent-record duplicate is found",
  },
  ar: {
    name: "Administración de Parques Nacionales (argentina.gob.ar/parquesnacionales), Argentine provincial governments and open-data portals, datos.gob.ar and OSM/HDX road datasets",
    url: "https://www.argentina.gob.ar/parquesnacionales/experiencias-del-turismo-de-naturaleza/cicloturismo",
    licence: "government-work-attribution",
    licenceUrl: "https://www.argentina.gob.ar/",
    reason:
      "Argentina was already checked for the parent country record `argentina` (source `ar-apn-nahuel-huapi-mtb`: the Nahuel Huapi MTB page offers GPX/KML/GeoJSON without a stated licence and the APN open-data catalogue has no route geometry); these ten provinces were checked again for this batch: no official open-licensed feed of cycling or MTB route lines was found in datos.gob.ar, the provincial open-data portals, the provincial tourism ministries or Administración de Parques Nacionales pages (APN's cicloturismo page describes riding options as text; park pages give map viewers without licensed cycling-route files, for example the El Palmar map page); Buenos Aires City open data publishes ciclovías GeoJSON under CC BY 2.5 AR, but these are urban bike lanes in the federal capital, not mountain-bike trails and not in these provinces; community GPX on Wikiloc, Komoot and Trailforks is not official; HDX layers are OSM roads only; the parent `argentina` record holds its 133 map-only trails and 0 official trails; OSM map-only candidates for these provinces stay map-only unless the overlap filter matches a parent record at the same name and point",
    sourceType:
      "The parent `argentina` record check `ar-apn-nahuel-huapi-mtb` and the batch check found no reusable official MTB route-line feed with a stated open licence: APN and park pages publish text descriptions or map viewers without licensed cycling-route files; datos.gob.ar and provincial open-data portals hold no cycling or MTB route layer; Buenos Aires City ciclovías GeoJSON (CC BY 2.5 AR) covers urban bike lanes in the capital, not MTB trails in these provinces; community GPX sites are not official; HDX layers are OSM roads; OSM map-only trails stay map-only unless a parent-record duplicate is found",
  },
};

const CHECKS = {};
for (const id of REGIONS) {
  const c = CHECKS_BY_PREFIX[id.slice(0, 2)];
  if (!c) throw new Error(`no country check for ${id}`);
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
