#!/usr/bin/env node
/**
 * Official-first checks for the twenty-first queue batch: the next 25 admin-1
 * regions in queue order: 22 Cabo Verde municipalities (completes Cabo Verde)
 * and 3 New Caledonia provinces (completes New Caledonia).
 *
 * Cabo Verde: no reusable open MTB route-line feed. Turismo de Cabo Verde
 * (ITCV) publishes narrative hiking lists with all rights reserved and its
 * Santo Antão trails are login-gated on Wikiloc; the Santiago/Fogo/São Nicolau
 * trail projects publish PDF cards and signage without an official
 * line-geometry release; INGT IDE-CV has no trail or BTT dataset, its
 * catalogue licences are blank or non-commercial, and the only route-like
 * layer is an unlicensed municipal PDM polyline (Rede Caminho Turístico);
 * INGT metadata searches for trilho and BTT return zero records; no national
 * open data portal is live; SOSTURMAC publishes three MTB route cards as PDF
 * maps under non-commercial reuse; protected-area plans and municipal tourism
 * pages publish no geometry.
 *
 * New Caledonia: no reusable open MTB route-line feed. Province Sud's Pistes
 * VTT dataset covers three provincial sites and is downloadable, but its
 * metadata gives no licence and the Province's legal notice reserves
 * reproduction rights including downloadable documents; Nouvelle-Calédonie
 * Tourisme and Sud Tourisme offer per-route GPX under legal notices that
 * forbid reuse without written permission; Domaine de Déva maps are JPG/PDF
 * only; Province Nord publishes no VTT routes; data.gouv.nc's Licence Ouverte
 * 2.0 trail is the hiking GR Province Nord and its SERAIL VTT records are
 * points only; Géorep has no VTT layer and uses non-commercial CC BY-NC-SA;
 * the Loyalty Islands trail programme is hiking-only; Nouméa Data has zero
 * VTT datasets.
 *
 * Each region records its check and keeps OpenStreetMap map-only fill where
 * present; the overlap filter keeps existing country and admin-1 records
 * unchanged.
 */
import { readFileSync, readdirSync, writeFileSync, existsSync } from "node:fs";
import path from "node:path";

const DATE = "2026-12-17";
const queue = JSON.parse(readFileSync("data/biking/crawl/queue.json", "utf8"));
const sources = JSON.parse(readFileSync("data/biking/sources.json", "utf8"));
const access = JSON.parse(readFileSync("data/biking/crawl/access.json", "utf8"));
const ledger = JSON.parse(readFileSync("data/biking/crawl/ledger.json", "utf8"));
const regionMeta = new Map(queue.regions.map((r) => [r.id, r]));

const REGIONS = [
  "cv-brava",
  "cv-santa-catarina-do-fogo",
  "cv-mosteiros",
  "cv-sao-filipe",
  "cv-tarrafal",
  "cv-santa-catarina",
  "cv-ribeira-grande-de-santiago",
  "cv-praia",
  "cv-sao-domingos",
  "cv-santa-cruz",
  "cv-sao-miguel",
  "cv-maio",
  "cv-boa-vista",
  "cv-ribeira-brava",
  "cv-tarrafal-de-sao-nicolau",
  "cv-sal",
  "cv-sao-vicente",
  "cv-ribeira-grande",
  "cv-porto-novo",
  "cv-paul",
  "cv-sao-salvador-do-mundo",
  "cv-sao-lourenco-dos-orgaos",
  "nc-nord",
  "nc-sud-new-caledonia",
  "nc-iles-loyaute",
];

const CV_CHECK = {
  name: "Turismo de Cabo Verde (ITCV) / INGT IDE-CV geoportal / INGT metadata catalogue / Lizmap / SOSTURMAC / protected areas (MAA-DNA, BIO-TUR) / municipal tourism / no national open data portal",
  url: "https://idecv.gov.cv/",
  sourceType:
    "Turismo de Cabo Verde publishes narrative hiking lists with all rights reserved and its Santo Antão trails are login-gated on Wikiloc; the Santiago/Fogo/São Nicolau trail projects publish PDF cards and signage without an official line-geometry release; INGT IDE-CV has no trail or BTT dataset, its catalogue licences are blank or non-commercial, and the only route-like layer is an unlicensed municipal PDM polyline (Rede Caminho Turístico); INGT metadata searches for trilho and BTT return zero records; no national open data portal is live; SOSTURMAC publishes three MTB route cards as PDF maps under non-commercial reuse; protected-area plans and municipal tourism pages publish no geometry",
  reason:
    "no reusable MTB route-line feed: ITCV has no downloadable geometry and all rights reserved, its trails are login-gated on Wikiloc, INGT has no trail/BTT dataset and blank or non-commercial licences, no open data portal is live, SOSTURMAC route cards are PDFs under non-commercial reuse, and the only route-like layer is an unlicensed municipal PDM polyline",
};
const NC_CHECK = {
  name: "Province Sud Pistes VTT / Nouvelle-Calédonie Tourisme / Sud Tourisme / Domaine de Déva / Province Nord / data.gouv.nc / Géorep-DITTT / Province des Îles Loyauté / Nouméa Data",
  url: "https://www.province-sud.nc/open/metadonnees/8a8186dd9816d2da019c8d998c9b00b0",
  sourceType:
    "Province Sud's Pistes VTT dataset covers three provincial sites and is downloadable, but its metadata gives no licence and the Province's legal notice reserves reproduction rights including downloadable documents; Nouvelle-Calédonie Tourisme and Sud Tourisme offer per-route GPX under legal notices that forbid reuse without written permission; Domaine de Déva maps are JPG/PDF only; Province Nord publishes no VTT routes; data.gouv.nc's Licence Ouverte 2.0 trail is the hiking GR Province Nord and its SERAIL VTT records are points only; Géorep has no VTT layer and uses non-commercial CC BY-NC-SA; the Loyalty Islands trail programme is hiking-only; Nouméa Data has zero VTT datasets",
  reason:
    "no reusable MTB route-line feed: Province Sud Pistes VTT has no licence and reserves reproduction rights, tourism boards' GPX forbid reuse, Déva publishes maps only, Province Nord has no VTT routes, data.gouv.nc has only a hiking GR and point records, Géorep's licence is non-commercial, and the Loyalty Islands and Nouméa publish no MTB line data",
};
const CHECKS = {};
for (const id of REGIONS) {
  const base = id.startsWith("cv-") ? CV_CHECK : NC_CHECK;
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
