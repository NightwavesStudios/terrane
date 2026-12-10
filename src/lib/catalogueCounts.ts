/**
 * Counts for the doability-gated catalogue the app actually renders.
 *
 * Every loader drops a record without a positive, recorded doability verdict.
 * These totals therefore come from the manifest, never from a raw source
 * snapshot or an all-record count.
 */
import verification from "../../public/data/verification.json";
import alpineCatalog from "../data/alpine/catalog.json";
import {
  ACTIVITY_GROUP_COUNTS,
  activityDisciplineCount,
} from "../data/activityPlaces";
import {
  IDENTITY_PEAK_RECORDS,
  PEAKS,
  PEAK_RECORDS,
  SOURCE_ONLY_PEAKS,
} from "../data/catalogue";
import ferrataCatalog from "../data/ferrata/catalog.json";
import {
  ACTIVITY_GROUP_DEFINITIONS,
  type ActivityGroupId,
  type ActivityGroupDefinition,
  type ActivityId,
} from "../types/activity";
import type { PeakActivityId } from "../types/geography";
import type { DoabilityManifest } from "./doability";
import { isDoabilityVerified } from "./doabilityStatus";
import { verifiedActivityCount } from "./gateCounts";
import { PEAK_DISCIPLINE_ACTIVITY, peakActivityId } from "./peakActivity";

const COUNTS: DoabilityManifest["counts"] = verification.counts;

/**
 * The Climbing category is the layers the globe draws, not the doability
 * manifest. The spot count is the markers placed on the map (one per crag, no
 * sections, no whole-degree point); `climbingLayerCounts` is checked against
 * the loaded shards and the built features in
 * `pages/climbingMapPoints.test.ts`, so a change in the gate, the catalogues or
 * the drawn rows fails the suite.
 */
export const CLIMBING_LAYER_COUNTS = {
  mapPoints: 9_099,
  ferrata: ferrataCatalog.count,
  alpine: alpineCatalog.count,
  activityPlaces: ACTIVITY_GROUP_COUNTS.climbing,
} as const;

const CLIMBING_TOTAL =
  CLIMBING_LAYER_COUNTS.mapPoints +
  CLIMBING_LAYER_COUNTS.ferrata +
  CLIMBING_LAYER_COUNTS.alpine +
  CLIMBING_LAYER_COUNTS.activityPlaces;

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
  climbing: CLIMBING_TOTAL,
  activity: COUNTS.activity.verified,
  cave: COUNTS.cave.verified,
  /** Every published summit page: verified, source-only and identity records. */
  peak: PEAK_RECORDS.length,
  /** The subset with a positive access verdict. */
  peakVerified: PEAKS.length,
  /** Peak activities kept with a source page but no access verdict. */
  peakSourceOnly: SOURCE_ONLY_PEAKS.length,
  /** Identity-only summit records with a source and a coordinate. */
  peakIdentity: IDENTITY_PEAK_RECORDS.length,
  total:
    CLIMBING_TOTAL +
    COUNTS.activity.verified +
    COUNTS.cave.verified +
    PEAK_RECORDS.length,
  verified: COUNTS.totals.verified,
} as const;

/**
 * The activity groups that hold at least one place.
 *
 * A zero row is noise, not structure: "Climbing 0 places" named the climbing
 * catalogue under a second, empty group, and caving has its own cave tab, so a
 * "Caving 33 places" row counted the same caves twice. The taxonomy keeps both
 * categories; the surfaces that list groups only list the groups that own
 * activity places.
 */
export const CATALOGUE_GROUPS: readonly ActivityGroupDefinition[] =
  ACTIVITY_GROUP_DEFINITIONS.filter(
    (group) => catalogueActivityCount(group.id) > 0,
  );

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
    return CATALOGUE_COUNTS.climbing;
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
 * Doability-verified places for one discipline.
 *
 * These are membership counts, not a partition: a place that is both hiking
 * and backpacking counts in both rows, which is exactly what the discipline
 * filter controls. Climbing styles are counted from the loaded spot layer in
 * Explore; the map uses that separate count so it can show a loading state.
 * Caving and peak bagging come from their own layers.
 */
export function catalogueDisciplineCount(
  group: ActivityGroupId,
  discipline: ActivityId,
): number {
  if (group === "mountains-trails") {
    const peakActivity = PEAK_DISCIPLINE_ACTIVITY[discipline];
    return (
      activityDisciplineCount(group, discipline) +
      (peakActivity ? verifiedPeakActivityCounts[peakActivity] : 0)
    );
  }
  if (group === "climbing") {
    if (discipline === "via-ferrata") return CLIMBING_LAYER_COUNTS.ferrata;
    if (discipline === "alpine-climbing") return CLIMBING_LAYER_COUNTS.alpine;
  }
  if (group === "caving") {
    return COUNTS.cave.byDiscipline[discipline]?.verified ?? 0;
  }
  return activityDisciplineCount(group, discipline);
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
    return CATALOGUE_COUNTS.climbing;
  }
  if (group === "mountains-trails") {
    /* The map draws every published summit page, so this row counts them all;
       the verified count stays available as a separate figure. */
    return PEAK_RECORDS.length + verifiedActivityCount(group);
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

/** Doability-verified membership count for one discipline. */
export function catalogueVerifiedDisciplineCount(
  group: ActivityGroupId,
  discipline: ActivityId,
): number {
  return catalogueDisciplineCount(group, discipline);
}
