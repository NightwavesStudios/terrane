import type { ActivityGroupId } from "../types/activity";
import type {
  TrailDifficulty,
  TrailGeometry,
  TrailRoute,
} from "../lib/activityTrails";

export interface TrailFeatureProperties {
  kind: "trail" | "route";
  slug: string;
  name: string;
  group: ActivityGroupId;
  difficulty: TrailDifficulty;
  distanceKm: number;
}

export interface TrailFeature {
  type: "Feature";
  properties: TrailFeatureProperties;
  geometry: {
    type: "MultiLineString";
    coordinates: [number, number][][];
  };
}

/**
 * A whole trail is one feature even when OSM stores it as many member ways.
 * Clicking any segment therefore opens the same place, and a long-distance
 * route crossing fourteen states stays one clickable line.
 */
export function buildTrailFeatures(
  trails: readonly TrailGeometry[],
  routes: readonly TrailRoute[],
): TrailFeature[] {
  return [
    ...trails.map((trail) => ({
      type: "Feature" as const,
      properties: {
        kind: "trail" as const,
        slug: trail.slug,
        name: trail.name,
        group: trail.group,
        difficulty: trail.difficulty,
        distanceKm: trail.distanceKm,
      },
      geometry: {
        type: "MultiLineString" as const,
        coordinates: trail.lines,
      },
    })),
    ...routes.map((route) => ({
      type: "Feature" as const,
      properties: {
        kind: "route" as const,
        slug: route.slug,
        name: route.name,
        group: route.group,
        difficulty: route.difficulty,
        distanceKm: route.distanceKm,
      },
      geometry: {
        type: "MultiLineString" as const,
        coordinates: route.lines,
      },
    })),
  ];
}
