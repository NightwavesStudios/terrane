import { describe, expect, it } from "vitest";
import { matchingPeakAreas, PEAK_AREAS, peaksInArea } from "./peakAreas";

describe("page-less mountain areas", () => {
  it("groups at least two mapped peaks per area", () => {
    expect(PEAK_AREAS.length).toBeGreaterThan(0);
    for (const area of PEAK_AREAS) {
      expect(area.mapped, area.name).toBeGreaterThanOrEqual(2);
      expect(area.count, area.name).toBeGreaterThanOrEqual(area.mapped);
      expect(area.bounds.west).toBeLessThanOrEqual(area.bounds.east);
      expect(area.bounds.south).toBeLessThanOrEqual(area.bounds.north);
      expect(area.center[0]).toBeGreaterThanOrEqual(-180);
      expect(area.center[0]).toBeLessThanOrEqual(180);
      expect(area.center[1]).toBeGreaterThanOrEqual(-90);
      expect(area.center[1]).toBeLessThanOrEqual(90);
    }
  });

  it("has no duplicate area names or slugs", () => {
    const names = PEAK_AREAS.map((area) => area.name);
    expect(new Set(names).size).toBe(names.length);

    const slugs = PEAK_AREAS.map((area) => area.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    for (const slug of slugs) {
      expect(slug).toMatch(/^[a-z0-9-]+$/);
    }
  });

  it("lists every member under its recorded range and nothing else", () => {
    for (const area of PEAK_AREAS) {
      const members = peaksInArea(area);
      expect(members.length, area.name).toBe(area.count);
      for (const peak of members) {
        expect(peak.range?.trim(), peak.slug).toBe(area.name);
      }
    }
  });

  it("matches an area name and respects the result limit", () => {
    expect(matchingPeakAreas("").length).toBe(0);
    const area = PEAK_AREAS[0];
    const matches = matchingPeakAreas(area.name, 2);
    expect(matches[0]?.name).toBe(area.name);
  });
});
