import { describe, expect, it } from "vitest";
import {
  areaFocusZoom,
  boundsCenter,
  boundsFitZoom,
  boundsOfPoints,
  clusterDiscoveryZoom,
  collectionHeadroom,
  placeFocusZoom,
} from "./camera";

describe("collectionHeadroom", () => {
  it("holds back at least one zoom step and grows slowly with the group", () => {
    expect(collectionHeadroom(1)).toBe(1);
    expect(collectionHeadroom(2)).toBeGreaterThan(1);
    expect(collectionHeadroom(5)).toBeCloseTo(1.116, 3);
    expect(collectionHeadroom(47)).toBeCloseTo(1.2, 5);
  });

  it("caps the headroom so a big collection still reads as a collection", () => {
    expect(collectionHeadroom(5000)).toBe(1.2);
  });
});

describe("clusterDiscoveryZoom", () => {
  it("lands a zoom step short of the fit instead of on its edge", () => {
    expect(clusterDiscoveryZoom(2, 14, 5)).toBeCloseTo(12.884, 3);
    expect(clusterDiscoveryZoom(8, 18, 47)).toBeCloseTo(16.8, 5);
    expect(clusterDiscoveryZoom(9, 18, 53)).toBeCloseTo(16.8, 5);
  });

  it("has no fixed dive floor when the group fits shallower", () => {
    expect(clusterDiscoveryZoom(1, 7.4, 100)).toBeCloseTo(6.2, 5);
    expect(clusterDiscoveryZoom(9, 18, 2)).toBeCloseTo(16.95, 5);
  });

  it("keeps every member inside the fitted frame for the next zoom step", () => {
    for (const [count, fit] of [
      [2, 12],
      [47, 8.4],
      [1106, 4.2],
    ] as const) {
      const zoom = clusterDiscoveryZoom(fit - 3, fit, count);
      expect(zoom).toBeLessThan(fit);
      expect(zoom + 1).toBeLessThanOrEqual(fit);
      expect(zoom).toBeGreaterThanOrEqual(fit - collectionHeadroom(count));
    }
  });

  it("never passes the fit and never goes below the ground", () => {
    expect(clusterDiscoveryZoom(5, 4.2, 10)).toBeLessThanOrEqual(4.2);
    expect(clusterDiscoveryZoom(5, 4.2, 10)).toBeGreaterThanOrEqual(0);
    expect(clusterDiscoveryZoom(0, 0.5, 50)).toBeGreaterThanOrEqual(0);
  });

  it("moves inward even when the collection already fills the view", () => {
    expect(clusterDiscoveryZoom(8, 8.5, 100)).toBe(8.4);
    expect(clusterDiscoveryZoom(8.3, 8.5, 100)).toBe(8.5);
  });

  it("makes a small safe move when leaves are unavailable", () => {
    expect(clusterDiscoveryZoom(2)).toBe(2.75);
    expect(clusterDiscoveryZoom(9)).toBe(9.75);
    expect(clusterDiscoveryZoom(13)).toBe(13.75);
  });
});

describe("areaFocusZoom", () => {
  it("leaves a full zoom step of context below the fitted region", () => {
    expect(areaFocusZoom(8.46, 47)).toBeCloseTo(7.26, 2);
    expect(areaFocusZoom(8.46, 47) + 1).toBeLessThanOrEqual(8.46);
  });

  it("never drops below the ground", () => {
    expect(areaFocusZoom(0.4, 47)).toBe(0);
  });
});

describe("boundsOfPoints", () => {
  it("returns null for an empty group", () => {
    expect(boundsOfPoints([])).toBeNull();
  });

  it("finds the edges of a cluster", () => {
    expect(
      boundsOfPoints([
        [-71.5, 44.1],
        [-71.3, 44.3],
        [-71.4, 44.0],
      ]),
    ).toEqual({ west: -71.5, south: 44, east: -71.3, north: 44.3 });
  });

  it("centres the fitted view on those edges", () => {
    expect(
      boundsCenter({ west: -71.5, south: 44, east: -71.3, north: 44.3 }),
    ).toEqual([-71.4, 44.15]);
  });

  it("takes the short way around the date line", () => {
    expect(
      boundsOfPoints([
        [179, 10],
        [-179, 10],
        [-178, 11],
      ]),
    ).toEqual({ west: 179, south: 10, east: 182, north: 11 });
  });
});

describe("boundsFitZoom", () => {
  const oneDegree = { west: -71.5, south: 43.5, east: -70.5, north: 44.5 };

  it("fits a one-degree box inside a landscape stage", () => {
    const zoom = boundsFitZoom(oneDegree, 1000, 700, 50);
    expect(zoom).toBeGreaterThan(7.9);
    expect(zoom).toBeLessThan(8.6);
  });

  it("zooms out for a wider box and for more padding", () => {
    const flat = { west: -71.5, south: 44.0, east: -70.5, north: 44.2 };
    const wider = { ...flat, west: -72.5 };
    expect(boundsFitZoom(wider, 1000, 700, 50)).toBeLessThan(
      boundsFitZoom(flat, 1000, 700, 50),
    );
    expect(boundsFitZoom(flat, 1000, 700, 150)).toBeLessThan(
      boundsFitZoom(flat, 1000, 700, 20),
    );
  });

  it("clamps to the map's practical zoom range", () => {
    const point = { west: -71.4, south: 44.2, east: -71.4, north: 44.2 };
    expect(boundsFitZoom(point, 1000, 700, 50)).toBe(18);
  });
});

describe("placeFocusZoom", () => {
  it("moves in without taking a waterfall to street level", () => {
    expect(placeFocusZoom(1)).toBe(10.2);
    expect(placeFocusZoom(10)).toBe(11.1);
    expect(placeFocusZoom(14)).toBe(12.2);
  });
});
