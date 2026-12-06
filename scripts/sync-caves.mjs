/**
 * Refresh the worldwide cave entrance catalogue.
 *
 * Source: OpenStreetMap's natural=cave_entrance records, read from Cave World
 * Map's monthly static OSM extract (https://caveworldmap.com). That extract is
 * the only global open snapshot of cave entrances we found that keeps the OSM
 * element ids and the Wikipedia/Wikidata/website links. The upstream data is
 * ODbL 1.0; Terrane stores only the entrance facts, never a description of the
 * cave interior.
 *
 * Every mapped entrance is kept, named or unnamed. The dataset is not a claim
 * that every cave on Earth is mapped, and an entrance on OpenStreetMap is not a
 * statement that it is safe, open or legally accessible.
 *
 * Output:
 *   data/caves/<bucket>.json     compact cave records
 *   src/data/cavesMeta.ts        counts used before the data loads
 *
 * The snapshot is only written after a complete download and validation, so a
 * failed or partial response never erases the previous catalogue.
 */
import { createHash } from "node:crypto";
import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import path from "node:path";
import process from "node:process";
import {
  AUDIT_VERSION,
  auditClassForCode,
  applyGuidedCavingClass,
  classifyCaveGroup,
  isGenericCaveName,
  summarizeCaveAudit,
} from "./cave-audit-rules.mjs";
import { ACCESS_VERSION, applyCaveAccess } from "./cave-access-rules.mjs";
import { renderCaveMeta } from "./cave-meta.mjs";

const SOURCES = [
  "https://caveworldmap.com/data/points.core.geojson",
  "https://caveworldmap.com/data/points.rest.geojson",
  "https://caveworldmap.com/data/points.rest.1.geojson",
];
const BUCKET_COUNT = 32;
const OUT_DIR = "data/caves";
const META_FILE = "src/data/cavesMeta.ts";
const MIN_EXPECTED_CAVES = 60_000;
const MIN_EXPECTED_COUNTRIES = 150;
const MIN_EXPECTED_SYSTEMS = 60_000;
const MIN_EXPECTED_MULTI_ENTRANCE = 800;
const MIN_EXPECTED_PUBLISHED = 400;
const ACCESS_FILE = "data/cave-access.json";

async function fetchSource(url) {
  let lastError;
  for (let attempt = 1; attempt <= 4; attempt += 1) {
    try {
      const response = await fetch(url, {
        headers: {
          "user-agent":
            "Terrane/0.1 (+https://terrane-record-qvlmth-preview.freebuff.site)",
          accept: "application/geo+json, application/json",
        },
        signal: AbortSignal.timeout(120_000),
      });
      if (!response.ok) {
        throw new Error(`${url} returned HTTP ${response.status}`);
      }
      const payload = await response.json();
      if (!Array.isArray(payload.features)) {
        throw new Error(`${url} is not a GeoJSON FeatureCollection`);
      }
      return payload.features;
    } catch (error) {
      lastError = error;
      const wait = attempt * 2_500;
      console.warn(
        `Cave source failed (attempt ${attempt}/4): ${error.message}. Retrying in ${wait / 1000}s.`,
      );
      await new Promise((resolve) => setTimeout(resolve, wait));
    }
  }
  throw lastError;
}

function roundCoordinate(value) {
  return typeof value === "number" && Number.isFinite(value)
    ? Math.round(value * 100_000) / 100_000
    : null;
}

function cleanText(value) {
  return typeof value === "string" ? value.trim() : "";
}

function httpUrl(value) {
  const raw = cleanText(value);
  return /^https?:\/\/\S+$/i.test(raw) ? raw : null;
}

function wikipediaTag(value) {
  const raw = cleanText(value);
  /* The OSM tag is "<language>:<article>". A bare article is treated as
     English, which is what the wiki link builder assumes. */
  return /^[a-z][a-z-]{0,11}:\S+$/i.test(raw) || /\S+/.test(raw)
    ? raw
    : null;
}

function wikidataTag(value) {
  const raw = cleanText(value).toUpperCase();
  return /^Q\d+$/.test(raw) ? raw : null;
}

function elevation(value) {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value !== "string") return null;
  const match = value.replace(/,/g, "").match(/-?\d+(?:\.\d+)?/);
  if (!match) return null;
  const metres = Number(match[0]);
  return Number.isFinite(metres) && metres > -500 && metres < 9000
    ? metres
    : null;
}

