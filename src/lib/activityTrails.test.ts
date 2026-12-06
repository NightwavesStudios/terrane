import { describe, expect, it } from "vitest";
import { findTrail, isTrailRoute, type TrailCatalogue } from "./activityTrails";

const catalogue: TrailCatalogue = {
  version: 1,
  checkedAt: "2026-12-06",
  attribution: { label: "OpenStreetMap", license: "ODbL 1.0", url: "https://www.openstreetmap.org/copyright" },
  coverage: { published: 1, points: 2, routes: 1 },
  trails: [
    {
      slug: "bear-peak",
      name: "Bear Peak",
      group: "mountains-trails",
      activities: ["hiking"],
      osmType: "relation",
      osmId: 1,
      distanceKm: 5.2,
      difficulty: "intermediate",
      bbox: [0, 0, 1, 1],
      lines: [
        [
          [0, 0],
          [1, 1],
        ],
      ],
      sourceUrl: "https://www.openstreetmap.org/relation/1",
    },
  ],
  routes: [
    {
      slug: "appalachian-trail",
      name: "Appalachian Trail",
      kind: "route",
      group: "mountains-trails",
      activities: ["hiking"],
      country: "United States",
      states: ["Georgia", "Maine"],
      distanceKm: 3400,
      difficulty: "intermediate",
      bbox: [-84, 34, -68, 45],
      lines: [
        [
          [-84, 34],
          [-68, 45],
        ],
      ],
      sourceUrl: "https://www.openstreetmap.org/relation/156553",
      checkedAt: "2026-12-06",
    },
  ],
};

describe("activity trail lookup", () => {
  it("finds a trail place by slug", () => {
    expect(findTrail(catalogue, "bear-peak")?.name).toBe("Bear Peak");
  });

  it("finds a long-distance route and marks it as a route", () => {
    const route = findTrail(catalogue, "appalachian-trail");
    expect(route).toBeDefined();
    expect(route && isTrailRoute(route)).toBe(true);
  });

  it("returns undefined for an unknown slug", () => {
    expect(findTrail(catalogue, "not-a-trail")).toBeUndefined();
  });
});
