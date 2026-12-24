#!/usr/bin/env node
/**
 * Official-first checks for batch 142: the next 45 queued regions in order,
 * starting at nz-southland — 17 New Zealand admin-1 regions, 21 Norway county
 * regions (incl. Svalbard and Bouvet Island) and 7 Poland voivodeships.
 *
 * No new official open-licensed MTB route-line feed was harvested for these
 * regions. New Zealand: the parent `new-zealand` record already holds the DOC
 * Tracks Open Data MTB-graded routes and existing city records hold local
 * official trails; council track layers are mixed walking/cycling layers.
 * Norway: Kartverket Turrutebasen off-road routes are already held in the
 * existing `nord-norge`, `ostlandet` and `vestlandet` region records.
 * Poland: no national or voivodeship open MTB route-line feed was found.
 * OSM map-only candidates stay map-only unless the overlap filter matches an
 * existing record at the same name and point.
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
  "nz-southland",
  "nz-marlborough-district",
  "nz-nelson-city",
  "nz-tasman-district",
  "nz-west-coast-new-zealand",
  "nz-otago",
  "nz-canterbury",
  "nz-auckland",
  "nz-waikato",
  "nz-three-kings-islands",
  "nz-wellington",
  "nz-manawatu-wanganui",
  "nz-taranaki",
  "nz-northland",
  "nz-bay-of-plenty",
  "nz-gisborne-district",
  "nz-hawke-s-bay",
  "no-troms",
  "no-nordland",
  "no-nord-tr-ndelag",
  "no-s-r-tr-ndelag",
  "no-hedmark",
  "no-akershus",
  "no-stfold",
  "no-finnmark",
  "no-oslo",
  "no-buskerud",
  "no-vestfold",
  "no-telemark",
  "no-aust-agder",
  "no-vest-agder",
  "no-rogaland",
  "no-hordaland",
  "no-sogn-og-fjordane",
  "no-m-re-og-romsdal",
  "no-svalbard",
  "no-bouvet-island",
  "no-oppland",
  "pl-silesian",
  "pl-lesser-poland",
  "pl-subcarpathian",
  "pl-lower-silesian",
  "pl-opole",
  "pl-podlachian",
  "pl-warmian-masurian",
];

const CHECKS_BY_PREFIX = {
  "nz": {
    "name": "Department of Conservation (DOC) Tracks Open Data, city and regional council track layers (WCC Tracks, Greater Wellington Regional Tracks, Christchurch City Walking and Mountain Bike Route, Canterbury Maps Bike Tracks, Marlborough Walking and Cycling Tracks, Bay of Plenty tracks, QLDC Parks Assets tracks), LINZ NZ Track Centrelines, Herenga ā Nuku National Tracks, plus OSM/HDX road datasets",
    "url": "https://www.doc.govt.nz/",
    "licence": "government-work-attribution",
    "licenceUrl": "https://www.doc.govt.nz/",
    "reason": "no separate dedicated official open MTB route-line feed was harvested for these 17 New Zealand admin-1 regions, apart from official routes already held in existing records: the existing parent `new-zealand` record already holds the national DOC Tracks Open Data MTB-graded route lines (306 official DOC tracks, 1,504 trails, 10 areas) and is not changed or republished; the existing city records `wellington-new-zealand` (48 official trails), `queenstown-new-zealand` (31 official) and `rotorua-new-zealand` (86 official) already hold the local official trails; several councils publish open CC BY track layers (Wellington City Council WCC Tracks, Greater Wellington Regional Council Regional Tracks MTB Routes layer, Christchurch City Council Walking and Mountain Bike Route, Canterbury Maps Bike Tracks, Marlborough District Council Walking and Cycling Tracks, Western Bay of Plenty Tracks and Queenstown Lakes QLDC Parks Assets tracks), but these are mixed walking/cycling/MTB infrastructure layers, partly derived from DOC and other councils, with city or district coverage only, and are not a separate dedicated open MTB route-line feed for the admin-1 regions; LINZ NZ Track Centrelines and the Herenga ā Nuku National Tracks dataset include DOC and generic tracks; the outlying island territories have no marked MTB network; OSM map-only candidates for these regions stay map-only unless the overlap filter matches the parent, city or another existing record at the same name and point; no duplicate slugs; HDX layers are OSM roads only; the extract guard and all filters are unchanged",
    "sourceType": "The parent new-zealand record already holds the 306 official DOC MTB-graded tracks and city records already hold local official trails; council track layers are mixed walking/cycling/MTB infrastructure, partly DOC-derived and district-only; LINZ and Herenga ā Nuku tracks are generic; outlying islands have no MTB network; OSM map-only trails stay map-only unless a parent, city or existing-record duplicate is found"
  },
  "no": {
    "name": "Kartverket Turrutebasen (Sykkelrute WFS), Statens vegvesen national cycle routes/NVDB, FKB-TraktorvegSti, Miljødirektoratet, county and municipal open data, DNT/UT.no, plus OSM/HDX road datasets",
    "url": "https://kartkatalog.geonorge.no/metadata/d1422d17-6d95-4ef1-96ab-8af31744dd63",
    "licence": "government-work-attribution",
    "licenceUrl": "https://kartverket.no/api-og-data/friluftsliv",
    "reason": "no separate reusable official MTB route-line feed was found for these 21 Norwegian county admin-1 regions beyond the official routes already held in existing region records: Kartverket Turrutebasen (CC BY 4.0) app:Sykkelrute off-road routes (spesialSykkelrutetype 2 Terrengsykling and 3) were already harvested into the existing `nord-norge` (35 official trails), `ostlandet` (5 official) and `vestlandet` (6 official) region records and are not republished for the county splits; the existing `sorlandet` (109 map-only trails), `trondelag` (470 map-only trails) and `svalbard-janmayen` (0 trails) records hold no official routes and no off-road Turrutebasen routes were found there; the Turrutebasen Sykkelrute layer is dominated by Statens vegvesen road-based national and EuroVelo touring routes with MTB subtype and grading largely unpopulated, and the county areas have no separate county MTB feed; Statens vegvesen national cycle routes and NVDB are road or cycle infrastructure (NLOD), not MTB trails; FKB-TraktorvegSti and NVDB Vegnett are base path/road geometry with no MTB classification; Miljødirektoratet holds area and coverage layers without route lines; DNT/UT.no offers hut data only and refers route data to Turrutebasen; county and municipal open data hold urban cycle lanes or hiking paths (Stavanger, Sandnes, Oslo, Bergen); Svalbard has no marked MTB route network in Turrutebasen and Bouvet Island is an uninhabited nature reserve with no trail data; no Norway country parent record exists; OSM map-only candidates for these counties stay map-only unless the overlap filter matches an existing region record at the same name and point; no duplicate slugs; HDX layers are OSM roads only; the extract guard and all filters are unchanged",
    "sourceType": "Kartverket Turrutebasen off-road routes are already held in the existing nord-norge, ostlandet and vestlandet records and are not republished for counties; sorlandet, trondelag and svalbard-janmayen records hold no official routes; the Sykkelrute layer is mostly road touring routes; Statens vegvesen, NVDB and FKB are road/cycle/path base data; county and municipal data are urban cycle lanes; Svalbard and Bouvet Island have no trail network; no Norway parent record exists; OSM map-only trails stay map-only unless an existing-record duplicate is found"
  },
  "pl": {
    "name": "Bank Danych o Lasach (Lasy Państwowe) WFS, Geoportal Krajowy (GUGiK) and BDOT10k, GDOŚ Geoserwis and Bank Danych o Zasobach Przyrodniczych, dane.gov.pl, PTTK, regional SIP portals (ORSIP Śląskie, Małopolska MIIP, Podkarpacki SIP, GIS Podlasia, Dolny Śląsk rowerem), national park geoportals, plus OSM/HDX road datasets",
    "url": "https://www.geoportal.gov.pl/",
    "licence": "government-work-attribution",
    "licenceUrl": "https://www.geoportal.gov.pl/",
    "reason": "no reusable official open-licensed MTB route-line feed was found for these 7 Polish voivodeships: the Bank Danych o Lasach WFS dane turystyczne trail layer contains only horse trails (SC KONNA), not cycling or MTB routes; Geoportal Krajowy/GUGiK BDOT10k and its Turystyka map composition hold base topography and protected areas with no MTB route layer; GDOŚ Geoserwis WFS and the Bank Danych o Zasobach Przyrodniczych hold protected-area layers only; dane.gov.pl cycling datasets are municipal cycle-path inventories and urban cycle infrastructure (Kielce, Wrocław), not MTB trails; the PTTK Centralna Kartoteka Szlaków Rowerowych is an incomplete list with no geometry feed and regional PTTK platforms are viewers without an open licence; ORSIP (Śląskie) open data holds BDOT10k, orthophoto, POI and ecological layers with no trail layer and the 2023 cycling policy still postulates an MTB network and database; Małopolskie MIIP 'Szlaki i wycieczki rowerowe' is a WMS layer without explicit open licence and its GeoJSON exports cover VeloMałopolska touring routes, not singletrack; Podkarpacki SIP shows only Wiślana Trasa Rowerowa and Green Velo touring routes with no download or open licence; GIS Podlasia shows Green Velo only with all rights reserved; Dolny Śląsk rowerem (Dolnośląska Organizacja Turystyczna with UMWD) offers per-route GPX for Strefa MTB Sudety, Singletrack Glacensis and other routes and the Geoportal Dolny Śląsk catalogue states free reuse with attribution, but there is no bulk open-licence feed, the site terms are unconfirmed and the REST route list is not available; Karkonoski National Park's cycling-trail geoportal requires an application form and is not open; Opolskie and Warmińsko-Mazurskie portals publish no open trail layer; no existing Poland parent record and no existing voivodeship records; community GPX sites (Trailforks, Komoot, mapa-turystyczna, roweronline) are not official; OSM map-only candidates for these voivodeships stay map-only unless the overlap filter matches an existing record at the same name and point; no duplicate slugs; HDX layers are OSM roads only; the extract guard and all filters are unchanged",
    "sourceType": "Bank Danych o Lasach WFS trail layer holds only horse trails; GUGiK/GDOŚ hold base and protected-area layers without MTB routes; dane.gov.pl and city portals hold urban cycle infrastructure; PTTK is an incomplete list without geometry; regional SIP portals hold touring routes or WMS-only layers without clean open licences; Dolny Śląsk rowerem has per-route GPX but no bulk open-licence feed; Karkonoski PN requires an application; no Poland parent record exists; OSM map-only trails stay map-only unless an existing-record duplicate is found"
  }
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

function slugifyName(s) {
  return String(s ?? "")
    .replace(/ß/g, "ss")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80)
    .replace(/-+$/g, "");
}
function geoDistKm(a, b) {
  const R = 6371.0088;
  const t = (x) => (x * Math.PI) / 180;
  const dLat = t(b[1] - a[1]);
  const dLon = t(b[0] - a[0]);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(t(a[1])) * Math.cos(t(b[1])) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}
function geoLineKm(line) {
  let total = 0;
  for (let i = 1; i < line.length; i += 1) total += geoDistKm(line[i - 1], line[i]);
  return total;
}
function simplifyRdp(pts, eps) {
  if (pts.length < 3) return pts;
  let maxD = 0;
  let idx = 0;
  const a = pts[0];
  const b = pts[pts.length - 1];
  for (let i = 1; i < pts.length - 1; i += 1) {
    const p = pts[i];
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const L2 = dx * dx + dy * dy;
    let t = L2 ? ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L2 : 0;
    t = Math.max(0, Math.min(1, t));
    const d = Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy));
    if (d > maxD) {
      maxD = d;
      idx = i;
    }
  }
  if (maxD > eps) {
    const left = simplifyRdp(pts.slice(0, idx + 1), eps);
    const right = simplifyRdp(pts.slice(idx), eps);
    return left.slice(0, -1).concat(right);
  }
  return [a, b];
}

const OFFICIAL_LEDGER = {};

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
    const off = OFFICIAL_LEDGER[regionId];
    const check = off
      ? { sourceType: off.sourceType, scope: off.scope(officialCount) }
      : {
          sourceType: c.sourceType,
          scope:
            rec.trails.length === 0
              ? `${c.reason}. No map-data trails were found.`
              : `${c.reason}. Map fallback: ${rec.trails.length} mapped trails stay map-only.`,
        };
    const accessKind = off ? "official" : "map-only";
    const accessSource = off ? off.sourceId : null;
    access.regions[regionId] = {
      access: accessKind,
      source: accessSource,
      sourceType: check.sourceType,
      scope: check.scope,
    };
    entry.batch = DATE;
    entry.finished = DATE;
    entry.access = accessKind;
    entry.accessScope = check.scope;
    entry.source = accessSource;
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
