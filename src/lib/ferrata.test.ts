import { describe, expect, it } from "vitest";
import {
  FERRATA_COUNT,
  FERRATA_SOURCES,
  loadFerrataRoute,
  loadFerrataRoutes,
} from "./ferrata";

describe("via ferrata catalogue", () => {
  it("loads every published route from the committed shards", async () => {
    const routes = await loadFerrataRoutes();
    expect(FERRATA_COUNT).toBe(2061);
    expect(routes).toHaveLength(FERRATA_COUNT);
    expect(new Set(routes.map((route) => route.slug)).size).toBe(routes.length);
    expect(FERRATA_SOURCES.map((source) => source.id)).toContain("osm_ferrata");

    for (const route of routes) {
      expect(route.slug, route.id).toBeTruthy();
      expect(route.name, route.slug).toBeTruthy();
      expect(Number.isFinite(route.lat), route.slug).toBe(true);
      expect(Number.isFinite(route.lon), route.slug).toBe(true);
      expect(route.osm, route.slug).not.toBeNull();
      expect(route.geometry, route.slug).not.toBeNull();
      expect(["verified", "corroborated"]).toContain(route.verification);
    }
  }, 60_000);

  it("resolves one route by its slug", async () => {
    const route = await loadFerrataRoute("1-jagerseerunde");
    expect(route?.name).toBe("1 - Jägerseerunde");
    expect(route?.osm?.type).toBe("way");
    expect(route?.lengthM).toBeCloseTo(36.5, 1);
    expect(await loadFerrataRoute("no-such-ferrata-route")).toBeUndefined();
  });
});
