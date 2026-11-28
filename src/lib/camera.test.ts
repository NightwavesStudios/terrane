import { describe, expect, it } from "vitest";
import { clusterDiscoveryZoom } from "./camera";

describe("clusterDiscoveryZoom", () => {
  it("dives past a cluster instead of nudging it apart", () => {
    expect(clusterDiscoveryZoom(2, 3.2)).toBe(10.5);
    expect(clusterDiscoveryZoom(8, 8.4)).toBe(10.5);
    expect(clusterDiscoveryZoom(9, 9)).toBe(11.5);
    expect(clusterDiscoveryZoom(9, 13.2)).toBe(13.5);
    expect(clusterDiscoveryZoom(12, 12.3)).toBe(13.5);
  });
});
