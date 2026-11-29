import type { DiscoveryPlace } from "../types/discovery";
import { DISCOVERY_CATEGORY_META } from "../data/whiteMountains";

export interface PlaceFeature {
  type: "Feature";
  properties: {
    slug: string;
    name: string;
    category: string;
    layer: string;
    summary: string;
  };
  geometry: {
    type: "Point";
    coordinates: [number, number];
  };
}

/**
 * One map feature per discovery place. Places are curated records, not tiles,
 * so there is nothing to dedupe: the slug is the identity and the source list
 * has already been checked for duplicates.
 */
export function buildPlaceFeatures(places: DiscoveryPlace[]): PlaceFeature[] {
  return places.map((place) => ({
    type: "Feature" as const,
    properties: {
      slug: place.slug,
      name: place.name,
      category: place.category,
      layer: DISCOVERY_CATEGORY_META[place.category].layer,
      summary: place.summary,
    },
    geometry: {
      type: "Point" as const,
      coordinates: [place.lon, place.lat],
    },
  }));
}
