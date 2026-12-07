#!/usr/bin/env node
/**
 * Regenerate and validate the shipped POI dataset end to end.
 *
 * The run is deliberately offline and deterministic:
 *
 *   1. apply the climbing admission and cave access audits to the committed
 *      source snapshots;
 *   2. rebuild the activity bundles and the catalogue-wide verdicts;
 *   3. validate the client payloads themselves and write the publish report.
 *
 * Nothing is fetched, so the command can run in CI or on a schedule without a
 * network or an API key. Collection is a separate, rate-limited step:
 * `npm run curate:weekly` collects candidates and rechecks live doability, then
 * calls this command.
 *
 * Usage:
 *   npm run publish:pois
 *   node scripts/publish-pois.mjs
 */
import { execFileSync } from "node:child_process";
import path from "node:path";
import process from "node:process";
import { mkdirSync, writeFileSync } from "node:fs";

const steps = [];
const startedAt = new Date().toISOString();

function run(label, script, args = []) {
  const begin = Date.now();
  console.log(`\n[publish] ${label}`);
  try {
    execFileSync(process.execPath, [script, ...args], {
      stdio: "inherit",
      env: process.env,
    });
    steps.push({ label, status: "passed", durationMs: Date.now() - begin });
    return true;
  } catch (error) {
    steps.push({
      label,
      status: "failed",
      durationMs: Date.now() - begin,
      error: error instanceof Error ? error.message : String(error),
    });
    console.error(`[publish] ${label} failed`);
    return false;
  }
}

const audited = run(
  "Apply the climbing admission audit",
  "scripts/audit-climbing-spots.mjs",
);
const cavesAudited =
  audited &&
  run(
    "Apply the cave access and identity audit",
    "scripts/audit-caves.mjs",
  );
const verified =
  cavesAudited &&
  run(
    "Rebuild activity bundles and catalogue verdicts",
    "scripts/verify-poi-catalogue.mjs",
  );
const gated =
  verified &&
  run(
    "Apply the doability gate to shipped activity payloads",
    "scripts/apply-doability-gate.mjs",
  );
const validated =
  gated &&
  run(
    "Validate shipped POI payloads",
    "scripts/validate-published-pois.mjs",
  );
const gateChecked =
  validated &&
  run(
    "Verify every shipped record has positive doability evidence",
    "scripts/verify-shipped-doability.mjs",
  );

const summary = {
  version: 1,
  command: "npm run publish:pois",
  startedAt,
  finishedAt: new Date().toISOString(),
  steps,
  report: "data/poi-publish-report.json",
};
mkdirSync("artifacts", { recursive: true });
writeFileSync(
  path.join("artifacts", "publish-pois-summary.json"),
  `${JSON.stringify(summary, null, 2)}\n`,
  "utf8",
);

const failed = steps.filter((step) => step.status === "failed");
console.log(`\n[publish] ${failed.length ? "FAILED" : "complete"} (${steps.length} steps)`);
console.log("[publish] summary: artifacts/publish-pois-summary.json");
console.log("[publish] report: data/poi-publish-report.json");
if (!gateChecked || failed.length) process.exitCode = 1;
