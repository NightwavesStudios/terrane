import type { Place } from "../types/catalogue";

export interface PlaceFeature {
  type: "Feature";
  properties: {
    slug: string;
    name: string;
    kind: Place["kind"];
    region?: string;
  };
  geometry: {
    type: "Point";
    coordinates: [number, number];
  };
}

/**
 * Build the globe's non-peak source from the shared catalogue. Places without
 * coordinates stay off the map; each catalogue slug produces one feature.
 */
export function buildPlaceFeatures(places: Place[]): PlaceFeature[] {
  return places
    .filter(
      (place) =>
        place.kind !== "peak" &&
        typeof place.lat === "number" &&
        typeof place.lon === "number",
    )
    .map((place) => ({
      type: "Feature" as const,
      properties: {
        slug: place.slug,
        name: place.name,
        kind: place.kind,
        region: place.region,
      },
      geometry: {
        type: "Point" as const,
        coordinates: [place.lon as number, place.lat as number],
      },
    }));
}
