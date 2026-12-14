import { describe, expect, it } from "vitest";
import ferrataFolded from "../data/ferrata/folded.json";
import {
  FERRATA_COUNT,
  FERRATA_SOURCES,
  loadFerrataRoute,
  loadFerrataRoutes,
} from "./ferrata";

describe("via ferrata catalogue", () => {
  it("loads every published route from the committed shards", async () => {
    const routes = await loadFerrataRoutes();
    expect(FERRATA_COUNT).toBe(2028);
    expect(routes).toHaveLength(FERRATA_COUNT);
    expect(new Set(routes.map((route) => route.slug)).size).toBe(routes.length);
    expect(FERRATA_SOURCES.map((source) => source.id)).toContain("osm_ferrata");

    for (const route of routes) {
      expect(route.slug, route.id).toBeTruthy();
      expect(route.name, route.slug).toBeTruthy();
      expect(Number.isFinite(route.lat), route.slug).toBe(true);
      expect(Number.isFinite(route.lon), route.slug).toBe(true);
      if (route.sources.includes("osm_ferrata")) {
        expect(route.osm, route.slug).not.toBeNull();
        expect(route.geometry, route.slug).not.toBeNull();
      } else {
        /* An official operator row carries the page it came from instead. */
        expect(route.links.length, route.slug).toBeGreaterThan(0);
        expect(/^https:\/\//.test(route.links[0]?.url ?? ""), route.slug).toBe(
          true,
        );
      }
      expect(["verified", "corroborated"]).toContain(route.verification);
    }
  }, 60_000);

  it("ranks a stated entrance point below a stated route point", async () => {
    const routes = await loadFerrataRoutes();
    const firstEntrance = routes.findIndex(
      (route) => route.pointBasis === "entrance",
    );
    const lastRoutePoint = routes.reduce(
      (last, route, index) => (route.pointBasis === "entrance" ? last : index),
      -1,
    );
    expect(firstEntrance).toBeGreaterThan(-1);
    expect(firstEntrance).toBeGreaterThan(lastRoutePoint);
    for (const route of routes.filter((row) => row.pointBasis === "entrance")) {
      expect(route.pointNote, route.slug).toBeTruthy();
    }
  }, 60_000);

  it("sends the address of a folded row to its parent route", async () => {
    const aliases =
      (ferrataFolded as { aliases?: Record<string, string> }).aliases ?? {};
    expect(Object.keys(aliases).length).toBeGreaterThan(0);

    for (const [folded, parent] of Object.entries(aliases)) {
      const route = await loadFerrataRoute(folded);
      expect(route?.slug, folded).toBe(parent);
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
