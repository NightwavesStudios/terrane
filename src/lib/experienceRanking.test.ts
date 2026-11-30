import { describe, expect, it } from "vitest";
import {
  distanceBand,
  diversifyExperiences,
  rankExperiences,
  rankExperienceSections,
} from "./experienceRanking";
import type { ExperienceIndexEntry } from "../types/experience";

function entry(
  id: string,
  overrides: Partial<ExperienceIndexEntry> = {},
): ExperienceIndexEntry {
  return {
    id,
    name: `Experience ${id}`,
    kind: "destination",
    type: "crag",
    activities: ["rock_climbing"],
    lat: 39.1,
    lon: -106.2,
    country: "United States",
    region: "Colorado",
    placeKind: "spot",
    placeId: id,
    canonicalUrl: `/places/${id}`,
    summary: "A test crag.",
    quality: 50,
    sourceCount: 1,
    verificationLevel: "source_supported",
    reviewMode: "source_audit",
    searchText: `experience ${id} colorado united states crag rock climbing`,
    ...overrides,
  };
}

const origin = { lat: 39.1, lon: -106.2 };

describe("distanceBand", () => {
  it("keeps the published boundaries explicit", () => {
    expect(distanceBand(0)).toBe("near");
    expect(distanceBand(29.9)).toBe("near");
    expect(distanceBand(30)).toBe("local");
    expect(distanceBand(89.9)).toBe("local");
    expect(distanceBand(90)).toBe("day");
    expect(distanceBand(179.9)).toBe("day");
    expect(distanceBand(180)).toBe("trip");
  });
});

describe("rankExperiences", () => {
  it("uses evidence quality and straight-line distance, not popularity", () => {
    const near = entry("near", { quality: 50, lat: 39.1, lon: -106.2 });
    const far = entry("far", { quality: 60, lat: 39.8, lon: -106.2 });
    const ranked = rankExperiences([far, near], { location: origin });
    expect(ranked[0].entry.id).toBe("near");
    expect(ranked[0].km).toBeLessThan(1);
    expect(ranked[1].band).toBe("local");
  });

  it("filters by activity and radius before sorting", () => {
    const climbing = entry("climbing", {
      activities: ["rock_climbing"],
      lat: 39.1,
      lon: -106.2,
    });
    const hiking = entry("hiking", {
      activities: ["hiking"],
      lat: 39.1,
      lon: -106.2,
    });
    const distant = entry("distant", { lat: 41.1, lon: -106.2 });
    const ranked = rankExperiences([climbing, hiking, distant], {
      location: origin,
      activities: ["rock_climbing"],
      radiusKm: 180,
    });
    expect(ranked.map((item) => item.entry.id)).toEqual(["climbing"]);
  });

  it("returns distance null when no location is available", () => {
    const ranked = rankExperiences([entry("a")]);
    expect(ranked[0].km).toBeNull();
    expect(ranked[0].band).toBeNull();
  });
});

describe("diversifyExperiences", () => {
  it("limits one type on the first pass and fills the rest without losing slots", () => {
    const ranked = rankExperiences([
      entry("a", { type: "crag" }),
      entry("b", { type: "crag" }),
      entry("c", { type: "crag" }),
      entry("d", { type: "summit_objective", activities: ["hiking"] }),
    ]);
    const picked = diversifyExperiences(ranked, 4, 2);
    expect(picked).toHaveLength(4);
    expect(picked.map((item) => item.entry.id)).toContain("d");
  });

  it("can keep a strict type cap for distance sections", () => {
    const ranked = rankExperiences([
      entry("a", { type: "crag" }),
      entry("b", { type: "crag" }),
      entry("c", { type: "crag" }),
      entry("d", { type: "summit_objective", activities: ["hiking"] }),
    ]);
    const picked = diversifyExperiences(ranked, 4, 2, false);
    expect(picked.map((item) => item.entry.id)).toEqual(["a", "b", "d"]);
  });
});

describe("rankExperienceSections", () => {
  it("groups ranked experiences into the four distance bands", () => {
    const sections = rankExperienceSections(
      [
        entry("near", { lat: 39.1, lon: -106.2 }),
        entry("day", { lat: 40.1, lon: -106.2 }),
        entry("trip", { lat: 42.1, lon: -106.2 }),
      ],
      origin,
    );
    expect(sections.map((section) => section.band)).toEqual([
      "near",
      "day",
      "trip",
    ]);
  });

  it("fills a single-type band but keeps the type cap when a band has variety", () => {
    const sections = rankExperienceSections(
      [
        entry("cave-a", { type: "cave_trip", activities: ["caving"], lat: 44.1 }),
        entry("cave-b", { type: "cave_trip", activities: ["caving"], lat: 44.2 }),
        entry("cave-c", { type: "cave_trip", activities: ["caving"], lat: 44.3 }),
        entry("cave-d", { type: "cave_trip", activities: ["caving"], lat: 44.4 }),
      ],
      origin,
      ["caving"],
    );
    expect(sections[0].items).toHaveLength(4);

    const mixed = rankExperienceSections(
      [
        entry("peak-a", { type: "summit_objective", lat: 44.1 }),
        entry("peak-b", { type: "summit_objective", lat: 44.2 }),
        entry("peak-c", { type: "summit_objective", lat: 44.3 }),
        entry("crag", { type: "crag", lat: 44.4 }),
      ],
      origin,
    );
    expect(mixed[0].items.filter((item) => item.entry.type === "summit_objective")).toHaveLength(2);
    expect(mixed[0].items.some((item) => item.entry.type === "crag")).toBe(true);
  });
});
