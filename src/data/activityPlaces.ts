import raw from "../../data/activity-places.json";
import {
  ACTIVITY_DEFINITIONS,
  ACTIVITY_GROUP_DEFINITIONS,
  type ActivityGroupId,
  type ActivityId,
  type ActivityPlace,
  type ActivityPlaceCollection,
} from "../types/activity";

const collection = raw as ActivityPlaceCollection;

/**
 * A curated launch layer, not a global inventory.
 *
 * Every record names a real public place, one or more activities, a source and
 * a checked date. Coordinates locate the destination; they are not a route
 * line, trailhead survey or access guarantee. The layer contains no lodging,
 * rental desk, tour product or other facility.
 */
export const ACTIVITY_PLACES: readonly ActivityPlace[] = collection.places;

export const ACTIVITY_GROUPS = ACTIVITY_GROUP_DEFINITIONS;

export const ACTIVITY_META = {
  checkedAt: collection.checkedAt,
  count: ACTIVITY_PLACES.length,
  countries: new Set(ACTIVITY_PLACES.map((place) => place.country)).size,
  activities: ACTIVITY_DEFINITIONS.length,
} as const;

export const ACTIVITY_LABELS: Record<ActivityId, string> = Object.fromEntries(
  ACTIVITY_DEFINITIONS.map((activity) => [activity.id, activity.label]),
) as Record<ActivityId, string>;

export const ACTIVITY_BY_ID = new Map(
  ACTIVITY_DEFINITIONS.map((activity) => [activity.id, activity]),
);

export const ACTIVITY_PLACES_BY_SLUG = new Map(
  ACTIVITY_PLACES.map((place) => [place.slug, place]),
);

export function activityLabel(id: ActivityId): string {
  return ACTIVITY_LABELS[id] ?? id;
}

export function activityGroupLabel(id: ActivityGroupId): string {
  return ACTIVITY_GROUPS.find((group) => group.id === id)?.label ?? id;
}

export function activityPlaceSearchText(place: ActivityPlace): string {
  return [
    place.name,
    place.country,
    place.region,
    place.summary,
    ...place.activities.map(activityLabel),
  ]
    .join(" ")
    .toLowerCase();
}

export const ACTIVITY_PLACES_BY_ACTIVITY = new Map<ActivityId, ActivityPlace[]>(
  ACTIVITY_DEFINITIONS.map((activity) => [
    activity.id,
    ACTIVITY_PLACES.filter((place) => place.activities.includes(activity.id)),
  ]),
);

export const ACTIVITY_COUNTS: Record<ActivityId, number> = Object.fromEntries(
  ACTIVITY_DEFINITIONS.map((activity) => [
    activity.id,
    ACTIVITY_PLACES_BY_ACTIVITY.get(activity.id)?.length ?? 0,
  ]),
) as Record<ActivityId, number>;

export function activityPlacesFor(id: ActivityId | "all"): readonly ActivityPlace[] {
  return id === "all" ? ACTIVITY_PLACES : (ACTIVITY_PLACES_BY_ACTIVITY.get(id) ?? []);
}

export function getActivityPlace(slug: string): ActivityPlace | undefined {
  return ACTIVITY_PLACES_BY_SLUG.get(slug);
}

/** Primary activity first, then any other labels, for a compact row. */
export function activityPlaceSummary(place: ActivityPlace): string {
  return place.activities.map(activityLabel).join(" · ");
}
