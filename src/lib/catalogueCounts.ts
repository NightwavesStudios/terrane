/**
 * Counts for the source-admitted catalogue the app actually renders.
 *
 * The doability manifest is still the source of the verified subset, but it is
 * no longer a visibility gate. Every loader returns the records its source
 * admits; these totals are the numbers shown on the map, category tabs and
 * catalogue pages. `GATE_COUNTS` remains available for the verified badge and
 * the data page's verification section.
 */
import verification from "../../public/data/verification.json";
import {
  ACTIVITY_COUNTS,
  ACTIVITY_GROUP_COUNTS,
  ACTIVITY_META,
} from "../data/activityPlaces";
import { CAVES_META } from "../data/cavesMeta";
import { CLIMBING_SPOTS_META } from "../data/climbingSpotsMeta";
import type { ActivityGroupId, ActivityId } from "../types/activity";
import type { DoabilityManifest } from "./doability";
import { verifiedActivityCount } from "./gateCounts";

const COUNTS: DoabilityManifest["counts"] = verification.counts;

export const CATALOGUE_COUNTS = {
  climbing: CLIMBING_SPOTS_META.count,
  activity: ACTIVITY_META.count,
  cave: CAVES_META.publishedSystems,
  peak: COUNTS.peak.seen,
  total:
    CLIMBING_SPOTS_META.count +
    ACTIVITY_META.count +
    CAVES_META.publishedSystems +
    COUNTS.peak.seen,
  verified: COUNTS.totals.verified,
} as const;

/** Source-admitted activity places in one category, excluding cave/peak layers. */
export function catalogueActivityCount(group: ActivityGroupId): number {
  return ACTIVITY_GROUP_COUNTS[group];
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
  if (group === "mountains-trails" && discipline === "peak-bagging") {
    return CATALOGUE_COUNTS.peak;
  }
  if (group === "caving") {
    return COUNTS.cave.byDiscipline[discipline]?.seen ?? 0;
  }
  return ACTIVITY_COUNTS[discipline] ?? 0;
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
  if (group === "mountains-trails" && discipline === "peak-bagging") {
    return COUNTS.peak.verified;
  }
  if (group === "caving") {
    return COUNTS.cave.byDiscipline[discipline]?.verified ?? 0;
  }
  return COUNTS.activity.byDiscipline[discipline]?.verified ?? 0;
}
