/**
 * Visitor-facing counts from the build-time doability manifest.
 *
 * These are the only counts the catalogue UI may show. A source-catalogue
 * total (51,534 climbing areas, 502 cave systems) is not what the app renders,
 * so it must never stand in for a verified count.
 */
import verification from "../../public/data/verification.json";
import { activityDisciplineOptions } from "../data/activityPlaces";
import type { ActivityGroupId } from "../types/activity";
import type { DoabilityManifest } from "./doability";

export const GATE_COUNTS: DoabilityManifest["counts"] = verification.counts;

/** Verified activity places in one category, excluding the cave/peak layers. */
export function verifiedActivityCount(group: ActivityGroupId): number {
  return activityDisciplineOptions(group).reduce(
    (total, discipline) =>
      total + (GATE_COUNTS.activity.byDiscipline[discipline.id]?.verified ?? 0),
    0,
  );
}

/** Verified places in a category; caving is counted from its own layer. */
export function verifiedGroupCount(group: ActivityGroupId): number {
  return group === "caving" ? GATE_COUNTS.cave.verified : verifiedActivityCount(group);
}
