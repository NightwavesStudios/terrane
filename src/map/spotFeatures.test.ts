import { describe, expect, it } from "vitest";
import type { ClimbingSpot } from "../lib/climbingSpots";
import { buildSpotFeatures } from "./spotFeatures";

function spot(overrides: Partial<ClimbingSpot> = {}): ClimbingSpot {
  return {
    slug: "griffin-falls-105923472",
    name: "Griffin Falls",
    key: "105923472",
    country: "USA",
    region: "Montana",
    lat: 48.5,
    lon: -115.25,
    kind: "crag",
    parentKey: null,
    childBuckets: [],
    disciplines: [],
    mountainProjectId: "105923472",
    mountainProjectUrl: "https://www.mountainproject.com/area/105923472",
    searchText: "griffin falls montana usa",
    ...overrides,
  };
}

describe("climbing spot globe features", () => {
  it("uses lon, lat order and keeps the stable slug", () => {
    const [feature] = buildSpotFeatures([spot()]);
    expect(feature.type).toBe("Feature");
    expect(feature.geometry.coordinates).toEqual([-115.25, 48.5]);
    expect(feature.properties.slug).toBe("griffin-falls-105923472");
    expect(feature.properties.kind).toBe("crag");
  });

  it("leaves a spot without coordinates off the globe", () => {
    expect(
      buildSpotFeatures([spot({ key: "ob000000000001", lat: null, lon: null })]),
    ).toEqual([]);
  });

  it("keeps sub-spots off the globe so only top-level areas show", () => {
    expect(
      buildSpotFeatures([
        spot(),
        spot({ key: "ob000000000002", name: "The Slab", parentKey: "105923472" }),
      ]).map((feature) => feature.properties.name),
    ).toEqual(["Griffin Falls"]);
  });
});
