#!/usr/bin/env node
/**
 * Build the published caving catalogue from the collection worksheets.
 *
 * Input: `data/caving/records/*.json`, one candidate list per region. Each
 * record carries the fields the caving specification asks for, its own
 * operator page and its experiences. It carries no coordinate: a coordinate
 * must come from evidence, never from a guess.
 *
 * This step:
 *
 *   1. merges the worksheets and refuses a duplicate cave id, slug or
 *      name-and-country pair;
 *   2. registers one source per record (the operator page) and one per
 *      experience whose page differs, so every published field can name the
 *      URL and the retrieval date it came from;
 *   3. resolves a coordinate for each published record from the geocode cache,
 *      or asks OpenStreetMap Nominatim once and caches the answer. The cache
 *      (`data/caving/geocode-cache.json`) is committed, so the build repeats
 *      without a network call and the checker can run offline;
 *   4. writes `data/caving/caves.json` (the published record) and
 *      `data/caving/meta.json` (the counts).
 *
 * A VERIFIED record without a resolved coordinate is not published: it is
 * held at NEEDS REVIEW instead. A closed or held-back record keeps no
 * coordinate and no place on the map.
 *
 * Usage:
 *   node scripts/caving/build-caving.mjs            # build, using the cache
 *   node scripts/caving/build-caving.mjs --geocode   # allow new lookups
 */
import { readFileSync, readdirSync, writeFileSync, existsSync } from "node:fs";
import path from "node:path";
import process from "node:process";

const ROOT = process.cwd();
const RECORD_DIR = path.join(ROOT, "data", "caving", "records");
const CACHE_FILE = path.join(ROOT, "data", "caving", "geocode-cache.json");
const OUT_FILE = path.join(ROOT, "data", "caving", "caves.json");
const META_FILE = path.join(ROOT, "data", "caving", "meta.json");

export const TODAY = "2026-12-13";
export const ACTIVITIES = ["show-cave", "guided-cave"];
export const VERIFICATIONS = ["VERIFIED", "NEEDS REVIEW", "QUARANTINED", "CLOSED"];

const PUBLISHED_FIELDS = [
  "name",
  "country",
  "region",
  "caveType",
  "activities",
  "description",
  "website",
  "operator",
  "accessStatus",
  "accessEvidence",
  "verification",
  "lastVerified",
  "locationDisclosure",
];

const NOMINATIM = "https://nominatim.openstreetmap.org/search";
const USER_AGENT = "terrane-caving/1.0 (https://terrane-r2d2.vercel.app)";

function readJson(file) {
  return JSON.parse(readFileSync(file, "utf8"));
}

export function worksheetFiles() {
  return readdirSync(RECORD_DIR)
    .filter((name) => name.endsWith(".json"))
    .sort();
}

export function loadWorksheets() {
  const caves = [];
  const seen = new Map();
  for (const file of worksheetFiles()) {
    const sheet = readJson(path.join(RECORD_DIR, file));
    for (const cave of sheet.caves ?? []) {
      for (const key of ["id", "slug"]) {
        const tag = `${key}:${cave[key]}`;
        if (seen.has(tag)) {
          throw new Error(
            `Duplicate ${key} "${cave[key]}" in ${file} and ${seen.get(tag)}`,
          );
        }
        seen.set(tag, file);
      }
      const pair = `${String(cave.name).toLowerCase()}|${String(cave.country).toLowerCase()}`;
      if (seen.has(pair)) {
        throw new Error(
          `Duplicate cave "${cave.name}" (${cave.country}) in ${file} and ${seen.get(pair)}`,
        );
      }
      seen.set(pair, file);
      caves.push({ ...cave, sheet: sheet.region ?? file });
    }
  }
  return caves;
}

/** One source entry: a URL and the day it was read. */
function source(url, publisher) {
  return { url, retrieved: TODAY, publisher };
}

