import { describe, expect, it } from "vitest";
import {
  boundsCenter,
  boundsFitZoom,
  boundsOfPoints,
  clusterDiscoveryZoom,
  placeFocusZoom,
} from "./camera";

describe("clusterDiscoveryZoom", () => {
  it("keeps the decisive dive when the whole group fits", () => {
    expect(clusterDiscoveryZoom(2, 3.2, 14)).toBe(10.5);
    expect(clusterDiscoveryZoom(8, 8.4, 18)).toBe(10.5);
    expect(clusterDiscoveryZoom(9, 9, 18)).toBe(11.5);
    expect(clusterDiscoveryZoom(9, 13.2, 18)).toBe(13.5);
    expect(clusterDiscoveryZoom(12, 12.3, 18)).toBe(13.5);
  });

  it("stops at the fit zoom instead of pushing a wide group off screen", () => {
    expect(clusterDiscoveryZoom(1, 7, 7.4)).toBe(7.4);
    expect(clusterDiscoveryZoom(9, 13.2, 11.5)).toBe(11.5);
  });

  it("honours a fit below the current view so every member stays visible", () => {
    expect(clusterDiscoveryZoom(5, 9, 4.2)).toBe(4.2);
  });

  it("never falls back to the extreme dive when leaves are unavailable", () => {
    expect(clusterDiscoveryZoom(2, 3.2)).toBe(2.75);
    expect(clusterDiscoveryZoom(9, 9)).toBe(9.75);
    expect(clusterDiscoveryZoom(13, 13)).toBe(13.5);
  });

  it("uses the fit zoom only as a ceiling, not as a target", () => {
    expect(clusterDiscoveryZoom(1, 9, 11)).toBe(10.5);
    expect(clusterDiscoveryZoom(3, 6, 14)).toBe(10.5);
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