function altNames(value) {
  if (!Array.isArray(value)) return [];
  const names = [];
  for (const item of value) {
    const name = cleanText(item);
    if (name && !names.includes(name)) names.push(name);
    if (names.length >= 8) break;
  }
  return names;
}

function keyFor(feature, lat, lon, name) {
  const properties = feature.properties ?? {};
  const type = cleanText(properties.osmType).toLowerCase();
  const id = Number(properties.osmId);
  if (
    ["node", "way", "relation"].includes(type) &&
    Number.isSafeInteger(id) &&
    id > 0
  ) {
    return `${type[0]}${id}`;
  }
  /* Eight thousand "core" records in the extract carry no OSM element id.
     A position-and-name hash keeps them stable without inventing an id. */
  const hash = createHash("sha1")
    .update(`${name}|${lat.toFixed(6)}|${lon.toFixed(6)}`)
    .digest("hex")
    .slice(0, 12);
  return `h${hash}`;
}

function recordOf(feature) {
  const properties = feature.properties ?? {};
  const coordinates = feature.geometry?.coordinates;
  if (
    feature.geometry?.type !== "Point" ||
    !Array.isArray(coordinates) ||
    coordinates.length < 2
  ) {
    return null;
  }
  const lon = roundCoordinate(Number(coordinates[0]));
  const lat = roundCoordinate(Number(coordinates[1]));
  if (lat === null || lon === null) return null;
  if (lat < -90 || lat > 90 || lon < -180 || lon > 180) return null;

  const name = cleanText(properties.name);
  const country = cleanText(properties.country);
  if (!country) return null;

  const osmType = cleanText(properties.osmType).toLowerCase();
  const osmId = Number(properties.osmId);
  const exactOsm =
    ["node", "way", "relation"].includes(osmType) &&
    Number.isSafeInteger(osmId) &&
    osmId > 0;

  return {
    name,
    key: keyFor(feature, lat, lon, name),
    country,
    lat,
    lon,
    elevationM: elevation(properties.ele),
    description: cleanText(properties.description) || null,
    altNames: altNames(properties.altNames),
    website: httpUrl(properties.website),
    wikipedia: wikipediaTag(properties.wikipedia),
    wikidata: wikidataTag(properties.wikidata),
    osmType: exactOsm ? osmType : null,
    osmId: exactOsm ? osmId : null,
    operator: cleanText(properties.operator) || null,
    openingHours: cleanText(properties.opening_hours) || null,
    phone: cleanText(properties.phone) || null,
    address: cleanText(properties.address) || null,
    wheelchair: cleanText(properties.wheelchair) || null,
    capacity:
      Number.isFinite(Number(properties.capacity)) &&
      Number(properties.capacity) > 0
        ? Number(properties.capacity)
        : null,
  };
}

/** Prefer the copy with an OSM id and keep every link either copy supplies. */
function mergeRecords(left, right) {
  const preferred = left.osmId !== null ? left : right.osmId !== null ? right : left;
  const other = preferred === left ? right : left;
  return {
    ...preferred,
    name: preferred.name || other.name,
    elevationM: preferred.elevationM ?? other.elevationM,
    description: preferred.description ?? other.description,
    altNames: [...new Set([...preferred.altNames, ...other.altNames])].slice(0, 8),
    website: preferred.website ?? other.website,
    wikipedia: preferred.wikipedia ?? other.wikipedia,
    wikidata: preferred.wikidata ?? other.wikidata,
    osmType: preferred.osmType ?? other.osmType,
    osmId: preferred.osmId ?? other.osmId,
    operator: preferred.operator ?? other.operator,
    openingHours: preferred.openingHours ?? other.openingHours,
    phone: preferred.phone ?? other.phone,
    address: preferred.address ?? other.address,
    wheelchair: preferred.wheelchair ?? other.wheelchair,
    capacity: preferred.capacity ?? other.capacity,
  };
}

function bucketOf(key) {
  if (/^[nwr]\d+$/.test(key)) return Number(key.slice(1)) % BUCKET_COUNT;
  return Number.parseInt(key.slice(1, 9), 16) % BUCKET_COUNT;
}

