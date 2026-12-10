import type { FerrataRoute, AlpineObjective } from "../lib/catalogueRows";
import type { CaveSystem } from "../lib/caves";
import type { ClimbingSpot } from "../lib/climbingSpots";
import type { Peak } from "../types/geography";
import type { ActivityGroupId, ActivityMapPlace } from "../types/activity";
import { buildActivityFeatures } from "./activityFeatures";
import { buildCaveFeatures } from "./caveFeatures";
import { buildPeakFeatures } from "./peakFeatures";
import { buildSpotFeatures } from "./spotFeatures";

/**
 * One map source for every point record the globe draws.
 *
 * The globe used to keep a clustered source per climbing tier, per summit tier
 * and per activity category. Each source clustered on its own, so a circle
 * saying "4" counted four places of one tier and ignored the crags, summits and
 * activity places standing in the same spot. This module builds one feature
 * collection instead: every family and every tier goes in, and the source
 * clusters all of it together. A group number is therefore the real number of
 * places under that circle, and a place is never absent from a group until a
 * later zoom.
 *
 * `tier` survives on the climbing and summit features as a catalogue
 * description. It no longer decides when a place appears: every row is drawn
 * from the first zoom band, either inside a group or as its own dot.
 */
export type PoiKind =
  | "activity"
  | "peak"
  | "spot"
  | "cave"
  | "ferrata"
  | "alpine";

/**
 * Every colour a group can contain. The order is the bit order of a cluster's
 * category mask, so it must stay stable across the layer and the icon resolver
 * that draws the split marker.
 */
export type PoiCategory =
  | ActivityGroupId
  | "peak"
  | "spot"
  | "cave"
  | "ferrata"
  | "alpine";

export const POI_CATEGORIES = [
  "climbing",
  "mountains-trails",
  "caving",
  "water",
  "cycling-riding",
  "snow-ice",
  "air",
  "peak",
  "spot",
  "cave",
  "ferrata",
  "alpine",
] as const satisfies readonly PoiCategory[];

export interface PoiProperties {
  slug: string;
  name: string;
  kind: PoiKind;
  category: PoiCategory;
  /** Passed the live exact doability check, not merely source-admitted. */
  verified: boolean;
  [key: string]: unknown;
}

export interface PoiFeature {
  type: "Feature";
  properties: PoiProperties;
  geometry: {
    type: "Point";
    coordinates: [number, number];
  };
}

export interface PoiInput {
  activities: Partial<Record<ActivityGroupId, readonly ActivityMapPlace[]>>;
  peaks: readonly Peak[];
  spots: readonly ClimbingSpot[];
  caves: readonly CaveSystem[];
  ferrata: readonly FerrataRoute[];
  alpine: readonly AlpineObjective[];
}

const NO_ACTIVITIES: Partial<
  Record<ActivityGroupId, readonly ActivityMapPlace[]>
> = {};

function placed(lon: number, lat: number): boolean {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lon) &&
    lat >= -90 &&
    lat <= 90 &&
    lon >= -180 &&
    lon <= 180 &&
    !(lat === 0 && lon === 0)
  );
}

interface PlacePoint {
  type?: "Feature";
  properties: Record<string, unknown> & { slug: string; name: string };
  geometry: { type: "Point"; coordinates: [number, number] };
}

/**
 * Combine every record type into the one clustered layer. A record without a
 * usable coordinate is left off the map rather than placed at zero; its page
 * and its search entry stay. Each feature keeps its own record fields (a
 * summit keeps its elevation, a crag its discipline lead) so the point layers
 * and the labels can style it.
 */
export function buildPoiFeatures({
  activities = NO_ACTIVITIES,
  peaks,
  spots,
  caves,
  ferrata,
  alpine,
}: PoiInput): PoiFeature[] {
  const features: PoiFeature[] = [];

  function push(
    feature: PlacePoint,
    kind: PoiKind,
    category: PoiCategory,
  ): void {
    const [lon, lat] = feature.geometry.coordinates;
    if (!placed(lon, lat)) return;
    features.push({
      type: "Feature",
      properties: {
        ...feature.properties,
        kind,
        category,
        verified: feature.properties.verified === true,
      },
      geometry: { type: "Point", coordinates: [lon, lat] },
    });
  }

  for (const [group, places] of Object.entries(activities) as [
    ActivityGroupId,
    readonly ActivityMapPlace[] | undefined,
  ][]) {
    for (const feature of buildActivityFeatures(places ?? [])) {
      push(feature, "activity", group);
    }
  }

  for (const feature of buildPeakFeatures([...peaks])) {
    push(feature, "peak", "peak");
  }

  /* Every climbing row that owns a map point, in every tier: the crag, its
     sub-areas and the leaves are all places under the same circle. */
  for (const feature of buildSpotFeatures([...spots])) {
    push(feature, "spot", "spot");
  }

  for (const feature of buildCaveFeatures([...caves])) {
    push(feature, "cave", "cave");
  }

  for (const route of ferrata) {
    push(
      {
        properties: { slug: route.slug, name: route.name, verified: route.verification === "verified" },
        geometry: { type: "Point", coordinates: [route.lon, route.lat] },
      },
      "ferrata",
      "ferrata",
    );
  }

  for (const objective of alpine) {
    push(
      {
        properties: {
          slug: objective.slug,
          name: objective.name,
          verified: objective.verification === "verified",
        },
        geometry: { type: "Point", coordinates: [objective.lon, objective.lat] },
      },
      "alpine",
      "alpine",
    );
  }

  return features;
}
