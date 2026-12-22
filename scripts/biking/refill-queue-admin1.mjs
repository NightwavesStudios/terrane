#!/usr/bin/env node
/**
 * Refill the biking crawl queue with the next Natural Earth 10m Admin 1 areas.
 *
 * Source: Natural Earth 10m Admin 1 - States, Provinces (public domain)
 * https://www.naturalearthdata.com/about/terms-of-use/
 * https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_10m_admin_1_states_provinces.geojson
 *
 * The first admin-1 pass (2026-12-17) covered countries that had only a
 * country-level entry. This pass adds admin-1 areas for countries that were
 * left out because they already had reviewed local areas or first-level rows,
 * and only for the countries named on the command line. Each new entry uses
 * the same Geofabrik extract as the country entry and a bbox computed from the
 * Natural Earth geometry. Names already in the queue for that country are
 * skipped, and the script is idempotent: existing ids are never added twice.
 *
 * Usage: node scripts/biking/refill-queue-admin1.mjs --countries TN,SK,KE [--dry-run]
 */
import { readFileSync, writeFileSync, existsSync } from "node:fs";

const DATE = "2026-12-22";
const NE_FILE = "/tmp/refill/ne_admin1.geojson";
const DRY = process.argv.includes("--dry-run");
const QUEUE_FILE = "data/biking/crawl/queue.json";
const args = process.argv.slice(2);
let countriesArg = "";
for (let i = 0; i < args.length; i += 1) {
  if (args[i] === "--countries") countriesArg = args[i + 1] ?? "";
  else if (args[i].startsWith("--countries=")) countriesArg = args[i].slice(12);
}
const wanted = new Set(countriesArg.split(",").map((s) => s.trim().toUpperCase()).filter(Boolean));
if (!wanted.size) throw new Error("--countries with ISO codes is required");
if (!existsSync(NE_FILE)) throw new Error(`missing Natural Earth admin1 file: ${NE_FILE}`);
const queue = JSON.parse(readFileSync(QUEUE_FILE, "utf8"));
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

const byIso = new Map();
for (const f of ne.features ?? []) {
  const p = f.properties ?? {};
  const iso = String(p.iso_a2 ?? "").toUpperCase();
  if (!iso || iso === "-99") continue;
  if (!byIso.has(iso)) byIso.set(iso, []);
  byIso.get(iso).push(f);
}

const existingIds = new Set(queue.regions.map((r) => r.id));
const usedNames = new Set(queue.regions.map((r) => nameKey(r.region)));
const newEntries = [];
const report = [];

for (const iso of wanted) {
  const countryRows = queue.regions.filter((r) => String(r.countryCode ?? "").toUpperCase() === iso);
  if (!countryRows.length) throw new Error(`country ${iso} is not in the queue`);
  const country = countryRows[0].country;
  const countryEntry = countryRows.find((r) => r.level === "country") ?? countryRows[0];
  const names = new Set(countryRows.map((r) => nameKey(r.region)));
  const feats = byIso.get(iso) ?? [];
  let added = 0;
  let skipped = 0;
  for (const f of feats) {
    const p = f.properties ?? {};
    const rawName = String(p.name || p.name_en || "").replace(/\s+/g, " ").trim();
    if (!rawName) {
      skipped += 1;
      continue;
    }
    if (nameKey(rawName) === nameKey(country) || names.has(nameKey(rawName))) {
      skipped += 1;
      continue;
    }
    const pts = pointsOf(f.geometry);
    if (!pts.length) {
      skipped += 1;
      continue;
    }
    const lons = pts.map((pt) => pt[0]);
    const lonSpread = Math.max(...lons) - Math.min(...lons);
    const parts = [];
    if (lonSpread > 180) {
      const westPts = pts.filter((pt) => pt[0] < 0);
      const eastPts = pts.filter((pt) => pt[0] >= 0);
      if (westPts.length) parts.push({ suffix: "west", name: `${rawName} (west)`, bbox: bboxOf(westPts) });
      if (eastPts.length) parts.push({ suffix: "east", name: `${rawName} (east)`, bbox: bboxOf(eastPts) });
    } else {
      parts.push({ suffix: "", name: rawName, bbox: bboxOf(pts) });
    }
    for (const part of parts) {
      const b = part.bbox;
      if (
        !(b[0] >= -90 && b[2] <= 90 && b[1] >= -180 && b[3] <= 180) ||
        b[0] > b[2] ||
        b[1] > b[3]
      ) {
        skipped += 1;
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
      let id = `${iso.toLowerCase()}-${base}${part.suffix && !base.includes(part.suffix) ? `-${part.suffix}` : ""}`;
      let k = 1;
      while (existingIds.has(id)) {
        k += 1;
        id = `${iso.toLowerCase()}-${base}-${k}`;
      }
      existingIds.add(id);
      newEntries.push({
        id,
        region: name,
        country,
        countryCode: iso,
        level: "admin1",
        extract: countryEntry.extract,
        bbox: b,
      });
      added += 1;
    }
  }
  report.push(`${country} (${iso}): ${added} added, ${skipped} skipped of ${feats.length} Natural Earth admin1 features, extract ${countryEntry.extract}`);
}

console.log(`new admin1 entries: ${newEntries.length}`);
for (const line of report) console.log(`  ${line}`);
console.log(`queue before: ${queue.regions.length} regions`);
for (const e of newEntries) console.log(`  ${e.id} | ${e.region} | ${e.bbox.join(",")}`);

if (!DRY) {
  const existingQueueIds = new Set(queue.regions.map((r) => r.id));
  const additions = newEntries.filter((e) => !existingQueueIds.has(e.id));
  queue.regions.push(...additions);
  queue.updated = DATE;
  const widenNote = `Refill added ${DATE}: ${additions.length} Natural Earth 10m Admin 1 areas (public domain, https://www.naturalearthdata.com/about/terms-of-use/) for ${[...wanted].join(", ")}: ${report.join("; ")}.`;
  queue.note = `${queue.note} ${widenNote}`;
  queue.world ??= {};
  queue.world.refill = {
    date: DATE,
    source:
      "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_10m_admin_1_states_provinces.geojson",
    licence: "public-domain",
    entries: additions.length,
    countries: [...wanted],
  };
  writeFileSync(QUEUE_FILE, `${JSON.stringify(queue, null, 1)}\n`);
  console.log(`queue after: ${queue.regions.length} regions (+${additions.length})`);
}
