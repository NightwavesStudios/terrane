#!/usr/bin/env node
/**
 * Widen the biking crawl queue with the next layer below the country level.
 *
 * Source: Natural Earth 10m Admin 1 – States, Provinces (public domain)
 * https://www.naturalearthdata.com/about/terms-of-use/
 * Downloaded GeoJSON:
 * https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_10m_admin_1_states_provinces.geojson
 *
 * Every country that still had only one level-country entry gets its admin-1
 * areas appended as level-admin1 entries, using the same Geofabrik extract as
 * the country entry and bboxes computed from the Natural Earth geometry.
 * Countries that already have state or reviewed local area entries are left
 * unchanged. The script is idempotent: existing ids are never added twice.
 *
 * Usage: node scripts/biking/widen-queue-admin1.mjs [--dry-run]
 */
import { readFileSync, writeFileSync, existsSync } from "node:fs";

const DATE = "2026-12-17";
const NE_FILE = "/tmp/batch9_feeds/ne_admin1.geojson";
const DRY = process.argv.includes("--dry-run");
const QUEUE_FILE = "data/biking/crawl/queue.json";
const LEDGER_FILE = "data/biking/crawl/ledger.json";

if (!existsSync(NE_FILE)) throw new Error(`missing Natural Earth admin1 file: ${NE_FILE}`);
const queue = JSON.parse(readFileSync(QUEUE_FILE, "utf8"));
const ledger = JSON.parse(readFileSync(LEDGER_FILE, "utf8"));
const ne = JSON.parse(readFileSync(NE_FILE, "utf8"));

