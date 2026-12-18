#!/usr/bin/env node
/**
 * Official-first checks for the thirty-fifth queue batch: the next 25 admin-1
 * regions in queue order: all 11 Panama provinces and comarcas and 14 Liberia
 * counties.
 *
 * Panama: no reusable MTB route-line feed. ATP's 1000 km of trails programme
 * and Ruta de la Caldera are news and project descriptions with printed map and
 * sign deliverables, no published trail inventory or reuse licence; the
 * national datosabiertos.gob.pa portal declares CC0 or CC BY 4.0 per dataset
 * but returns zero results for sendero, ciclismo and vector geodata;
 * MiAmbiente SINIA geoportal services cover boundaries, hydrology, soils, fire
 * and land cover with a Red Vial of roads and rail only, its open hub has 8
 * datasets under no licence and all rights reserved, and its senderos download
 * is a 7 MB map product without vector format; IGNTG's data hub is
 * credential-gated with base cartography and PDF topographic sheets; GEOMUPA
 * covers Panama District zoning and trees without trails; STRI publishes CC
 * BY-SA hiking and research trail lines in Panama and Panama Oeste only, none
 * in the eleven regions and none MTB routes.
 *
 * Liberia: no reusable MTB route-line feed. the Liberia National Tourism
 * Authority and Unforgettable Liberia describe destinations and a Gola Forest
 * loop in prose with Google Maps links and no route files or licence; LISGIS
 * publishes a CC BY 4.0 open licence and county, district and clan boundaries
 * plus facility points, but its transport domain has only statistical
 * indicators and no road or trail layer; the Liberia Forest Atlas is CC BY 4.0
 * with forest concessions, protected areas and tree cover, not trails;
 * LrOneMap is a private access-code platform whose roads are OSM-derived; the
 * Liberia Infrastructure Data Portal is a private company with facility points
 * and Ramsar polygons; no public Liberia Land Authority or EPA route download
 * or national open-data portal exists; Sapo and East Nimba assessments describe
 * no developed trail circuits.
 *
 * Each region records its check and keeps OpenStreetMap map-only fill where
 * present; the overlap filter keeps existing country and admin-1 records
 * unchanged.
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
  "pa-bocas-del-toro",
  "pa-chiriqui",
  "pa-kuna-yala",
  "pa-embera",
  "pa-darien",
  "pa-cocle",
  "pa-veraguas",
  "pa-colon",
  "pa-ngobe-bugle",
  "pa-los-santos",
  "pa-herrera",
  "lr-grand-cape-mount",
  "lr-gbapolu",
  "lr-lofa",
  "lr-nimba",
  "lr-grand-gedeh",
  "lr-river-gee",
  "lr-maryland-liberia",
  "lr-bong",
  "lr-bomi",
  "lr-montserrado",
  "lr-margibi",
  "lr-grand-bassa",
  "lr-river-cess",
  "lr-sinoe",
];

const PA_CHECK = {
  name: "Panama Tourism Authority (ATP) / MiAmbiente SINIA / datosabiertos.gob.pa / IGNTG / GEOMUPA / STRI",
  url: "https://www.atp.gob.pa/atp-en-alianza-con-mi-ambiente-lanza-proyecto-1000-kms-de-senderos",
  sourceType:
    "ATP's 1000 km of trails programme and Ruta de la Caldera are news and project descriptions with printed map and sign deliverables, no published trail inventory or reuse licence; the national datosabiertos.gob.pa portal declares CC0 or CC BY 4.0 per dataset but returns zero results for sendero, ciclismo and vector geodata; MiAmbiente SINIA geoportal services cover boundaries, hydrology, soils, fire and land cover with a Red Vial of roads and rail only, its open hub has 8 datasets under no licence and all rights reserved, and its senderos download is a 7 MB map product without vector format; IGNTG's data hub is credential-gated with base cartography and PDF topographic sheets; GEOMUPA covers Panama District zoning and trees without trails; STRI publishes CC BY-SA hiking and research trail lines in Panama and Panama Oeste only, none in the eleven regions and none MTB routes",
  reason:
    "no reusable MTB route-line feed: ATP has news and printed maps only, the open-data portal has no geodata, MiAmbiente and IGNTG layers are boundaries, roads, hydrology or PDF sheets without trail vectors, GEOMUPA has no trails, and STRI hiking trails are outside these regions",
};
const LR_CHECK = {
  name: "Liberia National Tourism Authority / LISGIS / Liberia Forest Atlas / LrOneMap / Liberia Infrastructure Data Portal / Liberia Land Authority / EPA",
  url: "https://lisgis.gov.lr/open-data-license",
  sourceType:
    "the Liberia National Tourism Authority and Unforgettable Liberia describe destinations and a Gola Forest loop in prose with Google Maps links and no route files or licence; LISGIS publishes a CC BY 4.0 open licence and county, district and clan boundaries plus facility points, but its transport domain has only statistical indicators and no road or trail layer; the Liberia Forest Atlas is CC BY 4.0 with forest concessions, protected areas and tree cover, not trails; LrOneMap is a private access-code platform whose roads are OSM-derived; the Liberia Infrastructure Data Portal is a private company with facility points and Ramsar polygons; no public Liberia Land Authority or EPA route download or national open-data portal exists; Sapo and East Nimba assessments describe no developed trail circuits",
  reason:
    "no reusable MTB route-line feed: LNTA has prose only, LISGIS has an open licence but boundaries and statistics only, the Forest Atlas has forest and protected-area layers, LrOneMap is private and OSM-derived, the infrastructure portal is private, and no national open-data portal exists",
};
const CHECKS = {};
for (const id of REGIONS) {
  const base = id.startsWith("pa-") ? PA_CHECK : LR_CHECK;
  CHECKS[id] = { ...base, sourceId: `${id}-official-check` };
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
