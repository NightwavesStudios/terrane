import { describe, expect, it } from "vitest";
import type { ClimbingSpot } from "../lib/climbingSpots";
import type { CaveSystem } from "../lib/caves";
import type { ActivityPlace } from "../types/activity";
import type { Peak } from "../types/geography";
import { buildOverviewFeatures } from "./overviewFeatures";

describe("buildOverviewFeatures", () => {
  it("combines every record type and keeps only climbing roots", () => {
    const features = buildOverviewFeatures({
      activities: {
        "mountains-trails": [
          {
            slug: "trail",
            name: "Trail",
            lat: 1,
            lon: 2,
          } as unknown as ActivityPlace,
        ],
      },
      peaks: [
        {
          slug: "peak",
          name: "Peak",
          lat: 3,
          lon: 4,
          elevationM: 100,
        } as Peak,
      ],
      spots: [
        {
          slug: "root",
          name: "Root",
          lat: 5,
          lon: 6,
          parentKey: null,
        } as unknown as ClimbingSpot,
        {
          slug: "child",
          name: "Child",
          lat: 7,
          lon: 8,
          parentKey: "root",
        } as unknown as ClimbingSpot,
      ],
      caves: [
        {
          slug: "cave",
          name: "Cave",
          lat: 9,
          lon: 10,
        } as unknown as CaveSystem,
      ],
    });

    expect(features.map((feature) => feature.properties.kind)).toEqual([
      "activity",
      "peak",
      "spot",
      "cave",
    ]);
    expect(features.map((feature) => feature.properties.category)).toEqual([
      "mountains-trails",
      "peak",
      "spot",
      "cave",
    ]);
    expect(features.map((feature) => feature.properties.slug)).not.toContain(
      "child",
    );
  });

  it("drops missing and null-island coordinates instead of placing them", () => {
    const features = buildOverviewFeatures({
      activities: {},
      peaks: [],
      spots: [],
      caves: [
        {
          slug: "missing",
          name: "Missing",
          lat: 0,
          lon: 0,
        } as unknown as CaveSystem,
      ],
    });
    expect(features).toEqual([]);
  });
});
