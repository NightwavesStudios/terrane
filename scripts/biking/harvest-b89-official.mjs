#!/usr/bin/env node
/**
 * Official-first checks for the eighty-ninth queue batch: 29 more Algeria
 * provinces (completing the 48 wilayas in the queue) and Surin in Thailand
 * (first Thailand region).
 *
 * Algeria: unchanged from batch 88 — tourism directorate circuit pages and
 * Direction Générale des Forêts park pages describe scenic or hiking
 * itineraries only; the Office National du Tourisme (ont.dz) publishes
 * destination pages with no cycling route geometry or GPX; data.gov.dz and
 * opendata.gov.dz did not respond; the Ministry of Tourism site did not
 * respond and algerietourisme.com returned 403; OSM/HDX road layers hold
 * general roads only.
 *
 * Thailand: the earlier official check found no official MTB route-line feed:
 * Department of National Parks (dnp.go.th) park pages list attractions without
 * trail lines; the open bike-lane dataset covers Bangkok street lanes only;
 * Tourism Authority of Thailand pages (tourismthailand.org) returned 403 and
 * TAT News (tatnews.org) publishes travel articles in text; the Ministry of
 * Tourism and Sports (mots.go.th) publishes policy and news pages with no
 * route geometry or GPX; the national open data portal data.go.th returned
 * 403; OSM/HDX road layers hold general roads only.
 */
import { readFileSync, readdirSync, writeFileSync, existsSync } from "node:fs";
import path from "node:path";

const DATE = "2026-12-21";
const queue = JSON.parse(readFileSync("data/biking/crawl/queue.json", "utf8"));
const sources = JSON.parse(readFileSync("data/biking/sources.json", "utf8"));
const access = JSON.parse(readFileSync("data/biking/crawl/access.json", "utf8"));
const ledger = JSON.parse(readFileSync("data/biking/crawl/ledger.json", "utf8"));
const regionMeta = new Map(queue.regions.map((r) => [r.id, r]));

const REGIONS = [
  "dz-tipaza",
  "dz-chlef",
  "dz-mostaganem",
  "dz-oran",
  "dz-ain-temouchent",
  "dz-setif",
  "dz-bordj-bou-arreridj",
  "dz-bouira",
  "dz-blida",
  "dz-tissemsilt",
  "dz-ain-defla",
  "dz-relizane",
  "dz-el-bayadh",
  "dz-saida",
  "dz-sidi-bel-abbes",
  "dz-mascara",
  "dz-ghardaia",
  "dz-laghouat",
  "dz-medea",
  "dz-tiaret",
  "dz-m-sila",
  "dz-batna",
  "dz-khenchela",
  "dz-guelma",
  "dz-constantine",
  "dz-mila",
  "dz-oum-el-bouaghi",
  "dz-biskra",
  "dz-djelfa",
  "th-surin",
];

const CHECKS_BY_PREFIX = {
  dz: {
    name: "Office National du Tourisme (ont.dz), Direction Générale des Forêts park pages, Algeria open data portals and OSM/HDX road datasets",
    url: "https://data.humdata.org/dataset/hotosm_dza_roads",
    licence: "open-database-licence",
    licenceUrl: "https://data.humdata.org/dataset/hotosm_dza_roads",
    reason:
      "no reusable MTB route-line feed: the earlier official check found no official MTB trail inventory — tourism directorate circuit pages and Direction Générale des Forêts park pages describe scenic or hiking itineraries only; the Office National du Tourisme (ont.dz) publishes destination pages in Arabic and French with no cycling route geometry or GPX; data.gov.dz and opendata.gov.dz did not respond; the Ministry of Tourism site did not respond and algerietourisme.com returned 403; OSM/HDX road layers hold general roads only; private and community trail sites with GPX are not official",
    sourceType:
      "Tourism directorate circuit pages and Direction Générale des Forêts park pages describe scenic or hiking itineraries only, with no named MTB trail lines or dataset; the Office National du Tourisme (ont.dz) publishes Arabic and French destination pages with no cycling route geometry, GPX or KML; the national open data portals data.gov.dz and opendata.gov.dz did not respond; the Ministry of Tourism site did not respond and algerietourisme.com returned 403; OSM/HDX road layers hold general roads with no trail or cycling route layer; private and community trail sites such as Trailforks, Wikiloc and Komoot are not official",
  },
  th: {
    name: "Thailand Department of National Parks (dnp.go.th), Ministry of Tourism and Sports (mots.go.th), TAT and OSM/HDX road datasets",
    url: "https://data.humdata.org/dataset/hotosm_tha_roads",
    licence: "open-database-licence",
    licenceUrl: "https://data.humdata.org/dataset/hotosm_tha_roads",
    reason:
      "no reusable MTB route-line feed: the earlier official check found that Department of National Parks (dnp.go.th) park pages list attractions without trail lines; the open bike-lane dataset covers Bangkok street lanes only; Tourism Authority of Thailand pages (tourismthailand.org) returned 403 and TAT News (tatnews.org) publishes travel articles in text; the Ministry of Tourism and Sports (mots.go.th) publishes policy and news pages with no route geometry or GPX; the national open data portal data.go.th returned 403; OSM/HDX road layers hold general roads only; private and community trail sites with GPX are not official",
    sourceType:
      "Department of National Parks (dnp.go.th) park pages list attractions without trail lines or route files; the open bike-lane dataset covers Bangkok street lanes only, not mountain-bike trails; Tourism Authority of Thailand pages (tourismthailand.org) returned 403 and TAT News (tatnews.org) publishes travel articles in text; the Ministry of Tourism and Sports (mots.go.th) publishes policy and news pages with no route geometry, GPX or KML; the national open data portal data.go.th returned 403; OSM/HDX road layers hold general roads with no trail or cycling route layer; private and community trail sites such as Trailforks, Wikiloc and Komoot are not official",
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