function nameKey(s) {
  return String(s ?? "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}
function slugify(s) {
  return (
    String(s)
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 70) || "area"
  );
}
function pointsOf(geom) {
  const out = [];
  const walk = (x) => {
    if (!Array.isArray(x) || !x.length) return;
    if (typeof x[0] === "number") {
      if (x.length >= 2 && Number.isFinite(x[0]) && Number.isFinite(x[1])) out.push([x[0], x[1]]);
    } else {
      for (const y of x) walk(y);
    }
  };
  walk(geom?.coordinates);
  return out;
}
function bboxOf(points) {
  let s = Infinity, w = Infinity, n = -Infinity, e = -Infinity;
  for (const [lon, lat] of points) {
    if (lon < w) w = lon;
    if (lon > e) e = lon;
    if (lat < s) s = lat;
    if (lat > n) n = lat;
  }
  const r = (x) => Number(x.toFixed(5));
  return [r(s), r(w), r(n), r(e)];
}

const byCountry = new Map();
for (const r of queue.regions) {
  if (!byCountry.has(r.country)) {
    byCountry.set(r.country, { code: r.countryCode, levels: new Set(), entries: [] });
  }
  const c = byCountry.get(r.country);
  c.levels.add(r.level);
  c.entries.push(r);
}
const onlyCountry = [...byCountry.entries()].filter(
  ([, v]) => v.levels.has("country") && !v.levels.has("state") && !v.levels.has("area") && !v.levels.has("admin1"),
);

const byIso = new Map();
const byAdmin = new Map();
for (const f of ne.features ?? []) {
  const p = f.properties ?? {};
  const iso = p.iso_a2;
  if (iso && iso !== "-99") {
    if (!byIso.has(iso)) byIso.set(iso, []);
    byIso.get(iso).push(f);
  }
  const adm = p.admin;
  if (adm) {
    if (!byAdmin.has(adm)) byAdmin.set(adm, []);
    byAdmin.get(adm).push(f);
  }
}

const existingIds = new Set(queue.regions.map((r) => r.id));
const usedNames = new Set(queue.regions.map((r) => nameKey(r.region)));
const newEntries = [];
const skipped = [];
const splitFeatures = [];
const zeroAdded = [];

for (const [country, info] of onlyCountry) {
  const countryEntry = info.entries.find((e) => e.level === "country");
  const code = info.code;
  const feats = byIso.get(code) ?? byAdmin.get(country) ?? [];
  if (!feats.length) {
    skipped.push({ country, code, reason: "no Natural Earth admin1 row for this country" });
    continue;
  }
  let added = 0;
  for (const f of feats) {
    const p = f.properties ?? {};
    const rawName = String(p.name || p.name_en || "").replace(/\s+/g, " ").trim();
    if (!rawName) {
      skipped.push({ country, code, reason: "unnamed Natural Earth admin1 feature" });
      continue;
    }
    if (nameKey(rawName) === nameKey(country) || nameKey(rawName) === nameKey(countryEntry.region)) {
      skipped.push({ country, code, name: rawName, reason: "admin1 name equals the country name" });
      continue;
    }
    const pts = pointsOf(f.geometry);
    if (pts.length < 1) {
      skipped.push({ country, code, name: rawName, reason: "admin1 geometry has no coordinates" });
      continue;
    }
    const lons = pts.map((p) => p[0]);
    const lonSpread = Math.max(...lons) - Math.min(...lons);
    let parts;
    if (lonSpread > 180) {
      const westPts = pts.filter((p) => p[0] < 0);
      const eastPts = pts.filter((p) => p[0] >= 0);
      parts = [];
      if (westPts.length) parts.push({ suffix: "west", name: `${rawName} (west)`, bbox: bboxOf(westPts) });
      if (eastPts.length) parts.push({ suffix: "east", name: `${rawName} (east)`, bbox: bboxOf(eastPts) });
      splitFeatures.push({ country, name: rawName, parts: parts.map((x) => `${x.name} ${x.bbox.join(",")}`) });
    } else {
      parts = [{ suffix: "", name: rawName, bbox: bboxOf(pts) }];
    }
    for (const part of parts) {
      const b = part.bbox;
      if (
        !(b[0] >= -90 && b[2] <= 90 && b[1] >= -180 && b[3] <= 180) ||
        b[0] > b[2] ||
        b[1] > b[3]
      ) {
        skipped.push({ country, code, name: part.name, reason: "invalid admin1 bbox" });
        continue;
      }
      let name = part.name;
      let candidate = name;
      let n = 0;
      while (usedNames.has(nameKey(candidate))) {
        n += 1;
        candidate = n === 1 ? `${name} (${country})` : `${name} (${country} ${n})`;
      }
      name = candidate;
      usedNames.add(nameKey(name));
      const base = slugify(name);
      let id = `${String(code).toLowerCase()}-${base}${part.suffix && !base.includes(part.suffix) ? `-${part.suffix}` : ""}`;
      let k = 1;
      while (existingIds.has(id)) {
        k += 1;
        id = `${String(code).toLowerCase()}-${base}-${k}`;
      }
      existingIds.add(id);
      newEntries.push({
        id,
        region: name,
        country,
        countryCode: code,
        level: "admin1",
        extract: countryEntry.extract,
        bbox: b,
      });
      added += 1;
    }
  }
  if (!added) zeroAdded.push({ country, code, reason: feats.length ? "only country-level Natural Earth admin1 row(s)" : "no Natural Earth admin1 row" });
}

console.log(`country-only entries studied: ${onlyCountry.length}`);
console.log(`new admin1 entries: ${newEntries.length}`);
console.log(`countries with new admin1 entries: ${new Set(newEntries.map((e) => e.country)).size}`);
console.log(`countries with no subnational admin1 rows: ${zeroAdded.length}`);
console.log(JSON.stringify(zeroAdded));
console.log(`split at the antimeridian: ${splitFeatures.length} features`);
for (const s of splitFeatures) console.log(`  ${s.country} / ${s.name}: ${s.parts.join(" | ")}`);
console.log(`skipped admin1 rows: ${skipped.length}`);
for (const s of skipped.slice(0, 10)) console.log(" ", s);

if (!DRY) {
  const existingQueueIds = new Set(queue.regions.map((r) => r.id));
  const additions = newEntries.filter((e) => !existingQueueIds.has(e.id));
  queue.regions.push(...additions);
  queue.updated = DATE;
  const widenNote =
    `Next layer added ${DATE}: ${additions.length} admin-1 areas from Natural Earth 10m Admin 1 States/Provinces (public domain, https://www.naturalearthdata.com/about/terms-of-use/) for ${new Set(additions.map((e) => e.country)).size} countries that had only a country-level entry. Countries that already had state or reviewed local area entries were left unchanged. ${zeroAdded.length} small countries and territories have only a country-level Natural Earth admin1 row or none, so they stay at country level (${zeroAdded.map((z) => z.code).join(", ")}).`;
  if (!String(queue.note).includes("Next layer added")) {
    queue.note = `${queue.note} ${widenNote}`;
  }
  queue.world ??= {};
  queue.world.levels = [...new Set([...(queue.world.levels ?? []), "admin1"])];
  queue.world.admin1 = {
    source:
      "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_10m_admin_1_states_provinces.geojson",
    licence: "public-domain",
    retrieved: DATE,
    entries: additions.length,
    countries: new Set(additions.map((e) => e.country)).size,
  };
  for (const e of additions) {
    if (!ledger.queued.some((q) => q.id === e.id)) {
      ledger.queued.push({ id: e.id, region: e.region, country: e.country });
    }
  }
  const done = ledger.done ?? [];
  const failed = ledger.failed ?? [];
  const sum = (key) => done.reduce((t, e) => t + (e[key] ?? 0), 0);
  ledger.updated = DATE;
  ledger.queue = QUEUE_FILE;
  ledger.counts = {
    regions: queue.regions.length,
    done: done.length,
    failed: failed.length,
    queued: ledger.queued.length,
    trails: sum("trails"),
    official: sum("official"),
    mapOnly: sum("mapOnly"),
    withheld: sum("withheld"),
    areas: sum("areas"),
    empty: done.filter((e) => (e.trails ?? 0) === 0).length,
  };
  writeFileSync(QUEUE_FILE, `${JSON.stringify(queue, null, 1)}\n`);
  writeFileSync(LEDGER_FILE, `${JSON.stringify(ledger, null, 1)}\n`);
  console.log("WROTE", QUEUE_FILE, "and", LEDGER_FILE, JSON.stringify(ledger.counts));
}
