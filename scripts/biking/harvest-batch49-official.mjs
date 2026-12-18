#!/usr/bin/env node
/**
 * Official-first checks for the forty-ninth queue batch: last Cuba province,
 * all 5 Rwanda provinces, first 18 Honduras departments and Ghadamis in Libya.
 *
 * Cuba: unchanged from batch 48 — MINTUR/cuba.travel describe trails by name
 * without coordinates or GPX; IDERC/GEOCUBA geoportals publish base layers,
 * not MTB trail layers; community GPX platforms are not official.
 *
 * Rwanda: RDB announced 11 cycling trails (2018) and the UCI Kigali 2025
 * cycling guidebook is a PDF with GPX files behind QR codes; the linked
 * ArcGIS story is retired and neither has an open reusable route-line feed or
 * open licence. The national geospatial portals (geodata.rw NSDI,
 * geospatial.space.gov.rw) publish land, boundary, infrastructure and
 * environmental layers but no cycling-trail layer. Community GPX and tour
 * sites are not official.
 *
 * Honduras: Secretaría de Turismo (IHT) pages list hiking routes in text
 * without coordinates or downloads; SINIT's 3,294 public layers cover base
 * cartography, physiography/natural resources, infrastructure/social
 * equipment and socioeconomic data, and its catalogue has no trail or cycling
 * layer; community GPX platforms are not official.
 *
 * Libya: the official Visit Libya tourism platform (Ministry of Tourism)
 * presents destinations and experiences in text and images without route
 * lines or GPX; no open geospatial trail layer exists; community GPX sites
 * and private tour operators are not official.
 */
import { readFileSync, readdirSync, writeFileSync, existsSync } from "node:fs";
import path from "node:path";

const DATE = "2026-12-18";
const queue = JSON.parse(readFileSync("data/biking/crawl/queue.json", "utf8"));
const sources = JSON.parse(readFileSync("data/biking/sources.json", "utf8"));
const access = JSON.parse(readFileSync("data/biking/crawl/access.json", "utf8"));
const ledger = JSON.parse(readFileSync("data/biking/crawl/ledger.json", "utf8"));
const regionMeta = new Map(queue.regions.map((r) => [r.id, r]));

const REGIONS = [
  "cu-santiago-de-cuba",
  "rw-eastern-rwanda",
  "rw-southern-rwanda",
  "rw-western-rwanda",
  "rw-northern-rwanda",
  "rw-kigali-city",
  "hn-ocotepeque",
  "hn-lempira",
  "hn-intibuca",
  "hn-la-paz-honduras",
  "hn-valle",
  "hn-olancho",
  "hn-gracias-a-dios",
  "hn-el-paraiso",
  "hn-choluteca",
  "hn-cortes",
  "hn-santa-barbara",
  "hn-copan",
  "hn-colon-honduras",
  "hn-atlantida",
  "hn-islas-de-la-bahia",
  "hn-comayagua",
  "hn-yoro",
  "hn-francisco-morazan",
  "ly-ghadamis",
];

const CHECKS_BY_PREFIX = {
  cu: {
    name: "Ministerio de Turismo de Cuba (MINTUR) / Cuba Travel / IDERC / CNAP SNAP",
    url: "https://www.cuba.travel/en/destinations/holguin/natural-attractions",
    licence: "government-work-attribution",
    licenceUrl: "https://www.cubatravel.cu/",
    reason:
      "no reusable MTB route-line feed: MINTUR and cuba.travel pages describe national-park and ecotourism trails and routes by name and visitor activities without coordinates or downloadable GPX/KML; the national spatial data infrastructure (IDERC, GEOCUBA, CNAP/SNAP) publishes topographic, cadastral, environmental and infrastructure metadata and map/WFS services but no recreational MTB trail layer; private operator articles and community GPX platforms are not official",
    sourceType:
      "Cuba Travel and MINTUR destination pages list protected-area trails and routes as names and visitor activities without coordinates, maps or GPX downloads; the national spatial data infrastructure (IDERC GeoNetwork, GEOCUBA geoportals, CNAP SNAP) publishes base, cadastral, topographic and environmental layers and map services but no trail or MTB route layer; private tour-operator guides and community GPX platforms are not official",
  },
  rw: {
    name: "Rwanda Development Board (RDB) / UCI Kigali 2025 / RLMUA NSDI / Rwanda Space Agency",
    url: "https://rdb.rw/rdb-tourism-launches-mountain-biking/",
    licence: "government-work-attribution",
    licenceUrl: "https://rdb.rw/",
    reason:
      "no reusable official MTB route-line feed: RDB announced 11 cycling trails in 2018 and the UCI Kigali 2025 cycling guidebook offers GPX files behind QR codes, but the linked ArcGIS story is retired and neither is an open reusable route-line dataset with an open licence; the national geospatial portals (geodata.rw NSDI and geospatial.space.gov.rw) publish land, boundary, infrastructure and environmental layers but no cycling-trail layer; community GPX platforms and tour sites are not official",
    sourceType:
      "RDB tourism pages describe 11 mountain-bike trails and the Congo-Nile Trail in text without coordinates or direct downloads; the UCI Kigali 2025 cycling guidebook is a PDF whose GPX files sit behind QR codes, without an open reusable route-line feed or open licence, and its linked ArcGIS story is retired; the national geospatial portals (geodata.rw NSDI and geospatial.space.gov.rw) publish land, boundary, infrastructure and environmental datasets but no cycling-trail layer; community GPX platforms and tour sites are not official",
  },
  hn: {
    name: "Secretaría de Turismo de Honduras (IHT) / SINIT Honduras",
    url: "https://www.iht.hn/es/nueve-de-las-mejores-rutas-de-senderismo-en-honduras",
    licence: "government-work-attribution",
    licenceUrl: "https://sinit.hn/",
    reason:
      "no reusable MTB route-line feed: IHT tourism pages describe hiking trails by name and length in text without coordinates or downloadable GPX/KML; SINIT's national territorial catalogue (3,294 public layers) covers base cartography, physiography and natural resources, infrastructure and social equipment, and socioeconomic data, with no trail or cycling layer; community GPX platforms are not official",
    sourceType:
      "Secretaría de Turismo de Honduras (IHT) pages describe hiking routes and visitor activities in text without coordinates, maps or GPX downloads; SINIT Honduras publishes 3,294 public layers and WMS/WFS services for base cartography, physiography and natural resources, infrastructure and social equipment, and socioeconomic data, with no trail or cycling layer; community GPX platforms are not official",
  },
  ly: {
    name: "Libya Ministry of Tourism / Visit Libya official tourism platform",
    url: "https://tidclibya2026.github.io/visitlibya/experiences.html",
    licence: "government-work-attribution",
    licenceUrl: "https://tidclibya2026.github.io/visitlibya/index.html",
    reason:
      "no reusable MTB route-line feed: the official Visit Libya tourism platform presents destinations and experiences in text and images without route lines or GPX downloads; Libya has no open geospatial trail layer; community GPX platforms and private tour operators are not official",
    sourceType:
      "Visit Libya, the official national tourism platform of the Ministry of Tourism, presents destinations and experiences in text and images without route geometry, coordinates or GPX/KML downloads; no open geospatial trail layer exists; community GPX platforms and private tour operators are not official",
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
