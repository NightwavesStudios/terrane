import { describe, expect, it } from "vitest";
import { PEAKS, PLACES } from "../data/catalogue";
import { buildPlaceFeatures } from "./placeFeatures";

describe("buildPlaceFeatures", () => {
  it("creates one mapped feature for every sourced non-peak place", () => {
    const features = buildPlaceFeatures(PLACES);
    const slugs = features.map((feature) => feature.properties.slug);

    expect(features).toHaveLength(PLACES.length);
    expect(new Set(slugs).size).toBe(features.length);
    expect(new Set(slugs)).toEqual(
      new Set(
        PLACES.filter(
          (place) =>
            typeof place.lat === "number" && typeof place.lon === "number",
        ).map((place) => place.slug),
      ),
    );
  });

  it("never turns a peak into a crag marker", () => {
    const placeSlugs = new Set(
      buildPlaceFeatures(PLACES).map((feature) => feature.properties.slug),
    );
    for (const peak of PEAKS) {
      expect(placeSlugs.has(peak.slug), peak.slug).toBe(false);
    }
  });
});
