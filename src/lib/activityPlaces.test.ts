import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { facilityNameReason } from "../../scripts/lib/activity-name-rules.mjs";
import {
  ACTIVITY_COUNTS,
  ACTIVITY_GROUP_COUNTS,
  ACTIVITY_META,
  activityGroupOf,
  activityPlaceSearchText,
} from "../data/activityPlaces";
import {
  ACTIVITY_DEFINITIONS,
  ACTIVITY_GROUPS,
  type ActivityGroupId,
  type ActivityId,
  type ActivityPlace,
  type ActivityPlaceCollection,
} from "../types/activity";

const ACTIVITY_IDS = new Set(ACTIVITY_DEFINITIONS.map((activity) => activity.id));
const ACTIVITY_GROUP_IDS = ACTIVITY_GROUPS;
const GROUP_DATA = Object.fromEntries(
  ACTIVITY_GROUP_IDS.map((group) => [
    group,
    JSON.parse(
      readFileSync(`public/data/activity/${group}.json`, "utf8"),
    ) as ActivityPlaceCollection,
  ]),
) as Record<ActivityGroupId, ActivityPlaceCollection>;
const ACTIVITY_PLACES = ACTIVITY_GROUP_IDS.flatMap(
  (group) => GROUP_DATA[group].places,
);
const ACTIVITY_PLACES_BY_GROUP = new Map(
  ACTIVITY_GROUP_IDS.map((group) => [group, GROUP_DATA[group].places]),
);
const ACTIVITY_PLACES_BY_ACTIVITY = new Map<ActivityId, ActivityPlace[]>(
  ACTIVITY_DEFINITIONS.map((activity) => [
    activity.id,
    ACTIVITY_PLACES.filter((place) => place.activities.includes(activity.id)),
  ]),
);

describe("activity places", () => {
  it("publishes every wanted activity with a substantial verified set", () => {
    expect(ACTIVITY_PLACES).toHaveLength(ACTIVITY_META.count);
    expect(ACTIVITY_META.count).toBeGreaterThanOrEqual(10_000);
    expect(ACTIVITY_META.countries).toBeGreaterThanOrEqual(100);
    expect(ACTIVITY_META.generatedCount).toBeGreaterThan(0);
    expect(ACTIVITY_GROUP_COUNTS.water).toBeGreaterThan(1_000);
    expect(ACTIVITY_GROUP_COUNTS.trail).toBeGreaterThan(200);
    expect(ACTIVITY_GROUP_COUNTS.wheels).toBeGreaterThan(1_000);
    expect(ACTIVITY_GROUP_COUNTS.vertical).toBeGreaterThan(1_000);
    for (const group of ACTIVITY_GROUP_IDS) {
      expect(ACTIVITY_PLACES_BY_GROUP.get(group), group).toHaveLength(
        ACTIVITY_GROUP_COUNTS[group],
      );
      for (const place of GROUP_DATA[group].places) {
        expect(activityGroupOf(place), place.slug).toBe(group);
      }
    }
    expect(ACTIVITY_META.activities).toBe(ACTIVITY_DEFINITIONS.length);
    for (const activity of ACTIVITY_DEFINITIONS) {
      expect(ACTIVITY_COUNTS[activity.id], activity.id).toBeGreaterThanOrEqual(40);
      expect(
        ACTIVITY_PLACES_BY_ACTIVITY.get(activity.id)?.length,
        activity.id,
      ).toBe(ACTIVITY_COUNTS[activity.id]);
      expect(
        ACTIVITY_PLACES.filter((place) => place.activities[0] === activity.id),
        `${activity.id} primary records`,
      ).not.toHaveLength(0);
    }
  });

  it("keeps identity, sources and coordinates complete", () => {
    const slugs = new Set<string>();
    const names = new Set<string>();
    for (const place of ACTIVITY_PLACES) {
      expect(place.slug).toMatch(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
      expect(slugs.has(place.slug), place.slug).toBe(false);
      slugs.add(place.slug);
      /* Same-named runs and trails are distinct when they are in different
         places; only a name at the same coordinate is a duplicate identity. */
      const nameKey = `${place.name.toLowerCase()}|${place.country.toLowerCase()}|${Math.round(place.lat * 100)}|${Math.round(place.lon * 100)}`;
      expect(names.has(nameKey), `${place.name} (${place.country})`).toBe(false);
      names.add(nameKey);

      expect(place.name.trim()).not.toBe("");
      expect(place.country.trim()).not.toBe("");
      expect(place.region.trim()).not.toBe("");
      expect(place.summary.trim()).not.toBe("");
      expect(place.access.trim()).not.toBe("");
      expect(place.checkedAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(place.lat).toBeGreaterThanOrEqual(-90);
      expect(place.lat).toBeLessThanOrEqual(90);
      expect(place.lon).toBeGreaterThanOrEqual(-180);
      expect(place.lon).toBeLessThanOrEqual(180);
      expect(`${place.lat},${place.lon}`).not.toBe("0,0");
      expect(place.activities.length).toBeGreaterThan(0);
      expect(new Set(place.activities).size).toBe(place.activities.length);
      for (const activity of place.activities) {
        expect(ACTIVITY_IDS.has(activity as ActivityId), `${place.slug}:${activity}`).toBe(true);
      }

      expect(place.sources.length).toBeGreaterThan(0);
      for (const source of place.sources) {
        expect(source.label.trim()).not.toBe("");
        expect(source.url).toMatch(/^https:\/\//);
        expect(source.license.trim()).not.toBe("");
        expect(["official", "reference", "map"]).toContain(source.kind);
      }
    }
  });

  it("keeps facilities and tour products out of the activity layer", () => {
    for (const place of ACTIVITY_PLACES) {
      const reason = facilityNameReason(place.name);
      expect(reason, `${place.name}: ${reason}`).toBeNull();
    }
  });

  it("lets one place belong to several activities without duplicating it", () => {
    const shared = ACTIVITY_PLACES.filter((place) => place.activities.length > 1);
    expect(shared.length).toBeGreaterThan(0);
    const johnMuir = ACTIVITY_PLACES.find(
      (place) => place.slug === "john-muir-trail",
    );
    expect(johnMuir?.activities).toEqual(["backpacking", "hiking"]);
    expect(ACTIVITY_PLACES_BY_ACTIVITY.get("hiking")).toContain(johnMuir);
    expect(ACTIVITY_PLACES_BY_ACTIVITY.get("backpacking")).toContain(johnMuir);
  });

  it("searches names, regions, countries and activity labels", () => {
    const gauley = ACTIVITY_PLACES.find((place) => place.slug === "gauley-river");
    expect(gauley).toBeDefined();
    expect(activityPlaceSearchText(gauley!)).toContain("west virginia");
    expect(activityPlaceSearchText(gauley!)).toContain("whitewater");
    expect(activityPlaceSearchText(gauley!)).toContain("kayaking");
  });
});
