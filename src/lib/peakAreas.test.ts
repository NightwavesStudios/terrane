import { describe, expect, it } from "vitest";
import { matchingPeakAreas, PEAK_AREAS, peaksInArea } from "./peakAreas";

describe("page-less mountain areas", () => {
  it("groups at least two mapped peaks per area", () => {
    expect(PEAK_AREAS.length).toBeGreaterThan(50);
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

  it("has no duplicate area names or slugs and keeps the Adirondack group intact", () => {
    const names = PEAK_AREAS.map((area) => area.name);
    expect(new Set(names).size).toBe(names.length);

    const slugs = PEAK_AREAS.map((area) => area.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    for (const slug of slugs) {
      expect(slug).toMatch(/^[a-z0-9-]+$/);
    }

    const adirondacks = PEAK_AREAS.find(
      (area) => area.name === "Adirondack High Peaks",
    );
    expect(adirondacks?.count).toBe(46);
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
    const matches = matchingPeakAreas("lake district", 2);
    expect(matches.length).toBe(2);
    expect(matches.every((area) => area.name.includes("Lake District"))).toBe(
      true,
    );
  });

  it("keeps publisher section headings distinguishable from range names", () => {
    const section = PEAK_AREAS.find((area) => area.name.startsWith("34B: "));
    expect(section).toBeDefined();
    expect(PEAK_AREAS.some((area) => area.name === "Cairngorms")).toBe(true);
  });
});
