import type { ClimbingSpot } from "../lib/climbingSpots";

export interface SpotFeature {
  type: "Feature";
  properties: {
    slug: string;
    name: string;
    kind: ClimbingSpot["kind"];
    country: string;
  };
  geometry: {
    type: "Point";
    coordinates: [number, number];
  };
}

/**
 * One globe feature per geolocated spot. The slug is the stable identity; the
 * map never needs the full record, and a spot without coordinates is left off.
 */
export function buildSpotFeatures(spots: ClimbingSpot[]): SpotFeature[] {
  return spots
    .filter((spot) => spot.lat !== null && spot.lon !== null)
    .map((spot) => ({
      type: "Feature" as const,
      properties: {
        slug: spot.slug,
        name: spot.name,
        kind: spot.kind,
        country: spot.country,
      },
      geometry: {
        type: "Point" as const,
        coordinates: [spot.lon as number, spot.lat as number],
      },
    }));
}
