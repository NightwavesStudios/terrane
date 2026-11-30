import { describe, expect, it } from "vitest";
import { nearestMatching, sortByDistance } from "./nearby";

const here = { lat: 51.5, lon: -0.1 };

function place(name: string, lat: number | null, lon: number | null) {
  return { name, lat, lon };
}

const point = (item: { lat: number | null; lon: number | null }) => item;

const london = place("Here", 51.5, -0.1);
const watford = place("Near", 51.66, -0.4);
const paris = place("Far", 48.85, 2.35);
const nowhere = place("No coordinates", null, null);

describe("nearest catalogue records", () => {
  it("orders by straight-line distance and caps the result", () => {
    const nearby = nearestMatching(
      here,
      [paris, nowhere, watford, london],
      () => true,
      point,
      2,
    );
    expect(nearby.map((entry) => entry.item.name)).toEqual(["Here", "Near"]);
    expect(nearby[0].km).toBeCloseTo(0, 5);
    expect(nearby[1].km).toBeGreaterThan(0);
  });

  it("keeps the nearest match that satisfies the predicate", () => {
    const nearby = nearestMatching(
      here,
      [london, watford, paris],
      (entry) => entry.name !== "Here",
      point,
      1,
    );
    expect(nearby.map((entry) => entry.item.name)).toEqual(["Near"]);
  });

  it("skips records without coordinates and returns nothing without a fix", () => {
    expect(
      nearestMatching(here, [nowhere], () => true, point, 3),
    ).toEqual([]);
    expect(nearestMatching(null, [london], () => true, point, 3)).toEqual([]);
    expect(nearestMatching(here, [london], () => true, point, 0)).toEqual([]);
  });

  it("sorts a short result list nearest first, unmeasured last", () => {
    expect(
      sortByDistance(here, [paris, nowhere, watford, london], point).map(
        (entry) => entry.name,
      ),
    ).toEqual(["Here", "Near", "Far", "No coordinates"]);
  });

  it("leaves the list alone without a fix and keeps ties in order", () => {
    const ties = [place("First", 51.6, -0.1), place("Second", 51.6, -0.1)];
    expect(sortByDistance(here, ties, point).map((entry) => entry.name)).toEqual([
      "First",
      "Second",
    ]);
    expect(sortByDistance(null, ties, point).map((entry) => entry.name)).toEqual([
      "First",
      "Second",
    ]);
  });
});
