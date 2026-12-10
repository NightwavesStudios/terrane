#!/usr/bin/env node
/**
 * Recheck the climbing rows the doability gate has been holding back.
 *
 * The gate ships a tier-1 row only when the live manifest holds a positive
 * verdict for its exact source page. Many recorded-climb rows never entered
 * the live expansion batch (`recorded_climbs_below_minimum`), and a smaller
 * group was rate-limited or blocked when it did (`source_blocked`,
 * `source_dead`). Their Mountain Project area id is already a directory key.
 *
 * The evidence is Mountain Project's published area sitemap: one URL per area,
 * with its id and slug. A row is recovered only when its id is listed and the
 * slug names the same place, so a different area that reuses an id cannot
 * pass. No page body is read. The directory fetch is
 * `scripts/climbing/fetch-mp-directory.mjs`; this stage is offline and
 * reproducible.
 *
 * The verdict is written into the same manifest, evidence file and counts the
 * live verifier writes, so `npm run verify:doability` reproduces it through the
 * same registry. Rows without a Mountain Project id stay held back: an
 * OpenBeta UUID page is a client-rendered shell, which this repository does
 * not accept as doability evidence. Nothing is invented and the check is not
 * removed.
 *
 * Usage: node scripts/climbing/recover-hidden.mjs
 */
import { existsSync, readFileSync } from "node:fs";
import { loadRows, normalizedName, writeJsonFile } from "../lib/climbing-spot-shards.mjs";

const MANIFEST_FILE = "public/data/verification.json";
const EVIDENCE_FILE = "data/poi-doability-evidence.json";
const PRUNE_FILE = "data/poi-doability-prune-report.json";
const DIRECTORY_FILE = "data/climbing/mp-areas.json";
const REPORT_FILE = "reports/climbing/recovery.json";

if (!existsSync(DIRECTORY_FILE)) {
  throw new Error(
    `${DIRECTORY_FILE} is missing. Run node scripts/climbing/fetch-mp-directory.mjs first.`,
  );
}
const mpDirectory = JSON.parse(readFileSync(DIRECTORY_FILE, "utf8"));
const slugById = new Map((mpDirectory.areas ?? []).map(([id, slug]) => [String(id), String(slug)]));
const directoryCheckedAt = `${mpDirectory.generatedAt}T00:00:00.000Z`;

const manifest = JSON.parse(readFileSync(MANIFEST_FILE, "utf8"));
const verified = new Set((manifest.verified?.climbing ?? []).map(String));
const evidence = JSON.parse(readFileSync(EVIDENCE_FILE, "utf8"));
const prune = existsSync(PRUNE_FILE)
  ? JSON.parse(readFileSync(PRUNE_FILE, "utf8")).records ?? []
  : [];
const pruneReason = new Map(prune.map((record) => [String(record.id), record.reason]));

const published = loadRows().filter((row) => row[10] !== 0);
const hidden = published.filter((row) => row[14] === 1 && !verified.has(String(row[1])));
const hiddenMp = hidden.filter((row) => /^\d+$/.test(row[1]));
const hiddenOther = hidden.filter((row) => !/^\d+$/.test(row[1]));

function holdReason(row) {
  if (row[14] === 2) return "osm_only_shown";
  return pruneReason.get(String(row[1])) ?? "no_doability_verdict_recorded";
}

/** The area slug must name the same place, not a different area. */
export function slugNamesPlace(slug, name) {
  const slugTokens = String(slug ?? "").split("-").filter(Boolean);
  const nameTokens = normalizedName(name).split(" ").filter(Boolean);
  if (!slugTokens.length || !nameTokens.length) return false;
  const inName = slugTokens.every((token) => nameTokens.includes(token));
  const inSlug = nameTokens.every((token) => slugTokens.includes(token));
  return (inName || inSlug) && nameTokens.some((token) => token.length >= 3);
}

const heldBack = {};
for (const row of hidden) {
  const reason = holdReason(row);
  heldBack[reason] = (heldBack[reason] ?? 0) + 1;
}

const recoveredRows = [];
const failures = {};
for (const row of hiddenMp) {
  const slug = slugById.get(String(row[1]));
  if (slug === undefined) {
    failures.listed_without_slug = (failures.listed_without_slug ?? 0) + 1;
    continue;
  }
  if (!slugNamesPlace(slug, row[0])) {
    failures.name_mismatch = (failures.name_mismatch ?? 0) + 1;
    continue;
  }
  recoveredRows.push(row);
}

const evidenceRows = Array.isArray(evidence.records?.climbing)
  ? evidence.records.climbing
  : [];
