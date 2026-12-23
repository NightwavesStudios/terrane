#!/usr/bin/env node
/**
 * Official-first checks for the hundred-and-thirty-fifth queue batch: the next 45 queued regions
 * in order, starting at co-vaupes — the remaining 29 Colombia departments and 16 Croatia counties.
 *
 * No reusable official open-licensed MTB route-line feed was found for these regions.
 * Colombia: the PNNC open-data hub (CC BY-SA 4.0) has no trail layer; the PNNC Ciclomontañismo
 * page lists two parks with no route geometry; datos.gov.co and ICDE hold urban cycling
 * infrastructure and Bogotá walking interpretation trails (CC BY 4.0), not MTB trails; RAP-E's
 * Biciregión GPX routes are rural biciturismo road routes and the RAP-E security policy forbids
 * copying and redistribution without written authorization. Croatia: the national cikloturizam
 * geoportal classifies general cycling corridors without an MTB layer or open licence; data.gov.hr
 * open datasets hold Zagreb urban bike paths and Podravina/Prigorje cycling infrastructure tables
 * without route geometry; Učka Nature Park publishes 8 MTB routes with GPX but states all rights
 * reserved; Istria Bike GPX routes have no open licence; national D1-D8 routes are road routes.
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
  "co-vaupes",
  "co-amazonas-colombia",
  "co-la-guajira",
  "co-cesar",
  "co-norte-de-santander",
  "co-arauca",
  "co-boyaca",
  "co-vichada",
  "co-cauca",
  "co-valle-del-cauca",
  "co-antioquia",
  "co-cordoba-colombia",
  "co-sucre-colombia",
  "co-bolivar-colombia",
  "co-atlantico",
  "co-magdalena",
  "co-san-andres-y-providencia",
  "co-caqueta",
  "co-huila-colombia",
  "co-guaviare",
  "co-caldas",
  "co-casanare",
  "co-meta",
  "co-bogota",
  "co-santander",
  "co-tolima",
  "co-quindio",
  "co-cundinamarca",
  "co-risaralda",
  "hr-medimurska",
  "hr-viroviticko-podravska",
  "hr-koprivnicko-krizevacka",
  "hr-osjecko-baranjska",
  "hr-istarska",
  "hr-dubrovacko-neretvanska",
  "hr-sisacko-moslavacka",
  "hr-brodsko-posavska",
  "hr-karlovacka",
  "hr-zadarska",
  "hr-vukovarsko-srijemska",
  "hr-splitsko-dalmatinska",
  "hr-varazdinska",
  "hr-krapinsko-zagorska",
  "hr-zagrebacka",
  "hr-primorsko-goranska",
];

const CHECKS_BY_PREFIX = {
  co: {
    name: "Parques Nacionales Naturales de Colombia open data hub (CC BY-SA 4.0), ICDE, datos.gov.co, RAP-E Región Central Biciregión, FONTUR, departmental and municipal open data portals and OSM/HDX road datasets",
    url: "https://portaldatosabiertos-pnnc.hub.arcgis.com/",
    licence: "government-work-attribution",
    licenceUrl: "https://www.gov.co/",
    reason:
      "no reusable official MTB route-line feed with a stated open licence was found for these Colombia departments: the Parques Nacionales Naturales de Colombia open data hub (CC BY-SA 4.0) publishes categories for RUNAP, zonificación, coberturas de la tierra, límites and applications with no trail or ciclomontañismo route layer; the PNNC Ciclomontañismo page lists Área Natural Única Los Estoraques (Norte de Santander) and Parque Nacional Natural Chingaza (Cundinamarca/Meta) as parks with that activity, but gives no route geometry and the PNNC portal has no trail layer; datos.gov.co and ICDE were searched (ciclomontañismo, MTB, senderos, bicicleta, ciclorruta) and hold urban ciclorrutas (Bogotá, Medellín, Pereira), park sports tracks and walking interpretation trails such as Bogotá's Sendero de Interpretación Ambiental GeoJSON (CC BY 4.0), none of which are MTB trails; the Pista Recreativa y Deportiva en Parque dataset is sports tracks in parks; RAP-E Región Central's Biciregión publishes GPX and KMZ routes for biciturismo on secondary and tertiary unpaved roads connecting towns (for example BioMetrópolis 31 km, Caminos de Arcilla 63 km, Colibrí 60 km, Zaquenzipa 52.7 km, Cañón del Combeima 28 km) with an MTB riding option, but these are rural road touring routes, not MTB trails, and the RAP-E Política de Seguridad states that no content may be copied, reproduced, published or distributed without prior written authorization, so there is no open reuse licence; the Alcaldía de Corrales (Boyacá) MTB track page gives text (3.43 km) with no GPX or KML; departmental portals checked (Antioquia, Cundinamarca, Tolima/CORTOLIMA, Risaralda/Pereira and others) hold environmental, cadastral or urban cycling layers with no MTB trail route geometry; community GPX on Trailforks, Wikiloc and Komoot is not official; HDX layers are OSM roads only; the parent `colombia` record holds 83 map-only trails and 0 official trails; OSM map-only candidates for these departments stay map-only unless the overlap filter matches a parent record at the same name and point",
    sourceType:
      "The PNNC open data hub (CC BY-SA 4.0) has no trail or MTB route layer; the PNNC Ciclomontañismo page lists two parks without geometry; datos.gov.co and ICDE hold urban cycle routes, park sports tracks and Bogotá walking interpretation trails, not MTB trails; RAP-E Biciregión GPX routes are rural road biciturismo routes and the RAP-E security policy forbids copying and redistribution without written authorization; the Corrales MTB page is text only; departmental portals hold no MTB route layer found; community GPX sites are not official; HDX layers are OSM roads; the parent colombia record holds 83 map-only trails and OSM map-only trails stay map-only unless a parent-record duplicate is found",
  },
  hr: {
    name: "Ministarstvo turizma i sporta (cikloturizam.gov.hr), data.gov.hr, Državna geodetska uprava (geoportal.dgu.hr), Hrvatske šume, Hrvatske ceste, national cycling coordinator (cikloturizam.hr), county tourist boards and OSM/HDX road datasets",
    url: "https://cikloturizam.gov.hr/",
    licence: "government-work-attribution",
    licenceUrl: "https://data.gov.hr/",
    reason:
      "no reusable official open-licensed MTB route-line feed was found for these Croatia counties: the Ministry of Tourism and Sport cycling geoportal cikloturizam.gov.hr holds 339 cycling routes with a manual Shapefile export, but its route types are national, EuroVelo, international, county, local, link and no-mark general cycling corridors, with no MTB trail layer or designation, and no open reuse licence is stated; the data.gov.hr open-licence (Otvorena dozvola) datasets found under bicikl/mtb/staza/cikloturizam are Zagreb city bike-path GeoJSON (urban cycle network in the City of Zagreb), a Vukovar bike-path and taxi-stand register XLS, and Podravina i Prigorje cycling infrastructure XLSX plus a PDF map with no route geometry, none of which are MTB trails; Učka Nature Park (Istarska and Primorsko-Goranska counties) publishes 8 marked MTB routes (180 km total) with GPX and some KML downloads on pp-ucka.hr, but the park website states all rights reserved and gives no open reuse licence; Istria Bike (Istarska county tourist board) publishes GPX tracks for official county cycling trails, but the site states no open licence and the trails mix asphalt roads, macadam roads and trekking routes, not MTB singletracks alone; the national D1-D8 routes from the Ministry of the Sea, Transport and Infrastructure and HAK/EuroVelo are long-distance road cycling routes, mostly over 60 km, with no open licence; the DGU geoportal and GeoHrvatska hold reference, boundary and topographic layers with no MTB trail layer; Hrvatske šume publishes no open MTB route dataset found; county and municipal portals found publish road or urban cycling routes without an open licence; community GPX on Trailforks, Wikiloc and Komoot is not official; HDX layers are OSM roads only; the parent `croatia` record holds 226 map-only trails and 0 official trails; OSM map-only candidates for these counties stay map-only unless the overlap filter matches a parent record at the same name and point",
    sourceType:
      "The cikloturizam.gov.hr geoportal holds general national/county/local/EuroVelo cycling corridors without an MTB layer or open licence; data.gov.hr open-licence datasets hold Zagreb urban bike paths and infrastructure tables without route geometry; Učka Nature Park MTB GPX states all rights reserved; Istria Bike GPX has no stated open licence and mixes road, macadam and trekking trails; national D1-D8 and EuroVelo routes are road routes without an open licence; DGU, Hrvatske šume and county portals hold no MTB route layer found; community GPX sites are not official; HDX layers are OSM roads; the parent croatia record holds 226 map-only trails and OSM map-only trails stay map-only unless a parent-record duplicate is found",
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
