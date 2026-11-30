import { describe, expect, it } from "vitest";
import {
  promoteCave,
  promoteClimbingSpot,
  promotePeak,
  promoteRoute,
  type PromotionSpot,
} from "./experiencePromotion";

function spot(overrides: Partial<PromotionSpot> = {}): PromotionSpot {
  return {
    key: "123",
    slug: "test-crag-123",
    name: "Granite Crag",
    country: "United States",
    region: "Colorado",
    lat: 39.1,
    lon: -106.2,
    kind: "crag",
    parentKey: null,
    childBuckets: [],
    disciplines: [{ id: "sport", count: 8 }],
    mountainProjectId: "105",
    ...overrides,
  };
}

describe("promoteClimbingSpot", () => {
  it("promotes a crag to a climbing experience", () => {
    const result = promoteClimbingSpot(spot());
    expect(result.role).toBe("experience");
    expect(result.entry).toMatchObject({
      id: "spot:123",
      type: "crag",
      placeKind: "spot",
      canonicalUrl: "/places/test-crag-123",
      reviewMode: "source_audit",
    });
    expect(result.entry?.activities).toContain("rock_climbing");
  });

  it("keeps a hierarchy-only root as supporting geography", () => {
    const result = promoteClimbingSpot(
      spot({ kind: "area", disciplines: [], childBuckets: [] }),
    );
    expect(result.role).toBe("supporting");
    expect(result.entry).toBeNull();
  });

  it("keeps nested crags and areas as components, not competing cards", () => {
    const nestedCrag = promoteClimbingSpot(spot({ parentKey: "99" }));
    const nestedArea = promoteClimbingSpot(
      spot({ kind: "area", parentKey: "99", childBuckets: [1] }),
    );
    expect(nestedCrag.role).toBe("supporting");
    expect(nestedArea.role).toBe("supporting");
    expect(nestedCrag.entry).toBeNull();
    expect(nestedArea.entry).toBeNull();
  });

  it("promotes an area when it has published children", () => {
    const result = promoteClimbingSpot(
      spot({ kind: "area", disciplines: [], childBuckets: [1, 2] }),
    );
    expect(result.entry?.type).toBe("climbing_area");
  });

  it("does not publish a spot without a country", () => {
    const result = promoteClimbingSpot(spot({ country: "" }));
    expect(result.role).toBe("unqualified");
    expect(result.entry).toBeNull();
  });

  it("drops test-area records and trims a leading separator from a real name", () => {
    const junk = promoteClimbingSpot(
      spot({ name: "Test Crag", region: "Test Area 2014" }),
    );
    expect(junk.role).toBe("unqualified");
    expect(junk.entry).toBeNull();

    const cleaned = promoteClimbingSpot(
      spot({ name: "-Camden Hills", region: "Maine" }),
    );
    expect(cleaned.entry?.name).toBe("Camden Hills");

    const star = promoteClimbingSpot(
      spot({ name: "*Jackson Falls", region: "Illinois" }),
    );
    expect(star.entry?.name).toBe("Jackson Falls");
  });
});

describe("promotePeak", () => {
  it("promotes a located list peak as a summit objective, not a hike", () => {
    const result = promotePeak({
      slug: "test-peak",
      name: "Test Peak",
      elevationM: 4000,
      lat: 39.1,
      lon: -106.2,
      range: "Test Range",
      listIds: ["test-list"],
      sourceUrl: "https://example.com",
    });
    expect(result.role).toBe("experience");
    expect(result.entry).toMatchObject({
      id: "peak:test-peak",
      type: "summit_objective",
      canonicalUrl: "/peaks/test-peak",
    });
    expect(result.entry?.activities).toEqual(["hiking", "mountaineering"]);
    expect(result.entry?.summary).toContain("approach not sourced");
  });

  it("keeps a summit without coordinates as supporting geography", () => {
    const result = promotePeak({
      slug: "no-coordinate",
      name: "No Coordinate Peak",
      elevationM: 3000,
    });
    expect(result.role).toBe("supporting");
    expect(result.entry).toBeNull();
  });
});

describe("promoteCave", () => {
  const base = {
    systemKey: "cave-1",
    systemName: "Test Cave",
    slug: "test-cave-cave-1",
    country: "United States",
    lat: 39.1,
    lon: -106.2,
    auditCode: 0,
    visitorSignals: ["Website"],
    entranceNames: ["Test Cave Entrance"],
  };

  it("promotes a destination-evidence cave with a visitor signal", () => {
    const result = promoteCave(base);
    expect(result.role).toBe("experience");
    expect(result.entry?.type).toBe("cave_trip");
    expect(result.entry?.canonicalUrl).toBe("/caves/test-cave-cave-1");
  });

  it("keeps destination evidence without a visitor signal as supporting", () => {
    const result = promoteCave({ ...base, visitorSignals: [] });
    expect(result.role).toBe("supporting");
    expect(result.entry).toBeNull();
  });

  it("keeps a credible cave without destination evidence as supporting", () => {
    const result = promoteCave({ ...base, auditCode: 1 });
    expect(result.role).toBe("supporting");
  });
});

describe("promoteRoute", () => {
  it("creates a route objective at the wall without inventing a line", () => {
    const result = promoteRoute({
      slug: "tensleep-canyon-test-route",
      name: "Test Route",
      grade: "5.10a",
      wall: "Test Wall",
      activity: "rock_climbing",
      lat: 44.1,
      lon: -107.2,
      region: "Tensleep Canyon, Wyoming",
      canonicalUrl: "/places/tensleep-canyon",
      placeId: "tensleep-canyon",
    });
    expect(result.role).toBe("experience");
    expect(result.entry?.type).toBe("route_objective");
    expect(result.entry?.summary).toContain("line not mapped");
  });
});
