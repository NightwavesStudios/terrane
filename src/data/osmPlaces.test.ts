import { describe, expect, it } from "vitest";
import { DISCIPLINES, PLACE_KINDS } from "../types/catalogue";
import { OSM_PLACES } from "./osmPlaces";

describe("OpenStreetMap place layer", () => {
  it("imports every named, located element from the generated snapshot", () => {
    expect(OSM_PLACES).toHaveLength(778);
  });

  it("keeps a unique, non-empty slug and name for every place", () => {
    const slugs = new Set<string>();
    for (const place of OSM_PLACES) {
      expect(place.slug, place.name).toMatch(/^[a-z0-9-]+$/);
      expect(place.slug).not.toBe("");
      expect(place.name.trim()).toBe(place.name);
      expect(place.name).not.toBe("");
      expect(slugs.has(place.slug), place.slug).toBe(false);
      slugs.add(place.slug);
    }
  });

  it("keeps coordinates and a direct OSM source for every place", () => {
    for (const place of OSM_PLACES) {
      expect(place.lat, place.slug).toBeGreaterThanOrEqual(-90);
      expect(place.lat, place.slug).toBeLessThanOrEqual(90);
      expect(place.lon, place.slug).toBeGreaterThanOrEqual(-180);
      expect(place.lon, place.slug).toBeLessThanOrEqual(180);
      expect(place.sources, place.slug).toHaveLength(1);
      expect(place.sources[0].sourceUrl, place.slug).toMatch(
        /^https:\/\/www\.openstreetmap\.org\/(node|way|relation)\/\d+$/,
      );
      expect(place.sources[0].license).toBe("ODbL 1.0");
      expect(place.sources[0].kind).toBe("community");
      expect(place.sources[0].verifiedAt).toBe("2026-11-30");
      expect(place.coverage).toBe("community");
      expect(["crag", "area", "boulder_area"]).toContain(place.kind);
      expect(PLACE_KINDS).toContain(place.kind);
      for (const discipline of place.disciplines) {
        expect(DISCIPLINES).toContain(discipline);
      }
    }
  });

  it("does not invent a region or a discipline", () => {
    for (const place of OSM_PLACES) {
      if (place.region !== undefined) {
        expect(place.region.trim()).toBe(place.region);
        expect(place.region).not.toBe("");
      }
      expect(new Set(place.disciplines).size).toBe(place.disciplines.length);
    }
  });
});
