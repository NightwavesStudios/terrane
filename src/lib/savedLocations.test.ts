import { describe, expect, it } from "vitest";
import type { UserList } from "../types/record";
import {
  listHasTarget,
  listToggledTarget,
  savedLocationHref,
  uniqueLocations,
} from "./savedLocations";

function list(overrides: Partial<UserList> = {}): UserList {
  return {
    id: "want-to-go",
    title: "Want to go",
    objectiveSlugs: [],
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    ...overrides,
  };
}

describe("saved locations", () => {
  it("adds and removes a climbing spot", () => {
    const spot = { kind: "spot" as const, slug: "rumney", name: "Rumney" };
    const added = listToggledTarget(list(), spot);
    expect(added.locations).toEqual([spot]);
    expect(
      listHasTarget(list({ locations: added.locations }), spot),
    ).toBe(true);

    const removed = listToggledTarget(
      list({ locations: added.locations }),
      spot,
    );
    expect(removed.locations).toEqual([]);
  });

  it("keeps a cave separate from a spot with the same slug", () => {
    const cave = { kind: "cave" as const, slug: "blue-grotto", name: "Blue Grotto" };
    const spot = { kind: "spot" as const, slug: "blue-grotto", name: "Blue Grotto" };
    const added = listToggledTarget(list(), cave);
    expect(listHasTarget(list({ locations: added.locations }), spot)).toBe(false);
    expect(listHasTarget(list({ locations: added.locations }), cave)).toBe(true);
  });

  it("stores peaks as objective slugs", () => {
    const peak = { kind: "peak" as const, slug: "mount-washington", name: "Mount Washington" };
    const added = listToggledTarget(list(), peak);
    expect(added.objectiveSlugs).toEqual(["mount-washington"]);
    expect(added.locations).toBeUndefined();
    expect(listHasTarget(list({ objectiveSlugs: added.objectiveSlugs }), peak)).toBe(true);
  });

  it("drops duplicate saved locations and blank names", () => {
    expect(
      uniqueLocations([
        { kind: "place", slug: "tensleep-canyon", name: " Tensleep Canyon " },
        { kind: "place", slug: "tensleep-canyon", name: "Again" },
        { kind: "cave", slug: "blank", name: "  " },
      ]),
    ).toEqual([{ kind: "place", slug: "tensleep-canyon", name: "Tensleep Canyon" }]);
  });

  it("links climbing places to their pages and sends a retired cave to the catalogue", () => {
    expect(savedLocationHref({ kind: "cave", slug: "skocjan" })).toBe("/climbing");
    expect(savedLocationHref({ kind: "spot", slug: "rumney" })).toBe("/places/rumney");
    expect(savedLocationHref({ kind: "place", slug: "tensleep" })).toBe("/places/tensleep");
  });
});
