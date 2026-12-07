import type { ClimbingSpot } from "../lib/climbingSpots";
import type { CaveSystem } from "../lib/caves";
import type { Peak } from "../types/geography";
import { isDoabilityVerified } from "../lib/doabilityStatus";
import type {
  ActivityGroupId,
  ActivityMapPlace,
} from "../types/activity";

/**
 * One marker vocabulary for the world view. Category, discipline and record
 * tiers take over as the camera closes, so this source is only drawn at the
 * lowest zoom band.
 */
export type OverviewKind = "activity" | "peak" | "spot" | "cave";

/**
 * Every colour a world-view group can contain. The order is the bit order of
 * a cluster's category mask, so it must stay stable across the layer and the
 * icon resolver that draws the split marker.
 */
export type OverviewCategory = ActivityGroupId | "peak" | "spot" | "cave";

export const OVERVIEW_CATEGORIES = [
  "climbing",
  "mountains-trails",
  "caving",
  "paddling",
  "water",
  "cycling-riding",
  "snow-ice",
  "air",
  "peak",
  "spot",
  "cave",
] as const satisfies readonly OverviewCategory[];

export interface OverviewFeature {
  type: "Feature";
  properties: {
    slug: string;
    name: string;
    kind: OverviewKind;
    category: OverviewCategory;
    verified: boolean;
  };
  geometry: {
    type: "Point";
    coordinates: [number, number];
  };
}

export interface OverviewInput {
  activities: Partial<Record<ActivityGroupId, readonly ActivityMapPlace[]>>;
  peaks: readonly Peak[];
  spots: readonly ClimbingSpot[];
  caves: readonly CaveSystem[];
}

function point(
  slug: string,
  name: string,
  kind: OverviewKind,
  category: OverviewCategory,
  verified: boolean,
  lon: number,
  lat: number,
): OverviewFeature | null {
  if (
    !Number.isFinite(lat) ||
    !Number.isFinite(lon) ||
    lat < -90 ||
    lat > 90 ||
    lon < -180 ||
    lon > 180 ||
    (lat === 0 && lon === 0)
  ) {
    return null;
  }
  return {
    type: "Feature",
    properties: { slug, name, kind, category, verified },
    geometry: { type: "Point", coordinates: [lon, lat] },
  };
}

/**
 * Combine every record type into one clustered world layer. Climbing areas
 * contribute only their roots: the children are a hierarchy for closer zooms,
 * and including all 52k at world scale would bury the combined counts without
 * adding a distinct destination. Caves, summits and activity places keep one
 * marker per record, because each is already the destination. Every feature
 * carries its category so a world cluster can be drawn in all the colours it
 * actually contains.
 */
export function buildOverviewFeatures({
  activities,
  peaks,
  spots,
  caves,
}: OverviewInput): OverviewFeature[] {
  const features: OverviewFeature[] = [];

  for (const [group, places] of Object.entries(activities) as [
    ActivityGroupId,
    readonly ActivityMapPlace[] | undefined,
  ][]) {
    for (const place of places ?? []) {
      const feature = point(
        place.slug,
        place.name,
        "activity",
        group,
        isDoabilityVerified("activity", place.slug),
        place.lon,
        place.lat,
      );
      if (feature) features.push(feature);
    }
  }

  for (const peak of peaks) {
    if (typeof peak.lat !== "number" || typeof peak.lon !== "number") continue;
    const feature = point(
      peak.slug,
      peak.name,
      "peak",
      "peak",
      isDoabilityVerified("peak", peak.slug),
      peak.lon,
      peak.lat,
    );
    if (feature) features.push(feature);
  }

  for (const spot of spots) {
    if (spot.parentKey !== null) continue;
    if (spot.lat === null || spot.lon === null) continue;
    const feature = point(
      spot.slug,
      spot.name,
      "spot",
      "spot",
      spot.doabilityVerified,
      spot.lon,
      spot.lat,
    );
    if (feature) features.push(feature);
  }

  for (const cave of caves) {
    const feature = point(
      cave.slug,
      cave.name,
      "cave",
      "cave",
      isDoabilityVerified("cave", cave.key),
      cave.lon,
      cave.lat,
    );
    if (feature) features.push(feature);
  }

  return features;
}
