import { describe, expect, it } from "vitest";
import {
  DISCOVERY_CATEGORY_META,
  WHITE_MOUNTAINS_PLACES,
} from "../data/whiteMountains";
import { buildPlaceFeatures } from "./placeFeatures";

describe("buildPlaceFeatures", () => {
  it("creates one point feature for every discovery place", () => {
    const features = buildPlaceFeatures(WHITE_MOUNTAINS_PLACES);
    expect(features).toHaveLength(47);
    expect(new Set(features.map((feature) => feature.properties.slug)).size).toBe(
      features.length,
    );
  });

  it("carries the map fields the discovery layers read", () => {
    const features = buildPlaceFeatures(WHITE_MOUNTAINS_PLACES);
    for (const feature of features) {
      const place = WHITE_MOUNTAINS_PLACES.find(
        (candidate) => candidate.slug === feature.properties.slug,
      );
      expect(place).toBeDefined();
      expect(feature.properties.name).toBe(place?.name);
      expect(feature.properties.category).toBe(place?.category);
      expect(feature.properties.layer).toBe(
        DISCOVERY_CATEGORY_META[place!.category].layer,
      );
      expect(feature.geometry.coordinates).toEqual([place!.lon, place!.lat]);
    }
  });
});
