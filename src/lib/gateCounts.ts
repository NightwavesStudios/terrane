/**
 * Verified-subset counts from the build-time doability manifest.
 *
 * These are badge counts, not the catalogue totals: the app renders every
 * source-admitted record. Use `catalogueCounts` for the catalogue numbers.
 */
import verification from "../../public/data/verification.json";
import {
  activityGroupFor,
  type ActivityGroupId,
  type RecordedActivityId,
} from "../types/activity";
import type { DoabilityManifest } from "./doability";

export const GATE_COUNTS: DoabilityManifest["counts"] = verification.counts;

/**
 * Verified activity places in one category, excluding the cave/peak layers.
 *
 * The manifest keeps the source's recorded activity id, so legacy ids and
 * merged disciplines are counted through the same alias map the app uses.
 * A hidden discipline still belongs to its category; it must never vanish
 * from the category total.
 */
export function verifiedActivityCount(group: ActivityGroupId): number {
  let total = 0;
  for (const [id, counts] of Object.entries(
    GATE_COUNTS.activity.byDiscipline,
  )) {
    if (activityGroupFor(id as RecordedActivityId) !== group) continue;
    total += counts.verified ?? 0;
  }
  return total;
}

/** Verified places in a category; caving is counted from its own layer. */
export function verifiedGroupCount(group: ActivityGroupId): number {
  return group === "caving" ? GATE_COUNTS.cave.verified : verifiedActivityCount(group);
}
