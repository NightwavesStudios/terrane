import { describe, expect, it } from "vitest";
import { accuracyRing, distanceKm } from "./geo";

describe("accuracyRing", () => {
  it("returns a closed ring of points at the accuracy radius", () => {
    const ring = accuracyRing(44.27, -71.3, 250);
    expect(ring).toHaveLength(65);
    expect(ring[0]).toEqual(ring[ring.length - 1]);
    for (const [lon, lat] of ring) {
      expect(distanceKm(44.27, -71.3, lat, lon)).toBeCloseTo(0.25, 1);
    }
  });

  it("keeps a small fix small", () => {
    const ring = accuracyRing(0, 0, 30);
    expect(ring.length).toBeGreaterThan(8);
    expect(distanceKm(0, 0, ring[8][1], ring[8][0])).toBeCloseTo(0.03, 2);
  });

  it("omits an unknown or invalid accuracy", () => {
    expect(accuracyRing(44, -71, 0)).toEqual([]);
    expect(accuracyRing(Number.NaN, -71, 50)).toEqual([]);
  });
});
