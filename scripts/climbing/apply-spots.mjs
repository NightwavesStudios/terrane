#!/usr/bin/env node
/**
 * Audit the new climbing source rows and write the app's spot shards.
 *
 * The rows come from `python3 scripts/climbing/app_spots.py`, which reads the
 * hierarchy store built from the OpenBeta area tree and every Geofabrik
 * extract. This script applies the same admission, verification, duplicate and
 * citation audit the OpenBeta sync uses, then writes the shards, the generated
 * meta module and the audit report. No gate is relaxed here.
 *
 * Usage: node scripts/climbing/apply-spots.mjs
 */
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";

const STYLE_DISCIPLINE = {
  bouldering: "bouldering",
  deepwatersolo: "bouldering",
  sport: "sport-climbing",
  tr: "sport-climbing",
  trad: "trad-climbing",
  aid: "trad-climbing",
  ice: "ice-climbing",
  mixed: "mixed-climbing",
  multipitch: "multi-pitch-climbing",
  alpine: "alpine-climbing",
  snow: "alpine-climbing",
};
import path from "node:path";
import process from "node:process";
import { auditClimbingRows, writeClimbingOutputs } from "../lib/climbing-audit.mjs";

const ROOT = process.cwd();
const ROWS_FILE = path.join(ROOT, ".cache", "climbing", "spot-rows.json");
const VERIFICATION_FILE = path.join(ROOT, "data", "climbing-verification.json");

const rows = JSON.parse(readFileSync(ROWS_FILE, "utf8"));
const verification = JSON.parse(readFileSync(VERIFICATION_FILE, "utf8"));

const sourceKeys = new Set(rows.map((row) => row[1]));
const verificationForAudit = {
  ...verification,
  records: Object.fromEntries(
    Object.entries(verification.records ?? {}).filter(([key]) =>
      sourceKeys.has(key),
    ),
  ),
};

const audit = auditClimbingRows(rows, verificationForAudit);
/* A source deletion is not a floating verification key. The weekly pass does
   the full recheck; this keeps the snapshot resolvable until then, exactly as
   the OpenBeta sync does. */
const droppedVerificationKeys =
  Object.keys(verification.records ?? {}).length -
  Object.keys(verificationForAudit.records).length;
if (droppedVerificationKeys > 0) {
  const byReason = {};
  for (const record of Object.values(verificationForAudit.records)) {
    byReason[record.reason] = (byReason[record.reason] ?? 0) + 1;
  }
  const pruned = {
    ...verificationForAudit,
    counts: {
      ...verification.counts,
      spots: audit.counts.total,
      published: audit.counts.published,
      verified: Object.keys(verificationForAudit.records).length,
      recorded: audit.counts.recorded,
      activityContainers: audit.counts.activityContainers,
      sourceOnly: audit.counts.sourceOnly,
      byReason,
    },
  };
  writeFileSync(
    VERIFICATION_FILE,
    `${JSON.stringify(pruned, null, 2)}\n`,
    "utf8",
  );
  console.log(
    `Pruned ${droppedVerificationKeys} verification keys that no longer resolve to a source row.`,
  );
}

if (audit.failedChecks.length) {
  console.error(
    `The climbing audit failed: ${audit.failedChecks
      .map(([check, count]) => `${check}=${count}`)
      .join(", ")}`,
  );
  process.exitCode = 1;
} else {
  await writeClimbingOutputs(audit);
  pruneDoabilityManifest(audit.auditedRows);
  /* Finish with the committed audit entry point. It re-reads the shards, so the
     report it writes is the idempotent one `publish-pois` also writes; without
     this the two write different sample orders and counts. */
  execFileSync(process.execPath, ["scripts/audit-climbing-spots.mjs"], {
    stdio: "inherit",
  });
  const { counts } = audit;
  console.log(
    `Audited ${counts.total.toLocaleString("en-US")} source rows: ` +
      `${counts.published.toLocaleString("en-US")} published, ` +
      `${counts.suppressed.toLocaleString("en-US")} blocked, ` +
      `${counts.verified.toLocaleString("en-US")} verified, ` +
      `${counts.recorded.toLocaleString("en-US")} recorded.`,
  );
  console.log(
    `Blocked by reason: ${JSON.stringify(audit.report.suppressed.reasons)}`,
  );
}

