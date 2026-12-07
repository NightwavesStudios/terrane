#!/usr/bin/env node
/**
 * Adventure Projects access probe and collector.
 *
 * `--probe` calls each documented API endpoint once and writes an exact,
 * redacted request/response transcript. It never writes catalogue records.
 *
 * `--sync` requires a key per source. It collects only records the API returns,
 * normalises them into the activity catalogue, and refuses to treat an API
 * error as an empty result. Without keys it refuses to publish anything.
 *
 * Usage:
 *   npm run probe:adventure-projects
 *   MOUNTAIN_PROJECT_API_KEY=... npm run sync:adventure-projects
 *   npm run sync:adventure-projects -- --source hiking-project --grid 4
 */
import { execFileSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import {
  ADVENTURE_PROJECTS_SOURCES,
  collectAdventureProjectSource,
  coverageCells,
  dedupeAdventureProjectRecords,
  keyForSource,
  requestAdventureProjects,
} from "./lib/adventure-projects.mjs";

const ACCESS_FILE = "data/adventure-projects-access.json";
const ACTIVITY_FILE = "data/activity-adventure-projects.json";
const REPORT_FILE = "data/adventure-projects-report.json";
const EXISTING_FILES = [
  "data/activity-places.json",
  "data/activity-osm-places.json",
  ACTIVITY_FILE,
];
const args = process.argv.slice(2);
const has = (flag) => args.includes(flag);
const valueOf = (flag, fallback) => {
  const index = args.indexOf(flag);
  return index >= 0 && args[index + 1] ? args[index + 1] : fallback;
};
const selectedSources = (() => {
  const requested = valueOf("--source", "");
  if (!requested) return ADVENTURE_PROJECTS_SOURCES;
  const ids = new Set(requested.split(",").map((value) => value.trim()));
  return ADVENTURE_PROJECTS_SOURCES.filter((source) => ids.has(source.id));
})();

if (!selectedSources.length) {
  console.error("No Adventure Projects source matched --source.");
  process.exit(2);
}

function readJson(file) {
  return JSON.parse(readFileSync(file, "utf8"));
}

function loadExistingPlaces() {
  return EXISTING_FILES.filter((file) => existsSync(file)).flatMap((file) => {
    const data = readJson(file);
    return Array.isArray(data?.places) ? data.places : [];
  });
}

function loadExistingAdventurePlaces() {
  if (!existsSync(ACTIVITY_FILE)) return [];
  const data = readJson(ACTIVITY_FILE);
  return Array.isArray(data?.places) ? data.places : [];
}

function writeJson(file, value) {
  mkdirSync(path.dirname(file), { recursive: true });
  const temporary = `${file}.tmp`;
  writeFileSync(temporary, `${JSON.stringify(value, null, 2)}\n`);
  renameSync(temporary, file);
}

function sourceKeyState(source) {
  return {
    keyEnv: source.env,
    keyPresent: Boolean(keyForSource(source)),
  };
}

async function probe() {
  const checkedAt = new Date().toISOString();
  const sources = [];
  /* A probe always covers all five named sources; --source is for a keyed
     sync, not for writing a partial access table into the Data page. */
  for (const source of ADVENTURE_PROJECTS_SOURCES) {
    const key = keyForSource(source);
    const result = await requestAdventureProjects(source, {
      lat: 40.0274,
      lon: -105.2519,
      maxDistance: 10,
      maxResults: 1,
      key,
    });
    sources.push({
      id: source.id,
      label: source.label,
      docsUrl: source.docsUrl,
      endpoint: source.endpoint,
      ...sourceKeyState(source),
      ...result,
      note: key
        ? "A key was present for this probe."
        : `No ${source.env} is set in this environment.`,
    });
    console.log(
      `${source.label}: ${result.response?.status ?? "network error"} ${result.access} (${result.recordCount} record${result.recordCount === 1 ? "" : "s"})`,
    );
  }

  writeJson(ACCESS_FILE, {
    version: 1,
    checkedAt,
    purpose:
      "Live access probe for the five Adventure Projects Data API endpoints. Request keys are redacted; response bodies and selected headers are recorded exactly. Cookies are deliberately omitted.",
    sources,
  });
  console.log(`Wrote ${ACCESS_FILE}.`);
}

async function sync() {
  const keyed = selectedSources.filter((source) => keyForSource(source));
  if (!keyed.length) {
    console.error(
      "No Adventure Projects API key is set. Refusing to invent records or substitute another dataset.",
    );
    for (const source of selectedSources) {
      console.error(`  ${source.label}: ${source.env}`);
    }
    process.exitCode = 2;
    return;
  }

  const gridStep = Number(valueOf("--grid", "4"));
  const maxCells = Number(valueOf("--max-cells", "0"));
  const delayMs = Number(valueOf("--delay", "250"));
  const maxRequests = Number(valueOf("--max-requests", "20000"));
  const allCells = coverageCells({ step: gridStep });
  const cells = maxCells > 0 ? allCells.slice(0, maxCells) : allCells;

  if (has("--dry-run")) {
    console.log(
      `${selectedSources.length} source(s), ${cells.length} grid cells at ${gridStep}°, ${keyed.length} key(s) present.`,
    );
    return;
  }

  const previous = loadExistingAdventurePlaces();
  const bySource = new Map();
  for (const place of previous) {
    const id = place.adventureProjects?.source;
    if (!id) continue;
    const list = bySource.get(id) ?? [];
    list.push(place);
    bySource.set(id, list);
  }

  const existingPlaces = loadExistingPlaces().filter((place) => {
    const sourceId = place.adventureProjects?.source;
    return !sourceId || !keyed.some((source) => source.id === sourceId);
  });

  const coverage = [];
  for (const source of selectedSources) {
    const key = keyForSource(source);
    if (!key) {
      coverage.push({
        source: source.id,
        label: source.label,
        status: "credential-required",
        keyEnv: source.env,
        records: bySource.get(source.id)?.length ?? 0,
        fetched: 0,
        duplicates: 0,
        errors: [],
      });
      continue;
    }

    console.log(`Collecting ${source.label} over ${cells.length} cells…`);
    const collected = await collectAdventureProjectSource(source, {
      key,
      cells,
      delayMs,
      maxRequests,
      onProgress: ({ returned }) => {
        if (returned >= 500) console.log(`  saturated cell: ${returned} records`);
      },
    });
    const deduped = dedupeAdventureProjectRecords(collected.records, existingPlaces);
    const previousRecords = bySource.get(source.id) ?? [];
    const preservePrevious = collected.errors.length > 0 && previousRecords.length > 0;
    if (!preservePrevious) bySource.set(source.id, deduped.accepted);
    coverage.push({
      source: source.id,
      label: source.label,
      status: preservePrevious ? "preserved-previous" : collected.status,
      keyEnv: source.env,
      records: preservePrevious ? previousRecords.length : deduped.accepted.length,
      fetched: collected.records.length,
      duplicates: deduped.duplicates.length,
      rejected: collected.rejected.length,
      cells: collected.cells,
      requests: collected.requests,
      saturated: collected.saturated,
      errors: collected.errors,
    });
    console.log(
      `  ${source.label}: ${collected.records.length} fetched, ${deduped.accepted.length} new, ${deduped.duplicates.length} existing, ${collected.rejected.length} rejected`,
    );
    for (const duplicate of deduped.duplicates.slice(0, 5)) {
      console.log(`    duplicate ${duplicate.slug} -> ${duplicate.duplicateOf}`);
    }
  }

  const places = [...bySource.values()].flat();
  if (!places.length) {
    console.error("No records were fetched; leaving the existing active file untouched.");
    process.exitCode = 1;
    return;
  }

  const checkedAt = new Date().toISOString();
  writeJson(ACTIVITY_FILE, {
    version: 1,
    checkedAt,
    generator: "scripts/sync-adventure-projects.mjs",
    attribution:
      "Adventure Projects Data API records, collected with a source API key and kept as source-only activity evidence.",
    places,
  });

  const report = {
    version: 1,
    checkedAt,
    activated: selectedSources.filter((source) => keyForSource(source)).length,
    totalPlaces: places.length,
    coverage,
  };
  writeJson(REPORT_FILE, report);
  console.log(`Wrote ${places.length.toLocaleString("en-US")} records to ${ACTIVITY_FILE}.`);

  if (!has("--no-build")) {
    execFileSync(process.execPath, ["scripts/build-activity-bundles.mjs"], {
      stdio: "inherit",
    });
  }
}

if (has("--probe") || !has("--sync")) {
  await probe();
} else {
  await sync();
}
