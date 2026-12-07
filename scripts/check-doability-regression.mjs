#!/usr/bin/env node
/**
 * Refuse to publish a gate change caused by a transient source failure.
 *
 * A cold cache can hit rate limits on sources that verified a shipped record
 * last week. Those records are still rejected for the current run, but the
 * previous app payload must not be replaced by a smaller one because a source
 * was temporarily unavailable. Permanent reasons (dead page, no doability
 * evidence, identity mismatch, below the recorded-climb threshold) may prune
 * the catalogue normally.
 *
 * The workflow runs this after `curate:weekly` and before committing. It
 * compares the verified sets in HEAD with the freshly written manifest and
 * looks up the current rejection reason in the prune report.
 */
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import process from "node:process";

const TRANSIENT_REASONS = new Set([
  "source_blocked",
  "source_unreachable",
  "source_server_error",
  "network_error",
  "request_failed",
  "fetch_failed",
  "timeout",
]);

function readJson(file) {
  return JSON.parse(readFileSync(file, "utf8"));
}

function previousManifest() {
  try {
    const text = execFileSync(
      "git",
      ["show", "HEAD:public/data/verification.json"],
      { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] },
    );
    return JSON.parse(text);
  } catch {
    return null;
  }
}

const before = previousManifest();
if (!before) {
  console.log("No previous verification manifest; skipping the regression check.");
  process.exit(0);
}

const after = readJson("public/data/verification.json");
const prune = readJson("data/poi-doability-prune-report.json");
const reasons = new Map(
  (prune.records ?? []).map((record) => [
    `${record.type}:${record.id}`,
    record.reason,
  ]),
);

const regressions = [];
for (const [type, keys] of Object.entries(before.verified ?? {})) {
  const current = new Set(after.verified?.[type] ?? []);
  for (const key of keys ?? []) {
    if (current.has(key)) continue;
    const reason = reasons.get(`${type}:${key}`);
    if (TRANSIENT_REASONS.has(reason)) {
      regressions.push({ type, key, reason });
    }
  }
}

if (regressions.length) {
  console.error(
    `FAIL: ${regressions.length} previously shipped record(s) became unverified because a source was transiently unavailable.`,
  );
  for (const entry of regressions.slice(0, 20)) {
    console.error(`  ${entry.type}:${entry.key} (${entry.reason})`);
  }
  if (regressions.length > 20) {
    console.error(`  … ${regressions.length - 20} more`);
  }
  console.error(
    "The previous gate stays in place. Re-run when the source is reachable; do not hand-write a verdict.",
  );
  process.exit(1);
}

const removed = Object.entries(before.verified ?? {}).reduce(
  (total, [type, keys]) => {
    const current = new Set(after.verified?.[type] ?? []);
    return total + (keys ?? []).filter((key) => !current.has(key)).length;
  },
  0,
);
console.log(
  `PASS: no transient doability regressions (${removed} permanent removal(s) allowed).`,
);
