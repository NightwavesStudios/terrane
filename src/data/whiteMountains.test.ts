import { describe, expect, it } from "vitest";
import { PEAKS } from "./lists";
import {
  DISCOVERY_CATEGORY_META,
  DISCOVERY_REGIONS,
  WHITE_MOUNTAINS_PLACES,
  WHITE_MOUNTAINS_REGION,
  categoryLabel,
  discoveryLayer,
  getPlace,
  inRegionBounds,
  placesInCategory,
  placesInRegion,
} from "./whiteMountains";

describe("White Mountains discovery pilot", () => {
  it("publishes 47 non-peak places in one region", () => {
    expect(WHITE_MOUNTAINS_PLACES).toHaveLength(47);
    expect(new Set(WHITE_MOUNTAINS_PLACES.map((place) => place.slug)).size).toBe(
      WHITE_MOUNTAINS_PLACES.length,
    );
    expect(new Set(WHITE_MOUNTAINS_PLACES.map((place) => place.name)).size).toBe(
      WHITE_MOUNTAINS_PLACES.length,
    );
    for (const place of WHITE_MOUNTAINS_PLACES) {
      expect(place.regionId).toBe(WHITE_MOUNTAINS_REGION.id);
      expect(inRegionBounds(place, WHITE_MOUNTAINS_REGION.bounds)).toBe(true);
    }
    expect(placesInRegion(WHITE_MOUNTAINS_REGION.id)).toHaveLength(47);
    expect(DISCOVERY_REGIONS.map((region) => region.slug)).toEqual([
      "white-mountains",
    ]);
  });

  it("is not a second copy of the peak catalogue", () => {
    const peakNames = new Set(PEAKS.map((peak) => peak.name.toLowerCase()));
    for (const place of WHITE_MOUNTAINS_PLACES) {
      expect(peakNames.has(place.name.toLowerCase()), place.slug).toBe(false);
    }
  });

  it("gives every place a checkable source and usable copy", () => {
    for (const place of WHITE_MOUNTAINS_PLACES) {
      expect(place.summary.length, place.slug).toBeGreaterThan(30);
      expect(place.detail.length, place.slug).toBeGreaterThan(100);
      expect(place.access.length, place.slug).toBeGreaterThan(10);
      expect(place.sourceUrl, place.slug).toMatch(/^https:\/\//);
      expect(place.sourceLabel.length, place.slug).toBeGreaterThan(2);
      expect(Number.isFinite(place.lat), place.slug).toBe(true);
      expect(Number.isFinite(place.lon), place.slug).toBe(true);
      expect(place.lat, place.slug).toBeGreaterThan(-90);
      expect(place.lat, place.slug).toBeLessThan(90);
      expect(place.lon, place.slug).toBeGreaterThan(-180);
      expect(place.lon, place.slug).toBeLessThan(180);
    }
  });

  it("covers landscapes and experiences, not only waterfalls", () => {
    const counts = new Map<string, number>();
    for (const place of WHITE_MOUNTAINS_PLACES) {
      counts.set(place.category, (counts.get(place.category) ?? 0) + 1);
    }
    expect(counts.get("hut")).toBe(8);
    expect(counts.get("waterfall")).toBe(7);
    expect(counts.get("lake")).toBe(6);
    expect(counts.get("range")).toBe(7);
    expect(counts.get("park")).toBe(7);
    expect(counts.get("notch")).toBe(3);
    expect(counts.get("ravine")).toBe(3);
    expect(counts.get("drive")).toBe(3);
    expect(counts.get("heritage")).toBe(2);
    expect(counts.get("wilderness")).toBe(1);
    expect(
      WHITE_MOUNTAINS_PLACES.filter((place) => discoveryLayer(place.category) === "landscape"),
    ).toHaveLength(15);
    expect(
      WHITE_MOUNTAINS_PLACES.filter((place) => discoveryLayer(place.category) === "experience"),
    ).toHaveLength(32);
  });

  it("exposes category labels and lookup helpers", () => {
    expect(categoryLabel("hut")).toBe("Mountain hut");
    expect(discoveryLayer("lake")).toBe("experience");
    expect(discoveryLayer("range")).toBe("landscape");
    expect(getPlace("tuckerman-ravine")?.name).toBe("Tuckerman Ravine");
    expect(getPlace("not-a-place")).toBeUndefined();
    expect(placesInCategory("waterfall")).toHaveLength(7);
    for (const category of Object.keys(DISCOVERY_CATEGORY_META)) {
      expect(placesInCategory(category as keyof typeof DISCOVERY_CATEGORY_META).length).toBeGreaterThan(0);
    }
  });
});
