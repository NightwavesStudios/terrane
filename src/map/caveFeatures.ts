import type { Cave } from "../lib/caves";

export interface CaveFeature {
  type: "Feature";
  properties: {
    slug: string;
    name: string;
    country: string;
  };
  geometry: {
    type: "Point";
    coordinates: [number, number];
  };
}

/**
 * One globe feature per geolocated cave entrance. The slug is the stable
 * identity; the map never needs the full record, and an entrance without a
 * finite coordinate is left off rather than placed at zero.
 */
export function buildCaveFeatures(caves: Cave[]): CaveFeature[] {
  return caves
    .filter(
      (cave) =>
        Number.isFinite(cave.lat) &&
        Number.isFinite(cave.lon) &&
        cave.lat >= -90 &&
        cave.lat <= 90 &&
        cave.lon >= -180 &&
        cave.lon <= 180,
    )
    .map((cave) => ({
      type: "Feature" as const,
      properties: {
        slug: cave.slug,
        name: cave.name,
        country: cave.country,
      },
      geometry: {
        type: "Point" as const,
        coordinates: [cave.lon, cave.lat],
      },
    }));
}
