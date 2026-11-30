import { describe, expect, it } from "vitest";
import { matchingPeakAreas, PEAK_AREAS } from "./peakAreas";

describe("page-less mountain areas", () => {
  it("groups at least two mapped peaks per area", () => {
    expect(PEAK_AREAS.length).toBeGreaterThan(50);
    for (const area of PEAK_AREAS) {
      expect(area.count).toBeGreaterThanOrEqual(2);
      expect(area.bounds.west).toBeLessThanOrEqual(area.bounds.east);
      expect(area.bounds.south).toBeLessThanOrEqual(area.bounds.north);
      expect(area.center[0]).toBeGreaterThanOrEqual(-180);
      expect(area.center[0]).toBeLessThanOrEqual(180);
      expect(area.center[1]).toBeGreaterThanOrEqual(-90);
      expect(area.center[1]).toBeLessThanOrEqual(90);
    }
  });

  it("has no duplicate area names and keeps the Adirondack group intact", () => {
    const names = PEAK_AREAS.map((area) => area.name);
    expect(new Set(names).size).toBe(names.length);
    const adirondacks = PEAK_AREAS.find(
      (area) => area.name === "Adirondack High Peaks",
    );
    expect(adirondacks?.count).toBe(46);
  });

  it("matches an area name and respects the result limit", () => {
    expect(matchingPeakAreas("").length).toBe(0);
    const matches = matchingPeakAreas("lake district", 2);
    expect(matches.length).toBe(2);
    expect(matches.every((area) => area.name.includes("Lake District"))).toBe(
      true,
    );
  });
});
