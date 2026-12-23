#!/usr/bin/env node
/**
 * Official-first checks for the hundred-and-thirty-sixth queue batch: the next 45 queued regions
 * in order, starting at hr-sibensko-kninska — the 5 remaining Croatia counties, 14 Czech regions,
 * 18 Finland regions, Niedersachsen and Brandenburg in Germany, and 6 Greece regions.
 *
 * No new official open-licensed MTB route-line feed was harvested for these regions.
 * Croatia: the remaining county checks match batch 135 (cikloturizam.gov.hr general cycling
 * corridors without an MTB layer or open licence; data.gov.hr open datasets urban/infrastructure;
 * Učka Nature Park all rights reserved; Istria Bike no open licence; national D1-D8 road routes).
 * Czechia: ČÚZK ZABAGED and INSPIRE transport data (CC BY 4.0) hold cart tracks, trails, cycle
 * paths and KČT marked cycle routes without an MTB trail layer or designation; data.gov.cz and
 * regional portals hold urban cycle lanes and transport corridors; official singletrack operator
 * sites state copyright and no open licence; community GPX is not official.
 * Finland: the parent `finland` record already holds the 299 official Lipas type 4411 routes
 * (CC BY 4.0), so they are not republished for the admin-1 regions; OSM map-only candidates stay
 * map-only unless the overlap filter matches the parent record.
 * Germany: Niedersachsen Hub lists open-licensed Mountainbike tours but is a tourism tour
 * database, not a trail inventory, mixes ordinary bike tours and needs a key for bulk API export;
 * Brandenburg forest and state geodata have no MTB trail layer, and TMB/Reiseland GPX routes are
 * road and touring routes. The existing `niedersachsen` and `brandenburg` records are not changed.
 * Greece: data.gov.gr holds municipal bike-share, parking and urban cycle-lane data; geodata.gov.gr
 * holds boundaries and road/rail layers; no MTB trail route lines were found for these regions.
 * OSM map-only candidates stay map-only unless the overlap filter matches an existing record.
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
  "hr-sibensko-kninska",
  "hr-licko-senjska",
  "hr-bjelovarsko-bilogorska",
  "hr-grad-zagreb",
  "hr-brodsko-posavska-croatia",
  "cz-ustecky",
  "cz-liberecky",
  "cz-karlovarsky",
  "cz-plzensky",
  "cz-jihocesky",
  "cz-kralovehradecky",
  "cz-olomoucky",
  "cz-pardubicky",
  "cz-moravskoslezsky",
  "cz-jihomoravsky",
  "cz-zlinsky",
  "cz-vysocina",
  "cz-stredocesky",
  "cz-prague",
  "fi-lapland",
  "fi-northern-ostrobothnia",
  "fi-kainuu",
  "fi-north-karelia",
  "fi-south-karelia",
  "fi-kymenlaakso",
  "fi-uusimaa",
  "fi-finland-proper",
  "fi-satakunta",
  "fi-ostrobothnia",
  "fi-central-ostrobothnia",
  "fi-northern-savonia",
  "fi-southern-savonia",
  "fi-central-finland",
  "fi-southern-ostrobothnia",
  "fi-pirkanmaa",
  "fi-tavastia-proper",
  "fi-paijat-hame",
  "de-niedersachsen",
  "de-brandenburg",
  "gr-dytiki-makedonia",
  "gr-ipeiros",
  "gr-kentriki-makedonia",
  "gr-anatoliki-makedonia-kai-thraki",
  "gr-ayion-oros",
  "gr-thessalia",
];

const CHECKS_BY_PREFIX = {
  hr: {
    name: "Ministarstvo turizma i sporta (cikloturizam.gov.hr), data.gov.hr, Državna geodetska uprava (geoportal.dgu.hr), Hrvatske šume, Hrvatske ceste, national parks and nature parks (Risnjak, Plitvice, Paklenica, Krka, Velebit, Učka), county tourist boards and OSM/HDX road datasets",
    url: "https://cikloturizam.gov.hr/",
    licence: "government-work-attribution",
    licenceUrl: "https://data.gov.hr/",
    reason:
      "no reusable official open-licensed MTB route-line feed was found for these remaining Croatia counties: the Ministry of Tourism and Sport cycling geoportal cikloturizam.gov.hr holds 339 general cycling routes with a manual Shapefile export, but its route types are national, EuroVelo, international, county, local, link and no-mark general cycling corridors, with no MTB trail layer or designation, and no open reuse licence is stated; the data.gov.hr open-licence (Otvorena dozvola) datasets found under bicikl/mtb/staza/cikloturizam are Zagreb city bike paths, a Vukovar bike-path register XLS and Podravina i Prigorje infrastructure tables without route geometry, none of them MTB trails; Učka Nature Park publishes 8 marked MTB routes with GPX but states all rights reserved and gives no open reuse licence; Istria Bike publishes GPX tracks for official county trails with no stated open licence and mixes road, macadam and trekking trails; Risnjak, Plitvice Lakes, Paklenica, Krka, Velebit and Žumberak park pages give trail descriptions and PDF or JPG maps without an open route-line feed; the national D1-D8 routes from the Ministry of the Sea, Transport and Infrastructure and HAK/EuroVelo are long-distance road cycling routes with no open licence; the DGU geoportal and GeoHrvatska hold reference, boundary and topographic layers without an MTB trail layer; community GPX on Trailforks, Wikiloc and Komoot is not official and HDX layers are OSM roads only; the parent `croatia` record holds 226 map-only trails and 0 official trails and is not changed; OSM map-only candidates for these counties stay map-only unless the overlap filter matches a parent or existing record at the same name and point",
    sourceType:
      "The cikloturizam.gov.hr geoportal holds general national/county/local/EuroVelo cycling corridors without an MTB layer or open licence; data.gov.hr open datasets hold urban and infrastructure data without route geometry; Učka MTB GPX states all rights reserved; Istria Bike GPX has no stated open licence; park pages give text/PDF/JPG maps without an open route-line feed; national D1-D8 and EuroVelo routes are road routes without an open licence; DGU, Hrvatske šume and county portals hold no MTB route layer found; community GPX sites are not official; HDX layers are OSM roads; the parent croatia record holds 226 map-only trails and OSM map-only trails stay map-only unless a parent-record duplicate is found",
  },
  cz: {
    name: "Český úřad zeměměřický a katastrální (ČÚZK) ZABAGED and INSPIRE data, data.gov.cz, KČT, Prague IPR open data, regional geoportals, Lesy ČR and singletrack operators, plus OSM/HDX road datasets",
    url: "https://geoportal.cuzk.gov.cz/",
    licence: "government-work-attribution",
    licenceUrl: "https://www.cuzk.gov.cz/",
    reason:
      "no reusable official open-licensed MTB route-line feed was found for these Czech regions: ČÚZK publishes ZABAGED and INSPIRE transport data under CC BY 4.0, with cart tracks, trails, roads, cycle paths and KČT marked cycle routes as transport or touring lines, but with no MTB trail or singletrack layer and no mountain-bike designation; data.gov.cz and regional open-data portals (Prague IPR cycle infrastructure, Data JMK cyklodoprava, Středočeský kraj WMS, Plzeň city cycle network and others) hold urban cycle lanes, cycle paths and planned cycle corridors, not MTB trails; KČT marked cycle routes are road and touring corridors, not MTB singletracks; the official operator pages for Singltrek pod Smrkem, Rychlebské stezky and MTB Czech state copyright and give maps or GPX without an open reuse licence, and Singletrail Moravský Kras was already harvested into the existing `jihomoravsky` record (6 official trails) and is not republished; municipal and county tourism pages are text/PDF; community GPX on Trailforks, Wikiloc and Komoot is not official; HDX layers are OSM roads only; no Czech parent record exists; existing `jihomoravsky` (126 trails, 6 official) is not changed; OSM map-only candidates for these regions stay map-only unless the overlap filter matches an existing record at the same name and point",
    sourceType:
      "ČÚZK ZABAGED and INSPIRE data (CC BY 4.0) hold cart tracks, trails, roads, cycle paths and KČT cycle routes without an MTB trail or singletrack layer; data.gov.cz and regional portals hold urban cycle infrastructure and transport corridors; KČT routes are road/touring corridors; official singletrack operator pages state copyright and no open licence; Singletrail Moravský Kras is already in the existing jihomoravsky record; community GPX sites are not official; HDX layers are OSM roads; OSM map-only trails stay map-only unless an existing-record duplicate is found",
  },
  fi: {
    name: "Lipas national sports and outdoor-route register (University of Jyväskylä, CC-BY-4.0), Metsähallitus / Luontoon.fi, maastopyöräily route pages and OSM/HDX road datasets",
    url: "https://www.jyu.fi/fi/liikunta/yhteistyo/lipas-liikunnan-paikkatietojarjestelma/avoimet-rajapinnat-ja-ladattavat-lipas-aineistot",
    licence: "government-work-attribution",
    licenceUrl: "https://creativecommons.org/licenses/by/4.0/",
    reason:
      "the national Lipas register (type 4411 Maastopyöräilyreitit) publishes active named MTB routes with line geometry under CC BY 4.0, but its official routes are already published in the parent `finland` record (299 official trails) and are not republished for the admin-1 regions; no separate official open-licensed MTB route-line feed was found for these regions: Metsähallitus / Luontoon.fi route pages and national park mountain-bike maps are HTML/PDF, municipal cycling pages and maps are text/PDF or urban cycle routes, and community GPX on Trailforks, Wikiloc and Komoot is not official; HDX layers are OSM roads only; OSM map-only candidates for these 18 regions stay map-only unless the overlap filter matches the parent `finland` record or another existing record at the same name and point",
    sourceType:
      "The official Lipas type 4411 routes (CC BY 4.0) are already published in the parent finland record (299 official trails) and are not republished; Metsähallitus/Luontoon.fi pages are HTML/PDF, municipal maps are text/PDF or urban, community GPX sites are not official, HDX layers are OSM roads; OSM map-only trails stay map-only unless a parent-record duplicate is found",
  },
  de: {
    name: "Tourismusnetzwerk Niedersachsen / Niedersachsen Hub open data, Geodatenportal Niedersachsen (LGLN), Landesbetrieb Forst Brandenburg / Geoportal Brandenburg, TMB Tourismus-Marketing Brandenburg, Reiseland Niedersachsen, plus OSM/HDX road datasets",
    url: "https://nds.tourismusnetzwerk.info/inhalte/digitales/niedersachsen-hub/open-data-in-niedersachsen",
    licence: "government-work-attribution",
    licenceUrl: "https://www.govdata.de/",
    reason:
      "no reusable official open-licensed MTB trail route-line feed was harvested for these two German states: in Niedersachsen the Niedersachsen Hub lists open-licensed Mountainbike tours with CC0/CC BY/CC BY-SA metadata, but it is a tourism tour database rather than a trail inventory, mixes ordinary bike tours, and its bulk API export needs an individual licence key; the Geodatenportal Niedersachsen and LGLN OpenGeoData hold base, cadastral, elevation and transport layers with no MTB trail layer, and legal trails such as the Dörenberg trails and Volksbank Arena Harz routes are on operator or tourism pages without a bulk open route-line feed; in Brandenburg TMB/Reiseland Brandenburg publishes road and touring GPX routes and tour descriptions, not designated MTB singletrack lines; the Landesbetrieb Forst Brandenburg geoportal publishes forest compartments, forest maps and rescue points under DL-DE-BY 2.0 with no trail or MTB route layer, and Geoportal Brandenburg/LGB open geodata hold base and transport layers without MTB trails; the existing `niedersachsen` record (2,195 map-only trails, 0 official) and `brandenburg` record (0 trails, 0 official) are not changed; community GPX on Trailforks, Wikiloc and Komoot is not official; HDX layers are OSM roads only; OSM map-only candidates for these states stay map-only unless the overlap filter matches an existing record at the same name and point",
    sourceType:
      "The Niedersachsen Hub is a tourism tour database with open-licensed bike tours, not a trail inventory, mixes ordinary bike tours and needs a licence key for bulk API export; Niedersachsen and Brandenburg state geoportals hold base, forest, cadastral and transport layers with no MTB trail layer; Brandenburg TMB GPX routes are road/touring routes; community GPX sites are not official; HDX layers are OSM roads; existing niedersachsen and brandenburg records are not changed; OSM map-only trails stay map-only unless an existing-record duplicate is found",
  },
  gr: {
    name: "data.gov.gr, geodata.gov.gr, Greek regions and municipalities, Ministry of Environment and Energy, plus OSM/HDX road datasets",
    url: "https://data.gov.gr/",
    licence: "government-work-attribution",
    licenceUrl: "https://geodata.gov.gr/",
    reason:
      "no reusable official open-licensed MTB route-line feed was found for these six Greek regions: data.gov.gr holds municipal bike-share stations and bike parking, electric-bike charging points and urban cycle-lane data (Thessaloniki city cycle lanes and municipal web maps) under open licences, none of them MTB trails; geodata.gov.gr holds administrative boundaries, settlements, railway and road network layers under CC BY 3.0/4.0 with no MTB trail or mountain-bike route line layer; dataset searches for cycling and trail terms found only point-level urban cycling and bike-share layers and national/regional boundary and cadastral data, with no MTB route lines for Thessalia, Ipeiros, Dytiki Makedonia, Kentriki Makedonia, Anatoliki Makedonia kai Thraki or Ayion Oros; regional and municipal tourism pages describe hiking and MTB routes as text or PDF maps with no open route-line feed; hiking trail sites (katatopisi.gr, anevenontas.gr, hellaspath.gr) and community GPX on Trailforks, Wikiloc and Komoot are not official; Ayion Oros has no open geodata portal; the parent `greece` record holds 5 official Penteli trails (Attica) and 34 map-only trails and is not changed; OSM map-only candidates for these six regions stay map-only unless the overlap filter matches a parent or existing record at the same name and point",
    sourceType:
      "data.gov.gr holds municipal bike-share, bike parking, e-bike charging and urban cycle-lane data, not MTB trails; geodata.gov.gr holds boundaries, settlements and road/rail layers without an MTB trail layer; dataset searches found no MTB route lines for these regions; regional/municipal pages are text or PDF maps; hiking and community GPX sites are not official; Ayion Oros has no open geodata portal; the parent greece record is not changed; OSM map-only trails stay map-only unless a parent-record duplicate is found",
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
