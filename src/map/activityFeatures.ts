import { activityGroupOf } from "../data/activityPlaces";
import type { ActivityGroupId, ActivityPlace } from "../types/activity";

export interface ActivityFeature {
  type: "Feature";
  properties: {
    slug: string;
    name: string;
    group: ActivityGroupId;
    activity: string;
    country: string;
    region: string;
  };
  geometry: {
    type: "Point";
    coordinates: [number, number];
  };
}

/** One globe point per sourced activity place, with its category for styling. */
export function buildActivityFeatures(places: readonly ActivityPlace[]): ActivityFeature[] {
  return places
    .filter(
      (place) =>
        Number.isFinite(place.lat) &&
        Number.isFinite(place.lon) &&
        place.lat >= -90 &&
        place.lat <= 90 &&
        place.lon >= -180 &&
        place.lon <= 180 &&
        !(place.lat === 0 && place.lon === 0),
    )
    .map((place) => ({
      type: "Feature" as const,
      properties: {
        slug: place.slug,
        name: place.name,
        group: activityGroupOf(place),
        activity: place.activities[0],
        country: place.country,
        region: place.region,
      },
      geometry: {
        type: "Point" as const,
        coordinates: [place.lon, place.lat],
      },
    }));
}
