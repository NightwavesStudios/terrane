/**
 * Counts for the doability-gated catalogue the app actually renders.
 *
 * Every loader drops a record without a positive, recorded doability verdict.
 * These totals therefore come from the manifest, never from a raw source
 * snapshot or an all-record count.
 */
import verification from "../../public/data/verification.json";
import { PEAKS } from "../data/catalogue";
import type { ActivityGroupId, ActivityId } from "../types/activity";
import type { PeakActivityId } from "../types/geography";
import type { DoabilityManifest } from "./doability";
import { isDoabilityVerified } from "./doabilityStatus";
import { verifiedActivityCount } from "./gateCounts";
import { PEAK_DISCIPLINE_ACTIVITY, peakActivityId } from "./peakActivity";

const COUNTS: DoabilityManifest["counts"] = verification.counts;

const verifiedPeakActivityCounts: Record<PeakActivityId, number> = {
  hike: 0,
  scramble: 0,
  mountaineering: 0,
  "peak-bagging": 0,
};
for (const peak of PEAKS) {
  if (!isDoabilityVerified("peak", peak.slug)) continue;
  const activity = peakActivityId(peak);
  if (activity) verifiedPeakActivityCounts[activity] += 1;
}

export const CATALOGUE_COUNTS = {
  climbing: COUNTS.climbing.verified,
  activity: COUNTS.activity.verified,
  cave: COUNTS.cave.verified,
  /** Published peak activities, not every identity in the source index. */
  peak: PEAKS.length,
  total:
    COUNTS.climbing.verified +
    COUNTS.activity.verified +
    COUNTS.cave.verified +
    PEAKS.length,
  verified: COUNTS.totals.verified,
} as const;

/** Source-admitted activity places in one category, excluding cave/peak layers. */
export function catalogueActivityCount(group: ActivityGroupId): number {
  return verifiedActivityCount(group);
}

/** The category tab count: caving is served by the cave layer, not activities. */
export function catalogueGroupTabCount(group: ActivityGroupId): number {
  return group === "caving" ? CATALOGUE_COUNTS.cave : catalogueActivityCount(group);
}

/**
 * Source-admitted places in a category. Climbing, summits and caves add their
 * own catalogue layer to the activity places in that category.
 */
export function catalogueGroupCount(group: ActivityGroupId): number {
  if (group === "climbing") {
    return CATALOGUE_COUNTS.climbing + catalogueActivityCount(group);
  }
  if (group === "mountains-trails") {
    return CATALOGUE_COUNTS.peak + catalogueActivityCount(group);
  }
  if (group === "caving") {
    return CATALOGUE_COUNTS.cave + catalogueActivityCount(group);
  }
  return catalogueActivityCount(group);
}

/**
 * Source-admitted records for one discipline. Climbing styles are counted from
 * the loaded spot layer in Explore; the map uses that separate count so it can
 * show a loading state. Caving and peak bagging come from their own layers.
 */
export function catalogueDisciplineCount(
  group: ActivityGroupId,
  discipline: ActivityId,
): number {
  if (group === "mountains-trails") {
    const peakActivity = PEAK_DISCIPLINE_ACTIVITY[discipline];
    return (
      (COUNTS.activity.byDiscipline[discipline]?.verified ?? 0) +
      (peakActivity ? verifiedPeakActivityCounts[peakActivity] : 0)
    );
  }
  if (group === "caving") {
    return COUNTS.cave.byDiscipline[discipline]?.verified ?? 0;
  }
  return COUNTS.activity.byDiscipline[discipline]?.verified ?? 0;
}

/**
 * Doability-verified places in one category.
 *
 * These are the numbers the map legend and its layer rows show as primary.
 * The all-record totals above stay available beside them, explicitly labelled
 * source-admitted.
 */
export function catalogueVerifiedGroupCount(group: ActivityGroupId): number {
  if (group === "climbing") {
    return COUNTS.climbing.verified + verifiedActivityCount(group);
  }
  if (group === "mountains-trails") {
    return COUNTS.peak.verified + verifiedActivityCount(group);
  }
  if (group === "caving") {
    return COUNTS.cave.verified;
  }
  return verifiedActivityCount(group);
}

/** The verified category tab count: caving is the cave layer, the others are
    activity places only, so a tab never counts a sibling catalogue layer. */
export function catalogueVerifiedGroupTabCount(group: ActivityGroupId): number {
  return group === "caving" ? COUNTS.cave.verified : verifiedActivityCount(group);
}

/** Doability-verified records in one discipline. */
export function catalogueVerifiedDisciplineCount(
  group: ActivityGroupId,
  discipline: ActivityId,
): number {
  if (group === "mountains-trails") {
    const peakActivity = PEAK_DISCIPLINE_ACTIVITY[discipline];
    return (
      (COUNTS.activity.byDiscipline[discipline]?.verified ?? 0) +
      (peakActivity ? verifiedPeakActivityCounts[peakActivity] : 0)
    );
  }
  if (group === "caving") {
    return COUNTS.cave.byDiscipline[discipline]?.verified ?? 0;
  }
  return COUNTS.activity.byDiscipline[discipline]?.verified ?? 0;
}
