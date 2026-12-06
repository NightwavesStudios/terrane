#!/usr/bin/env node
/**
 * The weekly operator job.
 *
 * It is deliberately two separate steps:
 *
 *   1. collect new activity candidates (review material only, never published);
 *   2. resolve doability for the whole catalogue and write the client gate.
 *
 * Both steps use the existing rate-limited source checker or the doability
 * checker's 140 ms shared rate limit. The doability step reuses the URL cache
 * within --max-age-days, so rerunning the command is incremental and safe.
 *
 * Usage:
 *   npm run curate:weekly
 *   npm run curate:weekly -- --skip-collect
 *   npm run curate:weekly -- --force
 *   ACTIVITY_CURATION_LIMIT=10 npm run curate:weekly
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import process from "node:process";

const args = process.argv.slice(2);
const skipCollect = args.includes("--skip-collect");
const passthrough = args.filter(
  (arg) =>
    arg === "--force" ||
    arg === "--offline" ||
    arg.startsWith("--max-age-days=") ||
    arg.startsWith("--max-urls="),
);
const startedAt = new Date().toISOString();
const steps = [];

function run(label, script, scriptArgs = []) {
  const begin = Date.now();
  console.log(`\n[weekly] ${label}`);
  try {
    execFileSync(process.execPath, [script, ...scriptArgs], {
      stdio: "inherit",
      env: process.env,
    });
    steps.push({
      label,
      status: "passed",
      durationMs: Date.now() - begin,
    });
  } catch (error) {
    steps.push({
      label,
      status: "failed",
      durationMs: Date.now() - begin,
      error: error instanceof Error ? error.message : String(error),
    });
    console.error(`[weekly] ${label} failed`);
  }
}

if (!skipCollect) {
  run("Collect activity candidates (review only)", "scripts/curate-activity-candidates.mjs");
} else {
  steps.push({ label: "Collect activity candidates (review only)", status: "skipped" });
}

run("Verify doability across the catalogue", "scripts/verify-poi-doability.mjs", passthrough);

const summary = {
  version: 1,
  command: "npm run curate:weekly",
  startedAt,
  finishedAt: new Date().toISOString(),
  steps,
};
mkdirSync("artifacts", { recursive: true });
writeFileSync(
  path.join("artifacts", "weekly-curation-summary.json"),
  `${JSON.stringify(summary, null, 2)}\n`,
  "utf8",
);

const failed = steps.filter((step) => step.status === "failed");
console.log(`\n[weekly] ${failed.length ? "FAILED" : "complete"} (${steps.length} steps)`);
console.log("[weekly] summary: artifacts/weekly-curation-summary.json");
console.log("[weekly] doability report: data/poi-doability-report.md");
if (failed.length) process.exitCode = 1;
