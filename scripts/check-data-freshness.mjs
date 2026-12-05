/**
 * Fail when a scheduled catalogue refresh has stopped landing.
 *
 * The sync workflows write a generated date into each meta file. If OpenBeta or
 * the cave extract changes but no workflow runs, the site keeps serving the old
 * snapshot with no visible warning. This check is the alarm: the daily spot
 * snapshot may be at most three days old, the weekly cave snapshot at most 45
 * days (its upstream extract is monthly).
 */
import { appendFile, readFile } from "node:fs/promises";
import process from "node:process";

const DAY = 24 * 60 * 60 * 1000;

const CHECKS = [
  {
    name: "Climbing spots",
    meta: "src/data/climbingSpotsMeta.ts",
    source: "OpenBeta",
    maxAgeDays: 3,
  },
  {
    name: "Climbing verification",
    meta: "src/data/climbingSpotsMeta.ts",
    source: "English Wikipedia and Wikidata",
    maxAgeDays: 45,
    field: "verifiedAt",
    countField: "verified",
  },
  {
    name: "Caves",
    meta: "src/data/cavesMeta.ts",
    source: "Cave World Map (OpenStreetMap)",
    maxAgeDays: 45,
  },
];

function field(text, key) {
  const match = new RegExp(`^\\s*${key}:\\s*("?)([^",\\n]+)\\1`, "m").exec(text);
  return match?.[2]?.trim() ?? null;
}

const now = new Date();
const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
const lines = [];
let failed = false;

for (const check of CHECKS) {
  const text = await readFile(check.meta, "utf8");
  const generatedAt = field(text, check.field ?? "generatedAt");
  const count = Number(field(text, check.countField ?? "count"));
  const generated = generatedAt
    ? Date.parse(`${generatedAt}T00:00:00.000Z`)
    : Number.NaN;

  if (!generatedAt || Number.isNaN(generated)) {
    console.log(
      `::error title=${check.name}::No valid generatedAt in ${check.meta}`,
    );
    lines.push(`${check.name}: no generated date — FAILED`);
    failed = true;
    continue;
  }

  const ageDays = Math.floor((today - generated) / DAY);
  const stale = ageDays > check.maxAgeDays;
  const counted = Number.isFinite(count) && count > 0;
  const state = stale ? "STALE" : "fresh";

  console.log(
    `${check.name}: ${count.toLocaleString("en-US")} records, generated ${generatedAt}, ` +
      `${ageDays} day(s) old, limit ${check.maxAgeDays} — ${state} (${check.source})`,
  );
  lines.push(
    `${check.name}: ${count.toLocaleString("en-US")} records · generated ${generatedAt} · ` +
      `${ageDays} day(s) old (limit ${check.maxAgeDays}) — ${state}`,
  );

  if (!counted) {
    console.log(`::error title=${check.name}::Snapshot count is missing or zero`);
    failed = true;
  }
  if (stale) {
    console.log(
      `::error title=${check.name}::Snapshot is ${ageDays} days old (limit ${check.maxAgeDays}); the scheduled sync is not landing`,
    );
    failed = true;
  }
}

if (process.env.GITHUB_STEP_SUMMARY) {
  await appendFile(
    process.env.GITHUB_STEP_SUMMARY,
    `## Data freshness\n\n${lines.map((line) => `- ${line}`).join("\n")}\n`,
  );
}

if (failed) process.exitCode = 1;
