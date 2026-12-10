/**
 * Counts for the catalogue the app renders: climbing places and summits.
 *
 * The climbing total is the layers the globe draws: one marker per crag, plus
 * the via ferrata routes and the alpine objectives. The summit total is every
 * published peak page, so a page that exists is always counted.
 */
import alpineCatalog from "../data/alpine/catalog.json";
import {
  IDENTITY_PEAK_RECORDS,
  PEAKS,
  PEAK_RECORDS,
  SOURCE_ONLY_PEAKS,
} from "../data/catalogue";
import ferrataCatalog from "../data/ferrata/catalog.json";
import type { PeakActivityId } from "../types/geography";
import { isDoabilityVerified } from "./doabilityStatus";
import { peakActivityId } from "./peakActivity";

/**
 * The Climbing category is the layers the globe draws, not a raw row count.
 * `climbingLayerCounts` is checked against the loaded shards and the built
 * features in `pages/climbingMapPoints.test.ts`, so a change in the gate or the
 * catalogues fails the suite.
 */
export const CLIMBING_LAYER_COUNTS = {
  mapPoints: 9_109,
  ferrata: ferrataCatalog.count,
  alpine: alpineCatalog.count,
} as const;

const CLIMBING_TOTAL =
  CLIMBING_LAYER_COUNTS.mapPoints +
  CLIMBING_LAYER_COUNTS.ferrata +
  CLIMBING_LAYER_COUNTS.alpine;

export const CATALOGUE_COUNTS = {
  climbing: CLIMBING_TOTAL,
  /** Every published summit page: verified, source-only and identity records. */
  peak: PEAK_RECORDS.length,
  /** The subset with a positive access verdict. */
  peakVerified: PEAKS.length,
  /** Peak activities kept with a source page but no access verdict. */
  peakSourceOnly: SOURCE_ONLY_PEAKS.length,
  /** Identity-only summit records with a source and a coordinate. */
  peakIdentity: IDENTITY_PEAK_RECORDS.length,
  total: CLIMBING_TOTAL + PEAK_RECORDS.length,
} as const;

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

/** Doability-verified peaks for one peak activity. */
export function verifiedPeakActivityCount(activity: PeakActivityId): number {
  return verifiedPeakActivityCounts[activity];
}
