import type { Peak, PeakActivityId } from "../types/geography";
import { isDoabilityVerified } from "../lib/doabilityStatus";
import { peakActivityId } from "../lib/peakActivity";

/**
 * Rendering tiers for the globe, not a second catalogue.
 *
 * The catalogue mixes publisher-list objectives with a global Wikidata
 * index. Most British and north-eastern US hills have low prominence, while
 * the global layer adds thousands of mountains worldwide. Drawing every
 * mapped summit at world zoom would still bury the globe in one blob, so a
 * summit's tier decides when it appears: the world view keeps the prominent
 * mountains, the rest arrive as the camera closes in. Search, lists and pages
 * are unaffected.
 */
export type PeakMapTier = "world" | "regional" | "local";

export interface PeakMapTierConfig {
  id: PeakMapTier;
  minZoom: number;
  clusterMaxZoom: number;
}

export const PEAK_MAP_TIERS = [
  { id: "world", minZoom: 0, clusterMaxZoom: 5 },
  { id: "regional", minZoom: 4, clusterMaxZoom: 6 },
  { id: "local", minZoom: 7, clusterMaxZoom: 7 },
] as const satisfies readonly PeakMapTierConfig[];

/**
 * Enough prominence to carry the world view. A 600 m cut still left the
 * British hill lists as the largest cluster on the globe, so the world view
 * uses a major-mountain bar instead; the same summits arrive at country zoom.
 */
const WORLD_PROMINENCE_M = 1000;
/** A summit this high is shown even when the source omits its prominence. */
const WORLD_ELEVATION_M = 4000;
const REGIONAL_PROMINENCE_M = 300;

/**
 * Which zoom tier a summit belongs to.
 *
 * Prominence decides when it is recorded. Several high state highpoints have no
 * prominence in the source, so elevation stands in rather than demoting, for
 * example, Mount Rainier to the local tier. A summit with neither a recorded
 * prominence nor a 4,000 m elevation waits for a regional zoom.
 */
export function peakMapTier(peak: Peak): PeakMapTier {
  if (peak.prominenceM === undefined) {
    return peak.elevationM >= WORLD_ELEVATION_M ? "world" : "local";
  }
  if (peak.prominenceM >= WORLD_PROMINENCE_M) return "world";
  if (peak.prominenceM >= REGIONAL_PROMINENCE_M) return "regional";
  return "local";
}

export interface PeakFeature {
  type: "Feature";
  properties: {
    slug: string;
    name: string;
    elevationM: number;
    elevationFt?: number;
    prominenceM?: number;
    tier: PeakMapTier;
    /** Null for an identity-only summit record; no activity is invented. */
    activity: PeakActivityId | null;
    verified: boolean;
  };
  geometry: {
    type: "Point";
    coordinates: [number, number];
  };
}

/**
 * Build the globe's peak sources from the shared catalogue. A peak without
 * coordinates is left off the map; a peak with several list memberships still
 * produces one feature because PEAKS is keyed by slug.
 */
export function buildPeakFeatures(peaks: Peak[]): PeakFeature[] {
  return peaks
    .filter(
      (peak) =>
        typeof peak.lat === "number" && typeof peak.lon === "number",
    )
    .map((peak) => ({
      type: "Feature" as const,
      properties: {
        slug: peak.slug,
        name: peak.name,
        elevationM: peak.elevationM,
        elevationFt: peak.elevationFt,
        prominenceM: peak.prominenceM,
        tier: peakMapTier(peak),
        activity: peakActivityId(peak),
        verified: isDoabilityVerified("peak", peak.slug),
      },
      geometry: {
        type: "Point" as const,
        coordinates: [peak.lon as number, peak.lat as number],
      },
    }));
}