/** Lower-case, accent-free identity used only to compare two entrance names. */
function normalizeCaveName(name) {
  return name
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\([^)]*\)/g, " ")
    .replace(
      /\b(?:entrance|entrances|entrada|entradas|entree|entrée|eingang|ingang|exit|salida|sortie|ausgang|uitgang|portal|opening|mouth)\b/g,
      " ",
    )
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/** Strip a trailing entrance qualifier such as "(ingresso 2)" or "num. 3". */
function baseCaveName(name) {
  return name
    .replace(/\s*\([^)]*\)\s*$/, "")
    .replace(/\s+(?:num|no|nr|number)\.?\s*\d+\s*$/i, "")
    .trim();
}

function distanceKm(left, right) {
  const radians = Math.PI / 180;
  const dLat = (right.lat - left.lat) * radians;
  const dLon = (right.lon - left.lon) * radians;
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(left.lat * radians) *
      Math.cos(right.lat * radians) *
      Math.sin(dLon / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** The most common base name in a group, so "(entrance 2)" is not the title. */
function systemNameFor(indices, records, fallbackIndex) {
  const counts = new Map();
  for (const index of indices) {
    const base = baseCaveName(records[index].name) || records[index].name;
    const entry = counts.get(base.toLowerCase());
    if (entry) entry.count += 1;
    else counts.set(base.toLowerCase(), { name: base, count: 1 });
  }
  const best = [...counts.values()].sort(
    (left, right) =>
      right.count - left.count ||
      left.name.length - right.name.length ||
      left.name.localeCompare(right.name),
  )[0];
  return (
    best?.name.trim() ||
    baseCaveName(records[fallbackIndex].name) ||
    "Unnamed cave"
  );
}

/**
 * Assign every entrance to one cave record.
 *
 * Two entrances join the same cave when they share a Wikipedia article or a
 * Wikidata item. A shared normalized name also joins them, but only within 2 km
 * in the same country, and never for a generic name such as "Cave".
 *
 * This is a derived grouping, not a survey: it records that two mapped
 * entrances are the same known cave, not that the passages connect.
 */
function assignCaveSystems(records) {
  const parent = records.map((_, index) => index);

  function find(index) {
    let root = index;
    while (parent[root] !== root) root = parent[root];
    while (parent[index] !== index) {
      const next = parent[index];
      parent[index] = root;
      index = next;
    }
    return root;
  }

  function union(left, right) {
    const a = find(left);
    const b = find(right);
    if (a !== b) parent[b] = a;
  }

  const wikiIndex = new Map();
  records.forEach((record, index) => {
    for (const tag of [
      record.wikidata ? `d:${record.wikidata}` : null,
      record.wikipedia ? `w:${record.wikipedia.toLowerCase()}` : null,
    ]) {
      if (!tag) continue;
      if (wikiIndex.has(tag)) union(wikiIndex.get(tag), index);
      else wikiIndex.set(tag, index);
    }
  });

  const byName = new Map();
  records.forEach((record, index) => {
    if (!record.name) return;
    const name = normalizeCaveName(record.name);
    if (name.length < 3 || isGenericCaveName(record.name)) return;
    const key = `${name}|${record.country}`;
    const group = byName.get(key);
    if (group) group.push(index);
    else byName.set(key, [index]);
  });

  /* 0.02 degrees is about 2.2 km; check the eight neighbouring cells so a
     pair that straddles a cell boundary is still compared. */
  const cellSize = 0.02;
  for (const indices of byName.values()) {
    if (indices.length < 2) continue;
    const cells = new Map();
    for (const index of indices) {
      const record = records[index];
      const key = `${Math.floor(record.lat / cellSize)}:${Math.floor(record.lon / cellSize)}`;
      const cell = cells.get(key);
      if (cell) cell.push(index);
      else cells.set(key, [index]);
    }
    for (const [key, cell] of cells) {
      const [cellLat, cellLon] = key.split(":").map(Number);
      for (let dLat = -1; dLat <= 1; dLat += 1) {
        for (let dLon = -1; dLon <= 1; dLon += 1) {
          const neighbour = cells.get(`${cellLat + dLat}:${cellLon + dLon}`);
          if (!neighbour) continue;
          for (const left of cell) {
            for (const right of neighbour) {
              if (left >= right) continue;
              if (distanceKm(records[left], records[right]) <= 2) {
                union(left, right);
              }
            }
          }
        }
      }
    }
  }

  const groups = new Map();
  records.forEach((_, index) => {
    const root = find(index);
    const group = groups.get(root);
    if (group) group.push(index);
    else groups.set(root, [index]);
  });

  const systems = [];
  for (const indices of groups.values()) {
    const primaryIndex = indices
      .slice()
      .sort((left, right) => {
        const a = records[left];
        const b = records[right];
        const score = (record) =>
          (record.website ? 8 : 0) +
          (record.wikipedia ? 4 : 0) +
          (record.wikidata ? 4 : 0) +
          (record.osmId !== null ? 2 : 0) +
          (record.description ? 1 : 0);
        return (
          score(b) - score(a) ||
          a.name.length - b.name.length ||
          a.key.localeCompare(b.key)
        );
      })[0];
    const name = systemNameFor(indices, records, primaryIndex);
    const buckets = [
      ...new Set(indices.map((index) => bucketOf(records[index].key))),
    ].sort((a, b) => a - b);
    for (const index of indices) {
      records[index].systemKey = records[primaryIndex].key;
      records[index].systemName = name;
      records[index].systemBuckets = buckets;
    }
    systems.push({
      key: records[primaryIndex].key,
      name,
      count: indices.length,
    });
  }
  return systems;
}

function buildCaves(features) {
  const byKey = new Map();
  let skipped = 0;

  for (const feature of features) {
    const record = recordOf(feature);
    if (!record) {
      skipped += 1;
      continue;
    }
    const existing = byKey.get(record.key);
    byKey.set(record.key, existing ? mergeRecords(existing, record) : record);
  }

  /* A few "core" records repeat a full OSM record without carrying its id.
     Merge those by name and rounded position rather than publishing the same
     cave twice. Never mutate a Map while iterating it: build the place map
     from a snapshot, then index the merged records by their final key. */
  const byPlace = new Map();
  for (const record of [...byKey.values()]) {
    const place = `${record.name.toLowerCase()}|${record.lat.toFixed(5)}|${record.lon.toFixed(5)}`;
    const existing = byPlace.get(place);
    byPlace.set(
      place,
      existing ? mergeRecords(existing, record) : record,
    );
  }

  const mergedByKey = new Map();
  for (const record of byPlace.values()) {
    const existing = mergedByKey.get(record.key);
    mergedByKey.set(
      record.key,
      existing ? mergeRecords(existing, record) : record,
    );
  }

  const caves = [...mergedByKey.values()];
  const systems = assignCaveSystems(caves);
  return { caves, skipped, systems };
}

/**
 * Apply the same deterministic audit rules used by scripts/audit-caves.mjs so
 * a refresh never publishes an unclassified record. The audit code is stored
 * on every entrance; the page loader publishes codes 0, 1 and 6.
 */
function applyCaveAudit(caves, systems) {
  const systemByKey = new Map(systems.map((system) => [system.key, system]));
  const groups = new Map();
  const coordinates = new Map();
  for (const cave of caves) {
    const group = groups.get(cave.systemKey);
    if (group) group.push(cave);
    else groups.set(cave.systemKey, [cave]);
    const coordinate = `${cave.lat.toFixed(5)}|${cave.lon.toFixed(5)}`;
    const seen = coordinates.get(coordinate);
    if (seen) seen.add(cave.systemKey);
    else coordinates.set(coordinate, new Set([cave.systemKey]));
  }

  for (const [systemKey, group] of groups) {
    const first = group[0];
    const coordinate = `${first.lat.toFixed(5)}|${first.lon.toFixed(5)}`;
    const system = systemByKey.get(systemKey);
    const result = applyGuidedCavingClass(
      classifyCaveGroup(group, {
        coLocated: (coordinates.get(coordinate)?.size ?? 0) > 1,
        showCaveQid: system?.showCaveQid,
      }),
      group,
    );
    const audit = auditClassForCode(result.code);
    for (const cave of group) {
      cave.auditCode = result.code;
      cave.auditKey = audit.key;
      cave.auditReason = result.reason;
    }
    if (system) {
      system.auditCode = result.code;
      system.auditKey = audit.key;
      system.auditReason = result.reason;
      system.spreadKm = result.spreadKm;
    }
  }
}

/** Keys in the previous snapshot, for a plain added/removed count. */
async function readPreviousKeys() {
  const keys = new Set();
  try {
    const files = await readdir(OUT_DIR);
    for (const file of files.filter((name) => name.endsWith(".json"))) {
      const rows = JSON.parse(await readFile(path.join(OUT_DIR, file), "utf8"));
      for (const row of rows) keys.add(String(row[1]));
    }
  } catch {
    // First run: there is no previous snapshot to compare against.
  }
  return keys;
}

async function main() {
  const featureSets = [];
  for (const url of SOURCES) {
    const features = await fetchSource(url);
    console.log(`${url}: ${features.length} features`);
    featureSets.push(features);
  }

  const all = featureSets.flat();
  const { caves, skipped, systems } = buildCaves(all);

  let accessSnapshot;
  try {
    accessSnapshot = JSON.parse(await readFile(ACCESS_FILE, "utf8"));
  } catch (error) {
    throw new Error(
      `Cannot read ${ACCESS_FILE}; run npm run sync:cave-access first (${error.message}).`,
    );
  }
  if (!Array.isArray(accessSnapshot.records)) {
    throw new Error(`${ACCESS_FILE}: no show-cave records`);
  }
  const access = applyCaveAccess({
    caves,
    systems,
    snapshot: accessSnapshot,
    bucketOf,
    allowAdditions: true,
  });
  applyCaveAudit(caves, systems);

  const countries = new Set(caves.map((cave) => cave.country));
  const named = caves.filter((cave) => cave.name).length;
  const withOsmId = caves.filter((cave) => cave.osmId !== null).length;
  const withLinks = caves.filter(
    (cave) =>
      cave.osmId !== null || cave.website || cave.wikipedia || cave.wikidata,
  ).length;
  const multiEntrance = systems.filter((system) => system.count > 1).length;
  const withDirectData = caves.filter(
    (cave) =>
      cave.website ||
      cave.operator ||
      cave.openingHours ||
      cave.phone ||
      cave.address ||
      cave.wheelchair ||
      cave.capacity !== null,
  ).length;
  const auditSummary = summarizeCaveAudit(caves, systems);

  if (caves.length < MIN_EXPECTED_CAVES) {
    throw new Error(
      `Only ${caves.length} cave entrances were found; refusing to replace the catalogue (minimum ${MIN_EXPECTED_CAVES}).`,
    );
  }
  if (systems.length < MIN_EXPECTED_SYSTEMS) {
    throw new Error(
      `Only ${systems.length} cave records were found; refusing to replace the catalogue (minimum ${MIN_EXPECTED_SYSTEMS}).`,
    );
  }
  if (multiEntrance < MIN_EXPECTED_MULTI_ENTRANCE) {
    throw new Error(
      `Only ${multiEntrance} caves have more than one entrance; refusing to replace the catalogue.`,
    );
  }
  if (countries.size < MIN_EXPECTED_COUNTRIES) {
    throw new Error(
      `Only ${countries.size} countries were found; refusing to replace the catalogue (minimum ${MIN_EXPECTED_COUNTRIES}).`,
    );
  }
  if (named < 40_000) {
    throw new Error(
      `Only ${named} cave entrances are named; refusing to replace the catalogue.`,
    );
  }
  if (withOsmId < 50_000) {
    throw new Error(
      `Only ${withOsmId} cave entrances carry an OSM id; refusing to replace the catalogue.`,
    );
  }
  if (auditSummary.publishedSystems < MIN_EXPECTED_PUBLISHED) {
    throw new Error(
      `Only ${auditSummary.publishedSystems} cave records are openly accessible and pass the audit; refusing to replace the catalogue (minimum ${MIN_EXPECTED_PUBLISHED}).`,
    );
  }

  const keys = new Set();
  const slugs = new Set();
  const systemKeys = new Set(systems.map((system) => system.key));
  for (const cave of caves) {
    if (keys.has(cave.key)) throw new Error(`${cave.key}: duplicate key`);
    keys.add(cave.key);
    const slug = `${cave.name || "cave"}-${cave.key}`;
    if (slugs.has(slug)) throw new Error(`${slug}: duplicate slug`);
    slugs.add(slug);
    if (!cave.systemKey || !systemKeys.has(cave.systemKey)) {
      throw new Error(`${cave.key}: missing cave record ${cave.systemKey}`);
    }
    if (!cave.systemName) throw new Error(`${cave.key}: missing cave name`);
    if (!cave.systemBuckets.includes(bucketOf(cave.key))) {
      throw new Error(`${cave.key}: its own bucket is not in the cave record`);
    }
    if (!Number.isInteger(cave.auditCode) || cave.auditCode < 0 || cave.auditCode > 6) {
      throw new Error(`${cave.key}: missing audit classification`);
    }
    if (!Number.isInteger(cave.accessCode) || cave.accessCode < 0 || cave.accessCode > 2) {
      throw new Error(`${cave.key}: missing access classification`);
    }
  }

  const previousKeys = await readPreviousKeys();
  const currentKeys = new Set(caves.map((cave) => cave.key));
  const added = caves.filter((cave) => !previousKeys.has(cave.key)).length;
  const removed = [...previousKeys].filter((key) => !currentKeys.has(key)).length;

  const buckets = Array.from({ length: BUCKET_COUNT }, () => []);
  for (const cave of caves) {
    buckets[bucketOf(cave.key)].push([
      cave.name,
      cave.key,
      cave.country,
      cave.lat,
      cave.lon,
      cave.elevationM,
      cave.description,
      cave.altNames,
      cave.website,
      cave.wikipedia,
      cave.wikidata,
      cave.osmType,
      cave.osmId,
      cave.operator,
      cave.openingHours,
      cave.phone,
      cave.address,
      cave.wheelchair,
      cave.capacity,
      cave.systemKey,
      cave.systemBuckets,
      cave.systemName,
      cave.auditCode,
      cave.accessCode,
      cave.accessReason ?? null,
      cave.accessQid ?? null,
    ]);
  }

  await mkdir(OUT_DIR, { recursive: true });
  for (let index = 0; index < buckets.length; index += 1) {
    const body =
      "[\n" +
      buckets[index].map((row) => JSON.stringify(row)).join(",\n") +
      (buckets[index].length ? "\n" : "") +
      "]\n";
    await writeFile(path.join(OUT_DIR, `${index}.json`), body, "utf8");
  }

  const generatedAt = new Date().toISOString().slice(0, 10);
  await writeFile(
    META_FILE,
    renderCaveMeta({
      generatedAt,
      count: caves.length,
      named,
      countries: countries.size,
      withOsmId,
      withLinks,
      systems: systems.length,
      multiEntrance,
      withDirectData,
      publishedEntrances: auditSummary.publishedEntrances,
      publishedSystems: auditSummary.publishedSystems,
      publishedCountries: auditSummary.publishedCountries,
      classes: auditSummary.classes,
      publishedClasses: auditSummary.publishedClasses,
      access: auditSummary.access,
      accessVersion: ACCESS_VERSION,
      showCaveItems: accessSnapshot.counts?.records ?? accessSnapshot.records.length,
      showCaveLinked: access.stats.linkedSystems,
      showCaveAdded: access.stats.additions,
      showCaveUnresolved: access.stats.unresolved,
      showCaveExcludedNonCave: access.stats.excludedNonCave,
      showCaveRenamed: access.stats.renamedSystems,
      accessCheckedAt: accessSnapshot.generatedAt ?? generatedAt,
      auditVersion: AUDIT_VERSION,
      bucketCount: BUCKET_COUNT,
    }),
    "utf8",
  );

  console.log(
    `Wrote ${caves.length} cave entrances across ${BUCKET_COUNT} buckets (${countries.size} countries, ${named} named, ${withOsmId} with OSM ids, ${withLinks} with a source link, ${withDirectData} with visitor data).`,
  );
  console.log(
    `Grouped them into ${systems.length} cave records; ${multiEntrance} have more than one mapped entrance.`,
  );
  console.log(
    `Access: ${auditSummary.access.open.systems} open, ${auditSummary.access.unknown.systems} unknown, ${auditSummary.access.closed.systems} closed; show caves ${access.stats.linkedSystems} linked, ${access.stats.additions} added, ${access.stats.unresolved} unresolved.`,
  );
  console.log(
    `Published ${auditSummary.publishedSystems} openly accessible cave records (${auditSummary.publishedEntrances} entrances, ${auditSummary.publishedCountries} countries); ${systems.length - auditSummary.publishedSystems} records are suppressed for review.`,
  );
  console.log(`New: ${added}. Removed: ${removed}.`);
  console.log(
    `Skipped ${skipped} malformed features. Generated ${generatedAt}.`,
  );
  console.log(
    `Existing shards: ${(await readdir(OUT_DIR)).filter((file) => file.endsWith(".json")).length}.`,
  );
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