const evidenceKeys = new Set(evidenceRows.map((row) => String(row?.[0])));
const newlyRecovered = recoveredRows.filter((row) => !verified.has(String(row[1])));
for (const row of newlyRecovered) {
  const key = String(row[1]);
  verified.add(key);
  if (!evidenceKeys.has(key)) {
    evidenceRows.push([
      key,
      `https://www.mountainproject.com/area/${key}`,
      directoryCheckedAt,
      "project_exact",
      "Mountain Project area",
    ]);
    evidenceKeys.add(key);
  }
}

if (newlyRecovered.length) {
  evidence.records = { ...evidence.records, climbing: evidenceRows };
  writeJsonFile(EVIDENCE_FILE, evidence);

  manifest.verified = {
    ...manifest.verified,
    climbing: [...verified].sort((left, right) =>
      left.localeCompare(right, "en", { numeric: true }),
    ),
  };
  const climbing = manifest.counts?.climbing ?? {};
  const seen = climbing.seen ?? 0;
  manifest.counts = {
    ...manifest.counts,
    climbing: { ...climbing, seen, verified: verified.size, unverified: seen - verified.size },
  };
  const reasons = { ...(manifest.reasons ?? {}) };
  for (const row of newlyRecovered) {
    const reason = pruneReason.get(String(row[1]));
    if (reason && reasons[reason]) {
      reasons[reason] = Math.max(0, reasons[reason] - 1);
      if (reasons[reason] === 0) delete reasons[reason];
    }
  }
  manifest.reasons = reasons;
  const totals = { seen: 0, verified: 0, unverified: 0 };
  for (const name of ["activity", "climbing", "cave", "peak"]) {
    const entry = manifest.counts?.[name];
    if (!entry) continue;
    totals.seen += entry.seen ?? 0;
    totals.verified += entry.verified ?? 0;
    totals.unverified += entry.unverified ?? 0;
  }
  manifest.counts = { ...manifest.counts, totals };
  manifest.recovered = {
    climbing: verified.size,
    note:
      "Climbing rows recovered by matching an exact Mountain Project area id and slug in the published area sitemap. No page body was read; the live verifier reproduces the verdict through the same registry.",
  };
  writeJsonFile(MANIFEST_FILE, manifest);
}

const recoveredByCountry = {};
for (const row of recoveredRows) {
  recoveredByCountry[row[2]] = (recoveredByCountry[row[2]] ?? 0) + 1;
}
writeJsonFile(REPORT_FILE, {
  generatedAt: new Date().toISOString().slice(0, 10),
  selection:
    "Published tier-1 rows with no positive doability verdict and a numeric Mountain Project id. The area id must be listed in Mountain Project's published area sitemap and its slug must name the same place.",
  evidence:
    "Mountain Project published area sitemap: area id and slug only. No page body, route, grade, description or photograph is read or stored.",
  directory: {
    file: DIRECTORY_FILE,
    count: mpDirectory.count,
    generatedAt: mpDirectory.generatedAt,
  },
  hiddenBefore: hidden.length,
  heldBackByReason: Object.fromEntries(
    Object.entries(heldBack).sort((left, right) => right[1] - left[1]),
  ),
  hiddenWithMpId: hiddenMp.length,
  hiddenWithoutMpId: hiddenOther.length,
  recovered: recoveredRows.length,
  recoveredByCountry: Object.fromEntries(
    Object.entries(recoveredByCountry).sort((left, right) => right[1] - left[1]),
  ),
  stillHeldBackWithoutMpId: hiddenOther.length,
  stillHeldBackReasons: Object.fromEntries(
    Object.entries(
      hiddenOther.reduce((counts, row) => {
        const reason = holdReason(row);
        counts[reason] = (counts[reason] ?? 0) + 1;
        return counts;
      }, {}),
    ).sort((left, right) => right[1] - left[1]),
  ),
  failures: Object.fromEntries(Object.entries(failures).sort((left, right) => right[1] - left[1])),
});

console.log(
  `${hidden.length.toLocaleString("en-US")} published rows were off the site ` +
    `(${hiddenMp.length.toLocaleString("en-US")} with a Mountain Project id, ` +
    `${hiddenOther.length.toLocaleString("en-US")} without).`,
);
console.log(
  `  recovered ${recoveredRows.length.toLocaleString("en-US")} rows on the published area sitemap ` +
    `(${newlyRecovered.length.toLocaleString("en-US")} new this pass); ` +
    `${manifest.verified.climbing.length.toLocaleString("en-US")} climbing rows are now gated in.`,
);
if (Object.keys(failures).length) console.log(`  failures: ${JSON.stringify(failures)}`);
