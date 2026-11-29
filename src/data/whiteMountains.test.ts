import { describe, expect, it } from "vitest";
import { PEAKS } from "./lists";
import type { DiscoveryCategory } from "../types/discovery";
import {
  DISCOVERY_CATEGORY_META,
  DISCOVERY_FAMILIES,
  DISCOVERY_KIND_META,
  DISCOVERY_REGIONS,
  WHITE_MOUNTAINS_PLACES,
  WHITE_MOUNTAINS_REGION,
  categoryKind,
  categoryLabel,
  discoveryLayer,
  familyBounds,
  familyForCategory,
  getPlace,
  inRegionBounds,
  kindCounts,
  kindLabel,
  placeKind,
  placesInCategory,
  placesInFamily,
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

  it("separates point places, routes and areas instead of counting it all as POI", () => {
    expect(kindCounts()).toEqual({ poi: 29, route: 3, area: 15 });
    expect(kindLabel("poi")).toBe("Place");
    expect(kindLabel("route")).toBe("Route");
    expect(kindLabel("area")).toBe("Area");
    expect(DISCOVERY_KIND_META.area.note).toContain("not a point");

    for (const family of DISCOVERY_FAMILIES) {
      const kinds = new Set(placesInFamily(family.id).map(placeKind));
      expect(kinds.size, family.id).toBe(1);
    }
    expect(
      placesInFamily("drives").every((place) => placeKind(place) === "route"),
    ).toBe(true);
    expect(
      placesInFamily("landscapes").every((place) => placeKind(place) === "area"),
    ).toBe(true);
    expect(
      placesInFamily("stays").every((place) => placeKind(place) === "poi"),
    ).toBe(true);
  });

  it("keeps every category table in agreement with its kind", () => {
    for (const category of Object.keys(
      DISCOVERY_CATEGORY_META,
    ) as DiscoveryCategory[]) {
      expect(["poi", "route", "area"], category).toContain(
        categoryKind(category),
      );
      expect(discoveryLayer(category), category).toBe(
        DISCOVERY_CATEGORY_META[category].layer,
      );
    }
  });

  it("cites a named source per record, never a bare coordinate node", () => {
    for (const place of WHITE_MOUNTAINS_PLACES) {
      const source = new URL(place.sourceUrl);
      expect(source.protocol, place.slug).toBe("https:");
      expect(source.host, place.slug).not.toBe("www.wikidata.org");
      expect(place.sourceLabel, place.slug).not.toBe("Wikidata");
    }
  });

  it("gives every record its own point, so nothing is a duplicated pin", () => {
    const points = WHITE_MOUNTAINS_PLACES.map(
      (place) => `${place.lat.toFixed(4)},${place.lon.toFixed(4)}`,
    );
    expect(new Set(points).size).toBe(WHITE_MOUNTAINS_PLACES.length);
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

  it("groups every place into exactly one browse family", () => {
    const counts = Object.fromEntries(
      DISCOVERY_FAMILIES.map((family) => [family.id, placesInFamily(family.id).length]),
    );
    expect(counts).toEqual({
      stays: 8,
      water: 13,
      passes: 6,
      drives: 3,
      heritage: 2,
      landscapes: 15,
    });

    const seen = new Set<string>();
    for (const family of DISCOVERY_FAMILIES) {
      for (const place of placesInFamily(family.id)) {
        expect(seen.has(place.slug), place.slug).toBe(false);
        seen.add(place.slug);
      }
    }
    expect(seen.size).toBe(WHITE_MOUNTAINS_PLACES.length);
    expect(familyForCategory("waterfall").id).toBe("water");
    expect(familyForCategory("park").id).toBe("landscapes");
    expect(familyForCategory("hut").label).toBe("Stays");
  });

  it("gives every family tight bounds around its own members", () => {
    for (const family of DISCOVERY_FAMILIES) {
      const places = placesInFamily(family.id);
      const bounds = familyBounds(family.id);
      expect(bounds, family.id).not.toBeNull();
      if (!bounds) continue;
      for (const place of places) {
        expect(inRegionBounds(place, bounds), `${family.id}/${place.slug}`).toBe(
          true,
        );
      }
      expect(places.some((place) => place.lon === bounds.west)).toBe(true);
      expect(places.some((place) => place.lon === bounds.east)).toBe(true);
      expect(places.some((place) => place.lat === bounds.south)).toBe(true);
      expect(places.some((place) => place.lat === bounds.north)).toBe(true);
    }
  });
});
