#!/usr/bin/env node
/**
 * Rebuild the client-facing activity payloads from the doability gate.
 *
 * `verify-poi-doability` verifies every source record and writes
 * public/data/verification.json. This step takes that manifest and rebuilds the
 * activity chunks, map chunks, search index and metadata with only verified
 * slugs. It is idempotent: running it twice with the same manifest produces the
 * same payloads and counts.
 *
 * Climbing and cave shards are gated when they are served/bundled (see
 * vite.config.ts) and again in the client loaders; peak records are gated in
 * src/data/catalogue.ts. This script owns the activity payloads, which are
 * materialised files in public/data/activity.
 *
 * Usage:
 *   node scripts/apply-doability-gate.mjs
 */
import path from "node:path";
import process from "node:process";
import { pathToFileURL } from "node:url";
import { buildActivityBundles } from "./build-activity-bundles.mjs";
import { readJson, writeJson } from "./lib/script-utils.mjs";

const ROOT = process.cwd();
const MANIFEST_FILE = path.join(ROOT, "public", "data", "verification.json");
const REPORT_FILE = path.join(ROOT, "data", "poi-gate-report.json");

export function applyDoabilityGate() {
  const manifest = readJson(MANIFEST_FILE);
  if (!manifest?.verified?.activity) {
    throw new Error("The doability manifest has no verified activity set.");
  }
  const verified = new Set(manifest.verified.activity);
  const build = buildActivityBundles({ doabilityGate: verified });
  const report = {
    version: 1,
    generatedAt: new Date().toISOString(),
    manifestGeneratedAt: manifest.generatedAt,
    gate: "public/data/verification.json",
    activity: {
      seen: build.published.length + build.prunedByDoability.length,
      shipped: build.published.length,
      pruned: build.prunedByDoability.length,
      groups: build.meta.groupCounts,
    },
  };
  writeJson(REPORT_FILE, report);
  return { build, manifest, report };
}

const isMain =
  process.argv[1] &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;
if (isMain) {
  try {
    const { report } = applyDoabilityGate();
    console.log(
      `Activity gate: ${report.activity.shipped.toLocaleString("en-US")} shipped / ` +
        `${report.activity.pruned.toLocaleString("en-US")} removed by doability`,
    );
    for (const [group, count] of Object.entries(report.activity.groups)) {
      console.log(`  ${group}: ${count.toLocaleString("en-US")}`);
    }
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  }
}
