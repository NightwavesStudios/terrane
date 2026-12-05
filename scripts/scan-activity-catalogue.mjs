#!/usr/bin/env node
/**
 * Catalogue-wide scan for the published activity places.
 *
 * This is deliberately independent of the source audit: it reads the two
 * canonical JSON files and checks the published records for problems the
 * structural audit cannot see. It covers:
 *
 * - business/facility names (clubs, schools, stables, shops, centres,
 *   guiding, accommodation, marinas, and their common non-English forms);
 * - malformed, placeholder or non-name text;
 * - duplicate slugs, duplicate source URLs and duplicate name + country at the
 *   same location;
 * - near-duplicates with the same normalized name and a shared activity within
 *   2 km; cross-activity records are distinct places, not duplicates;
 * - a coordinate that falls inside a different country than the one assigned,
 *   using Natural Earth boundaries (public domain), reported for label review
 *   rather than treated as a duplicate identity.
 *
 * Off-shore points (surf breaks, dive sites) are counted separately: they are
 * not a country mismatch, and the nearest-country evidence is reported.
 *
 * Usage:
 *   node scripts/scan-activity-catalogue.mjs
 *   node scripts/scan-activity-catalogue.mjs --verbose --limit 50
 */
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { facilityNameReason, malformedNameReason } from "./lib/activity-name-rules.mjs";
import { activityVerdict } from "./lib/poi-evidence.mjs";

const CURATED_FILE = "data/activity-places.json";
const GENERATED_FILE = "data/activity-osm-places.json";
const CACHE_DIR = "/tmp/terrane-activity-pois";
const COUNTRY_BOUNDARIES =
  "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_50m_admin_0_countries.geojson";

const args = process.argv.slice(2);
const verbose = args.includes("--verbose");
const limitIndex = args.indexOf("--limit");
const limit = limitIndex >= 0 ? Math.max(1, Number(args[limitIndex + 1]) || 20) : 20;

const COUNTRY_ALIASES = {
  "United States of America": "United States",
  "Russian Federation": "Russia",
  "Republic of Serbia": "Serbia",
  "United Republic of Tanzania": "Tanzania",
  "Democratic Republic of the Congo": "DR Congo",
  "Dem. Rep. Congo": "DR Congo",
  "Republic of the Congo": "Congo",
  "Côte d'Ivoire": "Ivory Coast",
  "eSwatini": "Eswatini",
  "Czechia": "Czechia",
  "Czech Republic": "Czechia",
  "People's Republic of China": "China",
  "Hong Kong S.A.R.": "China",
  "Macao S.A.R": "China",
  "Puerto Rico": "United States",
  "Norfolk Island": "Australia",
  "Bosnia and Herzegovina": "Bosnia and Herzegovina",
  "North Macedonia": "North Macedonia",
};

function clean(value) {
  return typeof value === "string" ? value.replace(/\s+/g, " ").trim() : "";
}

function normalize(value) {
  return clean(value)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

function countryName(value) {
  return COUNTRY_ALIASES[value] || clean(value);
}

function pointInRing(point, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if (
      (yi > point[1]) !== (yj > point[1]) &&
      point[0] < ((xj - xi) * (point[1] - yi)) / (yj - yi) + xi
    ) {
      inside = !inside;
    }
  }
  return inside;
}

function pointInPolygon(point, rings) {
  if (!rings.length || !pointInRing(point, rings[0])) return false;
  for (let i = 1; i < rings.length; i += 1) {
    if (pointInRing(point, rings[i])) return false;
  }
  return true;
}

function geometryContains(point, geometry) {
  if (geometry.type === "Polygon") return pointInPolygon(point, geometry.coordinates);
  if (geometry.type === "MultiPolygon") {
    return geometry.coordinates.some((rings) => pointInPolygon(point, rings));
  }
  return false;
}

function featureBox(geometry) {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  const visit = (coords) => {
    if (typeof coords[0] === "number") {
      minX = Math.min(minX, coords[0]);
      maxX = Math.max(maxX, coords[0]);
      minY = Math.min(minY, coords[1]);
      maxY = Math.max(maxY, coords[1]);
      return;
    }
    for (const child of coords) visit(child);
  };
  visit(geometry.coordinates);
  return { minX, minY, maxX, maxY };
}

