#!/usr/bin/env node
/**
 * Fail when a built or shipped tree is older than the raw data it comes from.
 *
 * Each check names the raw inputs in `data/` and the generated output in
 * `src/data/` (shipped, committed) or `public/data/` (built, served). The
 * comparison uses the generation date each file declares in its own metadata
 * (`generatedAt`, `generated`, `checkedAt`, `verifiedAt`). A directory or a
 * file without a declared date falls back to its modification time, and the
 * line says so: a fresh clone gives every file the checkout time, so the
 * declared date is the only useful evidence there.
 *
 * A generated file passes when its date is the same day or later than the
 * newest raw input. A date-only value is compared by calendar day; two full
 * timestamps are compared exactly.
 *
 * Datasets whose raw snapshot is a working cache rather than a committed tree
 * (the ferrata and alpine harvests, the climbing hierarchy store) cannot be
 * compared offline. They are printed as "not compared" with the reason.
 *
 * Usage:
 *   npm run check:data-fresh
 */
import { readFileSync, statSync, existsSync } from "node:fs";
import path from "node:path";
import process from "node:process";

const ROOT = process.cwd();
const DAY = 24 * 60 * 60 * 1000;

/** Raw `data/` inputs -> the built or shipped file they produce. */
const CHECKS = [
  {
    name: "Activity places",
    stage: "built",
    raw: [
      "data/activity-places.json",
      "data/activity-osm-places.json",
      "data/activity-meta.json",
    ],
    generated: ["public/data/activity/mountains-trails/0.json"],
  },
  {
    name: "Climbing spots",
    stage: "shipped",
    raw: ["data/climbing-verification.json", "data/climbing-audit-report.json"],
    generated: ["src/data/climbingSpotsMeta.ts"],
  },
  {
    name: "Caves",
    stage: "shipped",
    raw: ["data/cave-access.json", "data/cave-audit-report.json"],
    generated: ["src/data/cavesMeta.ts"],
  },
  {
    name: "Doability manifest",
    stage: "built",
    raw: ["data/poi-doability-report.json"],
    generated: ["public/data/verification.json"],
  },
];

/** Datasets with no committed raw snapshot to compare against. */
const NOT_COMPARED = [
  {
    name: "Climbing hierarchy export",
    generated: "src/data/climbing/",
    reason: "the raw store lives in the gitignored .cache/climbing/",
  },
  {
    name: "Ferrata routes",
    generated: "src/data/ferrata/",
    reason: "the raw harvest lives in the gitignored .cache/ferrata/",
  },
  {
    name: "Alpine objectives",
    generated: "src/data/alpine/",
    reason: "the raw harvest lives in the gitignored .cache/alpine/",
  },
];

const DATE_KEYS = ["generatedAt", "generated", "checkedAt", "verifiedAt", "fetchedAt"];

function declaredDate(file) {
  const text = readFileSync(file, "utf8");
  if (file.endsWith(".json")) {
    let value;
    try {
      value = JSON.parse(text);
    } catch {
      return null;
    }
    if (!value || typeof value !== "object" || Array.isArray(value)) return null;
    for (const key of DATE_KEYS) {
      if (typeof value[key] === "string" && value[key]) return value[key].trim();
    }
    return null;
  }
  const match = new RegExp(`(?:${DATE_KEYS.join("|")})\\s*:\\s*"([^"]+)"`).exec(text);
  return match ? match[1].trim() : null;
}

function resolve(relative) {
  return path.join(ROOT, relative);
}

/** Newest declared date, or the modification time, for one path. */
function newestDate(relative) {
  const target = resolve(relative);
  if (!existsSync(target)) {
    return { date: null, source: "missing", label: "missing" };
  }
  if (statSync(target).isDirectory()) {
    return { date: new Date(statSync(target).mtimeMs).toISOString(), source: "mtime", label: "mtime" };
  }
  const declared = declaredDate(target);
  if (declared) return { date: declared, source: "declared", label: "declared" };
  return { date: new Date(statSync(target).mtimeMs).toISOString(), source: "mtime", label: "mtime" };
}

function newestOf(paths) {
  let best = null;
  for (const relative of paths) {
    const found = newestDate(relative);
    if (!found.date) {
      return { ...found, path: relative };
    }
    if (!best || Date.parse(found.date) > Date.parse(best.date)) {
      best = { ...found, path: relative };
    }
  }
  return best;
}

function isDateOnly(value) {
  return /^\d{4}-\d{2}-\d{2}$/.test(value);
}

function utcDay(value) {
  const time = Date.parse(isDateOnly(value) ? `${value}T00:00:00.000Z` : value);
  return Number.isNaN(time) ? null : Math.floor(time / DAY);
}

/** True when `generated` is older than `raw`. */
function isOlder(generated, raw) {
  if (isDateOnly(generated) || isDateOnly(raw)) {
    const a = utcDay(generated);
    const b = utcDay(raw);
    if (a === null || b === null) return false;
    return a < b;
  }
  const a = Date.parse(generated);
  const b = Date.parse(raw);
  if (Number.isNaN(a) || Number.isNaN(b)) return false;
  return a < b;
}

const shown = (value) => (isDateOnly(value) ? value : value.slice(0, 10));

let failed = false;

console.log("Data freshness: a built or shipped tree must not be older than its raw data.");

for (const check of CHECKS) {
  const raw = newestOf(check.raw);
  if (!raw.date) {
    console.log(`::error title=${check.name}::Raw input ${raw.path} is missing`);
    console.log(`${check.name} (${check.stage}): raw input ${raw.path} is missing — FAILED`);
    failed = true;
    continue;
  }

  for (const generated of check.generated) {
    const built = newestDate(generated);
    if (!built.date) {
      console.log(`::error title=${check.name}::Generated file ${generated} is missing`);
      console.log(`${check.name} (${check.stage}): ${generated} is missing — FAILED`);
      failed = true;
      continue;
    }
    const stale = isOlder(built.date, raw.date);
    const state = stale ? "STALE" : "fresh";
    console.log(
      `${check.name} (${check.stage}): raw ${shown(raw.date)} (${raw.path}, ${raw.label}) -> ` +
        `generated ${shown(built.date)} (${generated}, ${built.label}) — ${state}`,
    );
    if (stale) {
      console.log(
        `::error title=${check.name}::${generated} is older than ${raw.path}; regenerate it from the raw data`,
      );
      failed = true;
    }
  }
}

for (const skipped of NOT_COMPARED) {
  console.log(`not compared: ${skipped.name} (${skipped.generated}) — ${skipped.reason}`);
}

console.log(failed ? "Data freshness: FAILED" : "Data freshness: every generated tree is current.");
if (failed) process.exitCode = 1;
