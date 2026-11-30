import { describe, expect, it } from "vitest";
import {
  TENSLEEP_LIST,
  TENSLEEP_PLACE,
  TENSLEEP_ROUTES,
} from "./tensleep";

describe("Tensleep editorial data", () => {
  it("keeps one route per normalized wall and a unique slug per route", () => {
    expect(TENSLEEP_ROUTES).toHaveLength(12);
    const slugs = new Set(TENSLEEP_ROUTES.map((route) => route.slug));
    expect(slugs.size).toBe(12);

    const walls = TENSLEEP_ROUTES.map((route) =>
      String(route.facts?.wall).trim().toLowerCase(),
    );
    expect(new Set(walls).size).toBe(12);
  });

  it("links every route to the Tensleep place and the USFS inventory", () => {
    for (const route of TENSLEEP_ROUTES) {
      expect(route.kind).toBe("route");
      expect(route.placeSlug).toBe(TENSLEEP_PLACE.slug);
      expect(route.grade).toMatch(/^5\./);
      expect(route.disciplines.length).toBe(1);
      expect(["sport", "trad"]).toContain(route.disciplines[0]);
      expect(route.sources).toHaveLength(1);
      expect(route.sources[0].sourceUrl).toContain(
        "Bighorn_Climbing_Inventory_3_view",
      );
      expect(route.sources[0].sourceUrl).toContain("globalid");
      expect(route.sources[0].label).toBe("USFS Bighorn climbing inventory");
      expect(route.sources[0].kind).toBe("official");
      expect(route.sources[0].verifiedAt).toBe("2026-11-30");
    }
  });

  it("includes a trad route rather than labelling the place all-sport", () => {
    expect(TENSLEEP_ROUTES.some((route) => route.disciplines[0] === "trad")).toBe(
      true,
    );
    expect(TENSLEEP_PLACE.disciplines).toContain("trad");
  });

  it("publishes an editorial list, not a completeness claim", () => {
    expect(TENSLEEP_LIST.subject).toBe("route");
    expect(TENSLEEP_LIST.objectiveSlugs).toEqual(
      TENSLEEP_ROUTES.map((route) => route.slug),
    );
    expect(TENSLEEP_LIST.objectiveSlugs).toHaveLength(12);
    expect(TENSLEEP_LIST.rules.toLowerCase()).toContain("editorial selection");
    expect(TENSLEEP_LIST.rules.toLowerCase()).toContain("not a claim");
  });

  it("never cites Mountain Project", () => {
    const serialized = JSON.stringify({
      place: TENSLEEP_PLACE,
      routes: TENSLEEP_ROUTES,
      list: TENSLEEP_LIST,
    }).toLowerCase();
    expect(serialized).not.toContain("mountainproject");
    expect(serialized).not.toContain("mountain project");
  });

  it("records the official boundary and a verified place", () => {
    expect(TENSLEEP_PLACE.coverage).toBe("verified");
    expect(TENSLEEP_PLACE.bbox).toHaveLength(4);
    expect(TENSLEEP_PLACE.sources).toHaveLength(2);
    for (const source of TENSLEEP_PLACE.sources) {
      expect(source.kind).toBe("official");
      expect(source.verifiedAt).toBe("2026-11-30");
      expect(source.sourceUrl).toMatch(/^https:\/\/services1\.arcgis\.com\//);
    }
  });
});