async function loadCountries() {
  const cached = readdirSync(CACHE_DIR)
    .filter((name) => /^countries-.*\.geojson$/.test(name))
    .sort()
    .pop();
  if (cached) {
    return JSON.parse(readFileSync(path.join(CACHE_DIR, cached), "utf8"));
  }
  const response = await fetch(COUNTRY_BOUNDARIES, {
    headers: { "user-agent": "Terrane/0.1 (activity catalogue scan)" },
  });
  if (!response.ok) throw new Error(`country boundaries returned ${response.status}`);
  return response.json();
}

const haversineKm = (left, right) => {
  const toRad = (value) => (value * Math.PI) / 180;
  const dLat = toRad(right.lat - left.lat);
  const dLon = toRad(right.lon - left.lon);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(left.lat)) * Math.cos(toRad(right.lat)) * Math.sin(dLon / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
};

const curated = JSON.parse(readFileSync(CURATED_FILE, "utf8"));
const generated = JSON.parse(readFileSync(GENERATED_FILE, "utf8"));
const places = [...(curated.places ?? []), ...(generated.places ?? [])];

const findings = {
  facility: [],
  malformed: [],
  duplicate: [],
  nearDuplicate: [],
  countryMismatch: [],
  offshore: [],
};
const sourceUrls = new Map();
const slugNames = new Map();
const nameCountry = new Map();
const byName = new Map();

for (const place of places) {
  const name = clean(place.name);
  const slug = clean(place.slug);
  const country = countryName(place.country);

  if (slugNames.has(slug)) findings.duplicate.push({ slug, reason: `duplicate slug` });
  else slugNames.set(slug, place);
  const malformed = malformedNameReason(name);
  if (malformed) {
    findings.malformed.push({ slug, name, reason: malformed });
  } else {
    const facility = facilityNameReason(name);
    /* Facility names already quarantined by the bundle gate are source rows,
       not published POIs. Do not count them as a catalogue issue. */
    const facilityIsQuarantined =
      facility && activityVerdict(place).reason === "facility_name";
    if (facility && !facilityIsQuarantined) {
      findings.facility.push({ slug, name, country, reason: facility });
    }
  }

  const pointKey = `${Math.round(Number(place.lat) * 100)}|${Math.round(Number(place.lon) * 100)}`;
  const key = `${normalize(name)}|${normalize(country)}|${pointKey}`;
  if (nameCountry.has(key)) {
    findings.duplicate.push({
      slug,
      reason: `same normalized name, country and location as ${nameCountry.get(key).slug}`,
    });
  } else {
    nameCountry.set(key, place);
  }

  for (const source of place.sources ?? []) {
    const other = sourceUrls.get(source.url);
    if (other && (haversineKm(other, place) <= 2 || normalize(other.name) === normalize(name))) {
      findings.duplicate.push({
        slug,
        reason: `same source URL as ${other.slug}`,
      });
    } else if (!other) {
      sourceUrls.set(source.url, place);
    }
  }

  const nameKey = normalize(name);
  const list = byName.get(nameKey) ?? [];
  list.push(place);
  byName.set(nameKey, list);
}

for (const list of byName.values()) {
  if (list.length < 2) continue;
  for (let i = 0; i < list.length; i += 1) {
    for (let j = i + 1; j < list.length; j += 1) {
      const left = list[i];
      const right = list[j];
      const distance = haversineKm(left, right);
      if (distance > 2) continue;
      const sharedActivity = (left.activities ?? []).some((activity) =>
        (right.activities ?? []).includes(activity),
      );
      if (!sharedActivity) continue;
      findings.duplicate.push({
        slug: right.slug,
        reason: `near-duplicate ${left.slug} at ${Math.round(distance * 100) / 100} km`,
      });
    }
  }
}