/**
 * Drop doability evidence for places this source no longer publishes.
 *
 * The manifest is per key. A key that is no longer in the catalogue is not a
 * gate failure, it is a row the source dropped, so the evidence is pruned the
 * same way the verification snapshot is. The live recheck stays with
 * `npm run verify:doability`; this only keeps the shipped set and its manifest
 * in step.
 */
function pruneDoabilityManifest(auditedRows) {
  const file = path.join(process.cwd(), "public", "data", "verification.json");
  let manifest;
  try {
    manifest = JSON.parse(readFileSync(file, "utf8"));
  } catch {
    return;
  }
  const published = auditedRows.filter((row) => row[10] !== 0);
  const publishedKeys = new Set(published.map((row) => String(row[1])));
  const before = manifest.verified?.climbing?.length ?? 0;
  const kept = (manifest.verified?.climbing ?? []).filter((key) =>
    publishedKeys.has(String(key)),
  );

  const keptSet = new Set(kept.map(String));
  const byDiscipline = {};
  for (const row of published) {
    const verified = keptSet.has(String(row[1]));
    const top = (row[9] ?? [])
      .filter(([code, count]) => Number(count) > 0 && STYLE_DISCIPLINE[code])
      .sort((left, right) => Number(right[1]) - Number(left[1]))[0];
    const discipline = top ? STYLE_DISCIPLINE[top[0]] : "climbing";
    const entry = (byDiscipline[discipline] ??= {
      seen: 0,
      verified: 0,
      unverified: 0,
    });
    entry.seen += 1;
    if (verified) entry.verified += 1;
    else entry.unverified += 1;
  }
  manifest.verified = { ...manifest.verified, climbing: kept };
  const categories = { ...manifest.counts };
  /* The reason counts describe why the live doability pass rejected a row.
     They are the source's record of that pass, so they carry over unchanged;
     this step only re-states which keys the catalogue still ships. */
  categories.climbing = {
    seen: published.length,
    verified: kept.length,
    unverified: published.length - kept.length,
    byDiscipline,
    reasons: manifest.counts?.climbing?.reasons ?? {},
  };
  const totals = {
    seen: 0,
    verified: 0,
    unverified: 0,
  };
  for (const name of ["activity", "climbing", "cave", "peak"]) {
    const entry = categories[name];
    if (!entry) continue;
    totals.seen += entry.seen ?? 0;
    totals.verified += entry.verified ?? 0;
    totals.unverified += entry.unverified ?? 0;
  }
  manifest.counts = { ...categories, totals };
  writeFileSync(file, `${JSON.stringify(manifest, null, 2)}\n`, "utf8");

  /* The evidence file must name the same set, or the shipped gate fails on a
     verdict that has a URL but no manifest entry. */
  const evidenceFile = path.join(
    process.cwd(),
    "data",
    "poi-doability-evidence.json",
  );
  try {
    const evidence = JSON.parse(readFileSync(evidenceFile, "utf8"));
    const rows = evidence.records?.climbing;
    if (Array.isArray(rows)) {
      evidence.records.climbing = rows.filter((row) =>
        keptSet.has(String(row?.[0])),
      );
      writeFileSync(
        evidenceFile,
        `${JSON.stringify(evidence, null, 2)}\n`,
        "utf8",
      );
    }
  } catch {
    /* No evidence file: the shipped gate reports that on its own. */
  }
  console.log(
    `Pruned ${before - kept.length} doability verdicts for climbing rows the catalogue no longer publishes.`,
  );
}
