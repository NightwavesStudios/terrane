#!/usr/bin/env node
/**
 * Print the four climbing activity counts the site renders.
 *
 * This mirrors the client exactly: a shard row is shown when the audit did not
 * block it (code !== 0) and it owns a map point. A row without a live access
 * verdict is still shown, labelled "OSM only" and ranked below a verified row.
 * Each row counts once per activity, and the source styles fold into the
 * activities the same way `src/lib/climbingActivities.ts` folds them.
 *
 * Usage: node scripts/climbing/check-spot-counts.mjs [--json]
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const verification = JSON.parse(
  readFileSync(path.join(ROOT, "public", "data", "verification.json"), "utf8"),
);
const verified = new Set(verification.verified?.climbing ?? []);

const ACTIVITY_OF_STYLE = {
  bouldering: "bouldering",
  deepwatersolo: "bouldering",
  sport: "single-pitch-climbing",
  trad: "single-pitch-climbing",
  tr: "single-pitch-climbing",
  multipitch: "multi-pitch-climbing",
  aid: "multi-pitch-climbing",
  ice: "ice-climbing",
  mixed: "ice-climbing",
};

const counts = new Map();
const weights = new Map();
const styles = new Map();
let published = 0;
let shown = 0;
let drawn = 0;
let tier1Shown = 0;
let tier1Verified = 0;
let tier2Shown = 0;
let tier3Shown = 0;

for (let bucket = 0; bucket < 32; bucket += 1) {
  const rows = JSON.parse(
    readFileSync(path.join(ROOT, "data", "climbing-spots", `${bucket}.json`), "utf8"),
  );
  for (const row of rows) {
    if (row[10] === 0) continue;
    published += 1;
    /* A section of a crag keeps its page but is not a map point or a count. */
    if (row[17] === 0) continue;
    shown += 1;
    /* The globe places only a precise point: 0,0, a missing coordinate and a
       whole-degree source default are not used for map placement. */
    if (
      Number.isFinite(row[4]) &&
      Number.isFinite(row[5]) &&
      !(row[4] === 0 && row[5] === 0) &&
      !(Number.isInteger(row[4]) && Number.isInteger(row[5]))
    ) {
      drawn += 1;
    }
    if (row[14] === 3) tier3Shown += 1;
    else if (row[14] === 2) tier2Shown += 1;
    else {
      tier1Shown += 1;
      if (verified.has(String(row[1]))) tier1Verified += 1;
    }
    const activities = new Set();
    const activityWeights = new Map();
    for (const [style, total] of row[9] ?? []) {
      if (!(total > 0)) continue;
      styles.set(style, (styles.get(style) ?? 0) + 1);
      const activity = ACTIVITY_OF_STYLE[style];
      if (!activity) continue;
      activities.add(activity);
      activityWeights.set(
        activity,
        (activityWeights.get(activity) ?? 0) + total,
      );
    }
    for (const activity of activities) {
      counts.set(activity, (counts.get(activity) ?? 0) + 1);
    }
    for (const [activity, total] of activityWeights) {
      weights.set(activity, (weights.get(activity) ?? 0) + total);
    }
  }
}

const report = JSON.parse(
  readFileSync(path.join(ROOT, "data", "climbing-audit-report.json"), "utf8"),
);
const weightTotal = [...weights.values()].reduce((sum, total) => sum + total, 0);
const shares = Object.fromEntries(
  [...weights.entries()]
    .sort((left, right) => right[1] - left[1])
    .map(([activity, total]) => [
      activity,
      weightTotal ? Number((total / weightTotal).toFixed(4)) : 0,
    ]),
);
const result = {
  generated: report.generatedAt,
  source: "src/data/climbing (OpenBeta area tree + 439 Geofabrik extracts)",
  auditedPublished: published,
  listed: shown,
  mapPoints: shown,
  drawn,
  tier1Shown,
  tier2Shown,
  tier3Shown,
  doabilityVerified: tier1Verified,
  blocked: {
    total: report.counts.suppressed,
    byReason: report.suppressed?.reasons ?? {},
  },
  activities: Object.fromEntries(
    [
      "bouldering",
      "single-pitch-climbing",
      "multi-pitch-climbing",
      "ice-climbing",
    ].map((activity) => [activity, counts.get(activity) ?? 0]),
  ),
  weights: Object.fromEntries(
    [...weights.entries()].sort((left, right) => right[1] - left[1]),
  ),
  shares,
  styles: Object.fromEntries([...styles.entries()].sort((a, b) => b[1] - a[1])),
};

if (process.argv.includes("--write")) {
  mkdirSync(path.join(ROOT, "reports", "climbing"), { recursive: true });
  writeFileSync(
    path.join(ROOT, "reports", "climbing", "app-catalogue.json"),
    `${JSON.stringify(result, null, 2)}\n`,
    "utf8",
  );
  console.log(
    `Wrote reports/climbing/app-catalogue.json: ` +
      `${published.toLocaleString("en-US")} audited, ` +
      `${shown.toLocaleString("en-US")} listed, ` +
      `${drawn.toLocaleString("en-US")} drawn ` +
      `(${tier1Shown.toLocaleString("en-US")} tier 1, ` +
      `${tier2Shown.toLocaleString("en-US")} tier 2, ` +
      `${tier3Shown.toLocaleString("en-US")} tier 3).`,
  );
} else if (process.argv.includes("--json")) {
  console.log(JSON.stringify(result, null, 2));
} else {
  console.log(
    `${published.toLocaleString("en-US")} audited rows, ` +
      `${shown.toLocaleString("en-US")} places listed, ` +
      `${drawn.toLocaleString("en-US")} drawn ` +
      `(${tier1Shown.toLocaleString("en-US")} tier 1, ` +
      `${tier2Shown.toLocaleString("en-US")} tier 2, ` +
      `${tier3Shown.toLocaleString("en-US")} tier 3):`,
  );
  for (const [activity, total] of Object.entries(result.activities)) {
    const share = ((result.shares[activity] ?? 0) * 100).toFixed(2);
    console.log(
      `  ${activity}: ${total.toLocaleString("en-US")} areas, ${share}% of climbing`,
    );
  }
}