function pointToRingKm(point, ring) {
  const toXY = (coordinate) => [
    (coordinate[0] - point[0]) * 111.32 * Math.cos((point[1] * Math.PI) / 180),
    (coordinate[1] - point[1]) * 110.57,
  ];
  let best = Infinity;
  for (let i = 0; i < ring.length - 1; i += 1) {
    const [ax, ay] = toXY(ring[i]);
    const [bx, by] = toXY(ring[i + 1]);
    const dx = bx - ax;
    const dy = by - ay;
    const length = dx * dx + dy * dy;
    const t = length ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / length)) : 0;
    best = Math.min(best, Math.hypot(ax + t * dx, ay + t * dy));
  }
  return best;
}

function pointToGeometryKm(point, geometry) {
  const polygons =
    geometry?.type === "Polygon"
      ? [geometry.coordinates]
      : geometry?.type === "MultiPolygon"
        ? geometry.coordinates
        : [];
  let best = Infinity;
  for (const polygon of polygons) {
    for (const ring of polygon) best = Math.min(best, pointToRingKm(point, ring));
  }
  return best;
}

const geo = await loadCountries();
const countries = geo.features
  .map((feature) => ({
    name: countryName(feature.properties?.ADMIN || feature.properties?.name),
    box: featureBox(feature.geometry),
    geometry: feature.geometry,
  }))
  .filter((entry) => entry.name);

for (const place of places) {
  const point = [place.lon, place.lat];
  const matches = [];
  for (const country of countries) {
    const { minX, minY, maxX, maxY } = country.box;
    if (point[0] < minX || point[0] > maxX || point[1] < minY || point[1] > maxY) continue;
    if (geometryContains(point, country.geometry)) matches.push(country.name);
  }
  const assigned = clean(place.country)
    .split(/\s*\/\s*/)
    .map(countryName)
    .filter(Boolean);
  if (!matches.length) {
    let nearest = { name: null, distanceKm: Infinity };
    for (const country of countries) {
      const distance = pointToGeometryKm(point, country.geometry);
      if (distance < nearest.distanceKm) {
        nearest = { name: country.name, distanceKm: distance };
      }
    }
    if (nearest.name && nearest.distanceKm < 25 && !assigned.includes(nearest.name)) {
      findings.countryMismatch.push({
        slug: place.slug,
        name: place.name,
        country: place.country,
        matched: [],
        nearest: nearest.name,
        nearestKm: Math.round(nearest.distanceKm * 100) / 100,
        lat: place.lat,
        lon: place.lon,
      });
    } else {
      findings.offshore.push({
        slug: place.slug,
        name: place.name,
        country: place.country,
        nearest: nearest.name,
        nearestKm: Math.round(nearest.distanceKm * 100) / 100,
        lat: place.lat,
        lon: place.lon,
      });
    }
    continue;
  }
  if (!assigned.some((name) => matches.includes(name))) {
    findings.countryMismatch.push({
      slug: place.slug,
      name: place.name,
      country: place.country,
      matched: matches,
      lat: place.lat,
      lon: place.lon,
    });
  }
}

const print = (label, list) => {
  console.log(`${label}: ${list.length}`);
  if (verbose || list.length) {
    for (const entry of list.slice(0, verbose ? list.length : limit)) {
      console.log(`  ${JSON.stringify(entry)}`);
    }
    if (!verbose && list.length > limit) console.log(`  … ${list.length - limit} more`);
  }
};

const publishedCount = JSON.parse(readFileSync("data/activity-meta.json", "utf8")).count;
console.log(
  `Scanned ${places.length} activity source records (${publishedCount} published; ${curated.places?.length ?? 0} curated, ${generated.places?.length ?? 0} generated).`,
);
print("Facility/business names", findings.facility);
print("Malformed names", findings.malformed);
print("Duplicates", findings.duplicate);
print("Near-duplicates", findings.nearDuplicate);
print("Country mismatches", findings.countryMismatch);
print("Off-shore with matching nearest country", findings.offshore);
print("Off-shore / no country polygon", findings.offshore);

const hardIssues =
  findings.facility.length +
  findings.malformed.length +
  findings.duplicate.length +
  findings.nearDuplicate.length;
console.log(
  `Hard issues: ${hardIssues}. Off-shore points and border-country labels are reported separately, not counted as duplicate identities.`,
);
if (hardIssues) process.exitCode = 1;
