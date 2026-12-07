import { activityGroupOf } from "../data/activityPlaces";
import { isDoabilityVerified } from "../lib/doabilityStatus";
import {
  activityDisciplineFor,
  type ActivityGroupId,
  type ActivityId,
  type ActivityMapPlace,
  type RecordedActivityId,
} from "../types/activity";

export interface ActivityFeature {
  type: "Feature";
  properties: {
    slug: string;
    name: string;
    group: ActivityGroupId;
    /** The record's primary activity id, including legacy aliases. */
    activity: RecordedActivityId;
    /** The modern discipline the primary activity belongs to. */
    discipline: ActivityId;
    country: string;
    region: string;
    verified: boolean;
  };
  geometry: {
    type: "Point";
    coordinates: [number, number];
  };
}

/** One globe point per sourced activity place, with its category for styling. */
export function buildActivityFeatures(
  places: readonly ActivityMapPlace[],
): ActivityFeature[] {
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
        discipline: activityDisciplineFor(place.activities[0]),
        country: place.country,
        region: place.region,
        verified: isDoabilityVerified("activity", place.slug),
      },
      geometry: {
        type: "Point" as const,
        coordinates: [place.lon, place.lat],
      },
    }));
}
