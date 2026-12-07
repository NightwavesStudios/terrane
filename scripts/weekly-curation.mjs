#!/usr/bin/env node
/**
 * The weekly operator job.
 *
 * It is deliberately three separate steps:
 *
 *   1. collect new activity candidates (review material only, never published);
 *   2. resolve doability for the whole catalogue and write the client gate;
 *   3. regenerate and validate the shipped POI payloads.
 *
 * Both steps use the existing rate-limited source checker or the doability
 * checker's 140 ms shared rate limit. The doability step reuses the URL cache
 * within --max-age-days, so rerunning the command is incremental and safe.
 *
 * A scheduled run must be full. --offline, --max-urls and --only are debug
 * bounds: the verification step reports every unvisited record as unverified,
 * refuses to write a client gate and fails the job. The summary records the
 * verified and unverified totals either way.
 *
 * Usage:
 *   npm run curate:weekly
 *   npm run curate:weekly -- --skip-collect
 *   npm run curate:weekly -- --force
 *   ACTIVITY_CURATION_LIMIT=10 npm run curate:weekly
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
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
    return true;
  } catch (error) {
    steps.push({
      label,
      status: "failed",
      durationMs: Date.now() - begin,
      error: error instanceof Error ? error.message : String(error),
    });
    console.error(`[weekly] ${label} failed`);
    return false;
  }
}

if (!skipCollect) {
  run("Collect activity candidates (review only)", "scripts/curate-activity-candidates.mjs");
} else {
  steps.push({ label: "Collect activity candidates (review only)", status: "skipped" });
}

const verified = run(
  "Verify doability across the catalogue",
  "scripts/verify-poi-doability.mjs",
  passthrough,
);
if (verified) {
  run("Publish and validate the shipped POI dataset", "scripts/publish-pois.mjs");
} else {
  steps.push({
    label: "Publish and validate the shipped POI dataset",
    status: "skipped",
    error: "doability verification did not produce a gate; the previous gate stays shipped",
  });
}

function optionalJson(file) {
  try {
    return JSON.parse(readFileSync(file, "utf8"));
  } catch {
    return null;
  }
}

const verification = optionalJson("artifacts/doability-run.json");
const published = optionalJson("data/poi-publish-report.json");
const summary = {
  version: 1,
  command: "npm run curate:weekly",
  startedAt,
  finishedAt: new Date().toISOString(),
  verification: verification
    ? {
        seen: verification.totals?.seen ?? null,
        verified: verification.totals?.verified ?? null,
        unverified: verification.totals?.unverified ?? null,
        offline: verification.offline === true,
        partial: verification.partial === true,
        networkBlocked: verification.networkBlocked === true,
      }
    : null,
  published: published
    ? {
        records: published.totals?.publishedRecords ?? null,
        exactUrlCitations: published.totals?.exactUrlCitations ?? null,
        excludedNoSourceUrl: published.totals?.excludedNoSourceUrl ?? null,
      }
    : null,
  steps,
};
mkdirSync("artifacts", { recursive: true });
writeFileSync(
  path.join("artifacts", "weekly-curation-summary.json"),
  `${JSON.stringify(summary, null, 2)}\n`,
  "utf8",
);

const failed = steps.filter((step) => step.status === "failed");
if (verification) {
  console.log(
    `\n[weekly] doability: ${verification.totals?.verified ?? 0} verified / ${
      verification.totals?.unverified ?? 0
    } unverified` +
      (verification.partial ? " (partial run, gate unchanged)" : ""),
  );
}
if (published) {
  console.log(
    `[weekly] shipped: ${published.totals?.publishedRecords ?? 0} records, ${
      published.totals?.exactUrlCitations ?? 0
    } exact source pages`,
  );
}
console.log(`\n[weekly] ${failed.length ? "FAILED" : "complete"} (${steps.length} steps)`);
console.log("[weekly] summary: artifacts/weekly-curation-summary.json");
console.log("[weekly] doability report: data/poi-doability-report.md");
console.log("[weekly] publish report: data/poi-publish-report.json");
if (failed.length) process.exitCode = 1;