function experienceSourceId(caveId, index) {
  return `${caveId}-visit-${index + 1}`;
}

/** The sources a record's own fields and experiences name. */
export function buildSources(cave) {
  const sources = {};
  const official = `${cave.id}-site`;
  sources[official] = source(cave.website, cave.operator);
  cave.experiences?.forEach((experience, index) => {
    if (experience.url && experience.url !== cave.website) {
      sources[experienceSourceId(cave.id, index)] = source(
        experience.url,
        experience.operator ?? cave.operator,
      );
    }
  });
  return { sources, official };
}

function sleep(ms) {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

async function lookup(query) {
  const url = `${NOMINATIM}?q=${encodeURIComponent(query)}&format=jsonv2&limit=1`;
  const response = await fetch(url, {
    headers: { "user-agent": USER_AGENT, accept: "application/json" },
  });
  if (!response.ok) throw new Error(`Nominatim answered ${response.status}`);
  const rows = await response.json();
  const first = Array.isArray(rows) ? rows[0] : null;
  if (!first) return null;
  const lat = Number(first.lat);
  const lon = Number(first.lon);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  return {
    lat,
    lon,
    label: first.display_name ?? query,
    osm: first.osm_type && first.osm_id ? `${first.osm_type}/${first.osm_id}` : null,
    url,
    retrieved: TODAY,
  };
}

async function geocode(cave, cache, allowNetwork) {
  const key = cave.geo ?? `${cave.name}, ${cave.country}`;
  if (cache[key]) return cache[key];
  if (!allowNetwork) return null;
  let found = await lookup(key);
  if (!found) {
    await sleep(1100);
    found = await lookup(`${cave.name}, ${cave.country}`);
  }
  if (found) {
    cache[key] = found;
    writeFileSync(CACHE_FILE, `${JSON.stringify(cache, null, 1)}\n`);
  }
  await sleep(1100);
  return found;
}

function uniqueExperiences(cave, sources) {
  return (cave.experiences ?? []).map((experience, index) => {
    const sourceId =
      experience.url && experience.url !== cave.website
        ? experienceSourceId(cave.id, index)
        : `${cave.id}-site`;
    const entry = sources[sourceId];
    return {
      id: `${cave.id}-visit-${index + 1}`,
      name: experience.name,
      access: experience.access,
      operator: experience.operator ?? cave.operator,
      url: experience.url,
      durationMin: experience.durationMin ?? null,
      season: experience.season ?? null,
      accessibility: experience.accessibility ?? null,
      restrictions: experience.restrictions ?? null,
      /* Each experience carries the URL and the day it was read, so its
         duration, season and restrictions are traceable on their own. */
      source: entry ? { id: sourceId, url: entry.url, retrieved: entry.retrieved } : null,
    };
  });
}

async function main() {
  const allowNetwork = process.argv.includes("--geocode");
  const caves = loadWorksheets();
  const cache = existsSync(CACHE_FILE) ? readJson(CACHE_FILE) : {};
  const sources = {};
  const published = [];

  for (const cave of caves) {
    const built = buildSources(cave);
    Object.assign(sources, built.sources);
    const experiences = uniqueExperiences(cave, built.sources);

    let coordinates = null;
    let verification = cave.verification;
    let note = cave.reviewNote;

    if (cave.coordinates?.lat != null && cave.coordinates?.lon != null) {
      coordinates = {
        lat: cave.coordinates.lat,
        lon: cave.coordinates.lon,
        basis: cave.coordinates.basis ?? "published by the operator",
        precision: "point",
        source: {
          id: `${cave.id}-site`,
          url: cave.website,
          retrieved: TODAY,
        },
      };
    } else if (verification === "VERIFIED") {
      const found = await geocode(cave, cache, allowNetwork);
      if (!found) {
        verification = "NEEDS REVIEW";
        note = `No coordinate could be resolved from "${cave.geo}". The record is held until one is confirmed.`;
      } else {
        const id = `${cave.id}-geocode`;
        sources[id] = source(found.url, "OpenStreetMap Nominatim");
        coordinates = {
          lat: Number(found.lat.toFixed(5)),
          lon: Number(found.lon.toFixed(5)),
          basis: "geocoded public place point (OpenStreetMap Nominatim)",
          precision: "place",
          label: found.label,
          selectedOsm: found.osm,
          source: { id, url: found.url, retrieved: found.retrieved },
        };
      }
    }

    const fieldSources = Object.fromEntries(
      PUBLISHED_FIELDS.map((field) => [field, built.official]),
    );
    if (coordinates) fieldSources.coordinates = coordinates.source.id;

    published.push({
      id: cave.id,
      slug: cave.slug,
      name: cave.name,
      country: cave.country,
      region: cave.region,
      caveType: cave.caveType,
      activities: cave.activities,
      description: cave.description,
      website: cave.website,
      operator: cave.operator,
      accessStatus: cave.accessStatus,
      accessEvidence: cave.accessEvidence,
      verification,
      lastVerified: cave.lastVerified ?? TODAY,
      locationDisclosure: cave.locationDisclosure ?? "approved",
      published: verification === "VERIFIED",
      ...(note ? { reviewNote: note } : {}),
      coordinates,
      experiences,
      fieldSources,
      sources: Object.keys(built.sources),
    });
  }

  const out = {
    generated: TODAY,
    note:
      "One record per cave. A visitor experience sits inside its cave. Only a VERIFIED record is published, and only a published record carries a map coordinate.",
    method:
      "Discovery from ISCA, NCA, ACKMA, national park agencies and official operators. Each record is checked against its own operator or managing authority. Coordinates are the operator's own published point, or a geocoded public place point from OpenStreetMap Nominatim when the operator publishes none. No coordinate, season, duration or operator is estimated.",
    activities: ACTIVITIES,
    verifications: VERIFICATIONS,
    sources,
    caves: published,
  };

  const counts = {
    VERIFIED: 0,
    "NEEDS REVIEW": 0,
    QUARANTINED: 0,
    CLOSED: 0,
  };
  const countries = new Map();
  const activityCounts = { "show-cave": 0, "guided-cave": 0, "show-and-guided": 0 };
  for (const cave of published) {
    counts[cave.verification] += 1;
    if (!cave.published) continue;
    countries.set(cave.country, (countries.get(cave.country) ?? 0) + 1);
    const both =
      cave.activities.includes("show-cave") &&
      cave.activities.includes("guided-cave");
    if (both) activityCounts["show-and-guided"] += 1;
    if (cave.activities.includes("show-cave")) activityCounts["show-cave"] += 1;
    if (cave.activities.includes("guided-cave")) activityCounts["guided-cave"] += 1;
  }

  const meta = {
    generated: TODAY,
    published: counts.VERIFIED,
    records: published.length,
    verification: counts,
    activities: activityCounts,
    countryCoverage: [...countries.entries()]
      .map(([country, total]) => ({ country, published: total }))
      .sort((left, right) => right.published - left.published || left.country.localeCompare(right.country)),
  };

  writeFileSync(OUT_FILE, `${JSON.stringify(out, null, 1)}\n`);
  writeFileSync(CACHE_FILE, `${JSON.stringify(cache, null, 1)}\n`);
  writeFileSync(META_FILE, `${JSON.stringify(meta, null, 1)}\n`);

  console.log(
    `caving: ${published.length} records, ${counts.VERIFIED} published, ` +
      `${counts["NEEDS REVIEW"]} needs review, ${counts.QUARANTINED} quarantined, ${counts.CLOSED} closed`,
  );
  console.log(`caving: ${countries.size} countries published`);
}

const isMain =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname);

if (isMain) {
  main().catch((error) => {
    console.error(`build:caving: ${error.message}`);
    process.exit(1);
  });
}
