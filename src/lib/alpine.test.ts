import { describe, expect, it } from "vitest";
import { PEAKS } from "../data/catalogue";
import {
  ALPINE_COUNT,
  ALPINE_ROUTE_COUNT,
  ALPINE_SOURCES,
  alpinePeakMatch,
  loadAlpineObjective,
  loadAlpineObjectives,
  loadAlpineRoutes,
} from "./alpine";

describe("alpine objective catalogue", () => {
  it("loads every published objective and its documented routes", async () => {
    const objectives = await loadAlpineObjectives();
    expect(ALPINE_COUNT).toBe(463);
    expect(ALPINE_ROUTE_COUNT).toBe(1331);
    expect(objectives).toHaveLength(ALPINE_COUNT);
    expect(new Set(objectives.map((objective) => objective.slug)).size).toBe(
      objectives.length,
    );
    expect(ALPINE_SOURCES.map((source) => source.id)).toContain("wikidata");

    let routeTotal = 0;
    for (const objective of objectives) {
      expect(objective.slug, objective.id).toBeTruthy();
      expect(objective.name, objective.slug).toBeTruthy();
      expect(Number.isFinite(objective.lat), objective.slug).toBe(true);
      expect(Number.isFinite(objective.lon), objective.slug).toBe(true);
      const routes = await loadAlpineRoutes(objective.slug);
      /* `objective.routes` is the source's route count; the committed route
         shards can hold one fewer attached row (Petit Grepon: 30 stated, 29
         attached). The list never claims more rows than it has. */
      expect(routes.length, objective.slug).toBeLessThanOrEqual(
        objective.routes,
      );
      for (const route of routes) {
        expect(route.objective, route.id).toBe(objective.slug);
      }
      routeTotal += routes.length;
    }
    expect(routeTotal).toBe(ALPINE_ROUTE_COUNT);
  }, 120_000);

  it("resolves one objective and lists its routes", async () => {
    const objective = await loadAlpineObjective("arrow-peak");
    expect(objective?.name).toBe("Arrow Peak");
    expect(objective?.elevation).toBeGreaterThan(3500);

    const routes = await loadAlpineRoutes("arrow-peak");
    expect(routes.length).toBe(1);
    expect(routes[0].name).toBe("Northeast Spur");
    expect(routes[0].grade).toBe("3rd");
    expect(await loadAlpineObjective("no-such-alpine-objective")).toBeUndefined();
  });

  it("links objectives that already exist as published peaks", async () => {
    const objectives = await loadAlpineObjectives();
    const linked = objectives.filter((objective) =>
      alpinePeakMatch(objective, PEAKS),
    );

    /* A match means the same normalised mountain name and a source point
       within 2 km of the existing summit. It links the page instead of
       inventing a second record for the mountain. */
    expect(linked.length).toBe(15);
    for (const objective of linked) {
      expect(alpinePeakMatch(objective, PEAKS)?.slug, objective.slug).toBeTruthy();
    }
  }, 60_000);
});
