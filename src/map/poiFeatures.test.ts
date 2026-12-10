import { describe, expect, it } from "vitest";
import type { AlpineObjective, FerrataRoute } from "../lib/catalogueRows";
import type { CaveSystem } from "../lib/caves";
import type { ClimbingSpot } from "../lib/climbingSpots";
import type { ActivityPlace } from "../types/activity";
import type { Peak } from "../types/geography";
import { buildPoiFeatures, POI_CATEGORIES } from "./poiFeatures";
import { poiPieCategories } from "./poiClusterIcon";

function spot(overrides: Partial<ClimbingSpot> = {}): ClimbingSpot {
  return {
    slug: "root",
    name: "Root",
    key: "root",
    country: "USA",
    region: "Montana",
    lat: 48.5,
    lon: -115.25,
    coordinateQuality: "mapped",
    verification: "recorded",
    verifiedArticle: null,
    doabilityVerified: false,
    doabilitySource: null,
    climbTotal: 0,
    hasRecordedClimbs: false,
    mapPoint: true,
    sectorLabel: false,
    kind: "area",
    parentKey: null,
    childBuckets: [],
    disciplines: [],
    mountainProjectId: null,
    mountainProjectUrl: "",
    openBetaUrl: null,
    sourceUrl: "https://example.test/root",
    sourceTier: 1,
    searchText: "root montana usa",
    ...overrides,
  };
}

function cave(overrides: Partial<CaveSystem> = {}): CaveSystem {
  return {
    key: "cave",
    slug: "cave",
    name: "Cave",
    country: "USA",
    lat: 9,
    lon: 10,
    elevationM: null,
    entrances: [],
    ...overrides,
  } as CaveSystem;
}

function peak(overrides: Partial<Peak> = {}): Peak {
  return {
    slug: "peak",
    name: "Peak",
    lat: 3,
    lon: 4,
    elevationM: 100,
    ascent: "hike",
    ...overrides,
  } as Peak;
}

function place(
  slug: string,
  lat: number,
  lon: number,
): ActivityPlace {
  return {
    slug,
    name: slug,
    lat,
    lon,
    country: "USA",
    region: "Montana",
    activities: ["hiking"],
  } as unknown as ActivityPlace;
}

const NO_INPUT = {
  activities: {},
  peaks: [],
  spots: [],
  caves: [],
  ferrata: [],
  alpine: [],
};

describe("buildPoiFeatures", () => {
  it("puts every family in one list with its kind and category", () => {
    const features = buildPoiFeatures({
      ...NO_INPUT,
      activities: {
        "mountains-trails": [place("trail", 1, 2)],
      },
      peaks: [peak()],
      caves: [cave()],
      ferrata: [
        {
          slug: "route",
          name: "Route",
          lat: 11,
          lon: 12,
          verification: "verified",
        } as FerrataRoute,
      ],
      alpine: [
        {
          slug: "objective",
          name: "Objective",
          lat: 13,
          lon: 14,
          verification: "verified",
        } as AlpineObjective,
      ],
    });

    expect(features.map((feature) => feature.properties.kind)).toEqual([
      "activity",
      "peak",
      "cave",
      "ferrata",
      "alpine",
    ]);
    expect(features.map((feature) => feature.properties.category)).toEqual([
      "mountains-trails",
      "peak",
      "cave",
      "ferrata",
      "alpine",
    ]);
  });

  it("keeps every climbing point, not only the roots", () => {
    const features = buildPoiFeatures({
      ...NO_INPUT,
      spots: [
        spot({ key: "root", slug: "root", childBuckets: [0] }),
        spot({ key: "child", slug: "child", parentKey: "root", lat: 48.6 }),
        spot({ key: "leaf", slug: "leaf", parentKey: "child", lat: 48.7 }),
      ],
    });

    expect(features.map((feature) => feature.properties.slug).sort()).toEqual([
      "child",
      "leaf",
      "root",
    ]);
    expect(features.every((feature) => feature.properties.category === "spot")).toBe(
      true,
    );
  });

  it("draws the catalogue as a group of places, one row at a time", () => {
    const spots = [
      spot({ key: "root", slug: "root", childBuckets: [0] }),
      spot({ key: "child", slug: "child", parentKey: "root", lat: 48.6 }),
    ];
    const features = buildPoiFeatures({
      ...NO_INPUT,
      spots,
      peaks: [peak({ slug: "peak", lat: 48.55, lon: -115.2 })],
    });

    /* The group mask must name every category the list holds, so a pie and its
       number describe the same places. */
    const mask = POI_CATEGORIES.map((category) =>
      features.some((feature) => feature.properties.category === category)
        ? "1"
        : "0",
    ).join("");
    expect(poiPieCategories(mask)).toEqual(["peak", "spot"]);
    expect(features).toHaveLength(3);
  });

  it("drops missing and null-island coordinates instead of placing them", () => {
    const features = buildPoiFeatures({
      ...NO_INPUT,
      caves: [cave({ key: "missing", slug: "missing", name: "Missing", lat: 0, lon: 0 })],
    });
    expect(features).toEqual([]);
  });

  it("marks only a source-verified route as verified", () => {
    const features = buildPoiFeatures({
      ...NO_INPUT,
      ferrata: [
        {
          slug: "a",
          name: "A",
          lat: 1,
          lon: 1,
          verification: "verified",
        } as FerrataRoute,
        {
          slug: "b",
          name: "B",
          lat: 2,
          lon: 2,
          verification: "corroborated",
        } as FerrataRoute,
      ],
    });
    expect(features.map((feature) => feature.properties.verified)).toEqual([
      true,
      false,
    ]);
  });
});
