import { describe, expect, it } from "vitest";
import {
  ACTIVITY_COUNTS,
  ACTIVITY_META,
  ACTIVITY_PLACES,
  ACTIVITY_PLACES_BY_ACTIVITY,
  activityPlaceSearchText,
} from "../data/activityPlaces";
import { ACTIVITY_DEFINITIONS, type ActivityId } from "../types/activity";

const ACTIVITY_IDS = new Set(ACTIVITY_DEFINITIONS.map((activity) => activity.id));
const FACILITY_WORDS =
  /\b(lodge|hotel|motel|hostel|restaurant|cafe|café|parking|rental|resort|campground|visitor centre)\b/i;

describe("curated activity places", () => {
  it("publishes every wanted activity with a substantial verified set", () => {
    expect(ACTIVITY_PLACES).toHaveLength(ACTIVITY_META.count);
    expect(ACTIVITY_META.count).toBeGreaterThanOrEqual(900);
    expect(ACTIVITY_META.countries).toBeGreaterThanOrEqual(50);
    expect(ACTIVITY_META.activities).toBe(10);
    for (const activity of ACTIVITY_DEFINITIONS) {
      expect(ACTIVITY_COUNTS[activity.id], activity.id).toBeGreaterThanOrEqual(40);
      expect(
        ACTIVITY_PLACES_BY_ACTIVITY.get(activity.id)?.length,
        activity.id,
      ).toBeGreaterThanOrEqual(40);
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
      const nameKey = `${place.name.toLowerCase()}|${place.country.toLowerCase()}`;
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
      expect(FACILITY_WORDS.test(place.name), place.name).toBe(false);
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
