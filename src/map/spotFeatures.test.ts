import { describe, expect, it } from "vitest";
import type { ClimbingSpot } from "../lib/climbingSpots";
import { buildSpotFeatures } from "./spotFeatures";

function spot(overrides: Partial<ClimbingSpot> = {}): ClimbingSpot {
  return {
    slug: "griffin-falls-105923472",
    name: "Griffin Falls",
    sectorLabel: false,
    key: "105923472",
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
    kind: "crag",
    parentKey: null,
    childBuckets: [],
    disciplines: [],
    mountainProjectId: "105923472",
    mountainProjectUrl: "https://www.mountainproject.com/area/105923472",
    openBetaUrl: null,
    sourceUrl: "https://www.mountainproject.com/area/105923472",
    sourceTier: 1,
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
    expect(feature.properties.tier).toBe("local");
  });

  it("leaves an unusable coordinate off the globe", () => {
    expect(
      buildSpotFeatures([spot({ key: "ob000000000001", lat: null, lon: null })]),
    ).toEqual([]);
    expect(
      buildSpotFeatures([
        spot({ key: "ob000000000002", lat: 0, lon: 0 }),
        spot({ key: "ob000000000003", lat: 54, lon: -2 }),
      ]),
    ).toEqual([]);
  });

  it("promotes roots with many descendants and holds leaf crags for local zoom", () => {
    const root = spot({
      key: "root",
      slug: "big-area-root",
      name: "Big Area",
      kind: "area",
      childBuckets: [0],
    });
    const children = Array.from({ length: 20 }, (_, index) =>
      spot({
        key: `child-${index}`,
        slug: `child-${index}`,
        name: `Child ${index}`,
        kind: "crag",
        parentKey: "root",
        lat: 47.1 + index / 100,
        lon: -115.8,
      }),
    );
    const features = buildSpotFeatures([root, ...children]);
    const rootFeature = features.find(
      (feature) => feature.properties.slug === "big-area-root",
    );
    const childFeature = features.find(
      (feature) => feature.properties.slug === "child-0",
    );
    expect(rootFeature?.properties.tier).toBe("major");
    expect(rootFeature?.properties.minZoom).toBe(0);
    expect(rootFeature?.properties.descendants).toBe(20);
    expect(childFeature?.properties.tier).toBe("detail");
    expect(childFeature?.properties.minZoom).toBe(10);
  });

  it("adds a sub-area hub at a regional zoom but keeps its page and search", () => {
    const root = spot({ key: "root", slug: "root", name: "Root", kind: "area" });
    const hub = spot({
      key: "hub",
      slug: "hub",
      name: "Hub",
      kind: "area",
      parentKey: "root",
      childBuckets: [0],
      lat: 48.6,
    });
    const leaf = spot({
      key: "leaf",
      slug: "leaf",
      name: "Leaf",
      kind: "crag",
      parentKey: "hub",
      lat: 48.7,
    });
    const features = buildSpotFeatures([root, hub, leaf]);
    const bySlug = new Map(
      features.map((feature) => [feature.properties.slug, feature]),
    );
    expect(bySlug.get("hub")?.properties.tier).toBe("subarea");
    expect(bySlug.get("hub")?.properties.minZoom).toBe(8);
    expect(bySlug.get("leaf")?.properties.tier).toBe("detail");
    expect(bySlug.get("leaf")?.properties.minZoom).toBe(10);
  });

  it("holds a duplicate root coordinate until the close-zoom tier", () => {
    const first = spot({
      key: "first",
      slug: "first",
      name: "First",
      kind: "area",
      lat: 40.1,
      lon: -105.2,
    });
    const second = spot({
      key: "second",
      slug: "second",
      name: "Second",
      kind: "crag",
      lat: 40.1,
      lon: -105.2,
    });
    const features = buildSpotFeatures([first, second]);
    const tiers = features
      .map((feature) => [feature.properties.slug, feature.properties.tier])
      .sort();
    expect(tiers).toEqual([
      ["first", "local"],
      ["second", "detail"],
    ]);
  });

  it("carries the doability gate onto the rendered point", () => {
    const sources = [
      spot({ key: "source-only", slug: "source-only", doabilityVerified: false }),
      spot({ key: "verified", slug: "verified", doabilityVerified: true }),
    ];
    const features = buildSpotFeatures(sources);
    const bySlug = new Map(
      features.map((feature) => [feature.properties.slug, feature]),
    );
    expect(bySlug.get("source-only")?.properties.verified).toBe(false);
    expect(bySlug.get("verified")?.properties.verified).toBe(true);
  });

  it("labels hierarchy roles without claiming an official taxonomy", () => {
    const root = spot({
      key: "root",
      slug: "root",
      name: "Root",
      kind: "area",
      childBuckets: [0],
    });
    const child = spot({
      key: "child",
      slug: "child",
      name: "Child",
      kind: "crag",
      parentKey: "root",
    });
    const features = buildSpotFeatures([root, child]);
    const bySlug = new Map(
      features.map((feature) => [feature.properties.slug, feature]),
    );
    expect(bySlug.get("root")?.properties.role).toBe("Regional climbing area");
    expect(bySlug.get("child")?.properties.role).toBe("Crag");
  });

  it("draws the crag and never its section", () => {
    const crag = spot({
      key: "crag",
      slug: "crag",
      name: "Crag",
      kind: "area",
      lat: 33.89129,
      lon: -84.4413,
    });
    const section = spot({
      key: "section",
      slug: "section",
      name: "Section",
      kind: "crag",
      parentKey: "crag",
      mapPoint: false,
      lat: 33.88695,
      lon: -84.44285,
    });
    const features = buildSpotFeatures([crag, section]);
    expect(features.map((feature) => feature.properties.name)).toEqual(["Crag"]);
    expect(features[0].geometry.coordinates).toEqual([-84.4413, 33.89129]);
  });
});
