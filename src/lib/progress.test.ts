import { describe, expect, it } from "vitest";
import {
  completedRouteSlugs,
  dateForPrecision,
  dateInputForPrecision,
  formatTripDate,
  getPeakTrips,
  isPeakClimbed,
  listProgress,
  statsFor,
  summitSlugs,
  tripPeakNames,
} from "./progress";
import { TENSLEEP_LIST } from "../data/tensleep";
import type { Trip } from "../types/record";

function trip(overrides: Partial<Trip> = {}): Trip {
  return {
    id: "trip-1",
    title: "A day",
    date: "2026-06-01",
    precision: "day",
    source: "manual",
    notes: "",
    peaks: [{ slug: "mount-washington", outcome: "summit" }],
    createdAt: "2026-06-01T12:00:00.000Z",
    updatedAt: "2026-06-01T12:00:00.000Z",
    ...overrides,
  };
}

describe("record progress", () => {
  it("counts a summit once and ignores attempts", () => {
    const trips = [
      trip(),
      trip({ id: "trip-2", date: "2025-07-01" }),
      trip({
        id: "trip-3",
        peaks: [{ slug: "mount-adams", outcome: "attempt" }],
      }),
    ];

    expect([...summitSlugs(trips)]).toEqual(["mount-washington"]);
    expect(isPeakClimbed(trips, "mount-washington")).toBe(true);
    expect(isPeakClimbed(trips, "mount-adams")).toBe(false);
  });

  it("reports list progress only against the NH 48 and respects start state", () => {
    const trips = [trip()];
    const progress = listProgress(trips, []);

    expect(progress.total).toBe(48);
    expect(progress.completed).toBe(1);
    expect(progress.remaining).toBe(47);
    expect(progress.started).toBe(false);

    const colorado = listProgress(trips, [], "co14ers");
    expect(colorado.total).toBe(58);
    expect(colorado.completed).toBe(0);
  });

  it("completes route-list members on a send or repeat, not an attempt", () => {
    const [first, second] = TENSLEEP_LIST.objectiveSlugs;
    const routeTrip = trip({
      id: "route-trip",
      peaks: [],
      objectives: [
        { slug: first, outcome: "sent" },
        { slug: second, outcome: "attempt" },
      ],
    });

    expect([...completedRouteSlugs([routeTrip])]).toEqual([first]);
    const progress = listProgress(
      [routeTrip],
      [TENSLEEP_LIST.id],
      TENSLEEP_LIST.id,
    );
    expect(progress.total).toBe(12);
    expect(progress.completed).toBe(1);
    expect(progress.remaining).toBe(11);
    expect(progress.started).toBe(true);
    expect(statsFor([routeTrip]).climbs).toBe(2);
    expect(statsFor([routeTrip]).attempts).toBe(1);
  });

  it("preserves date precision in display and input values", () => {
    expect(dateForPrecision("2024-08-19", "year")).toBe("2024-01-01");
    expect(dateForPrecision("2024-08-19", "month")).toBe("2024-08-01");
    expect(dateInputForPrecision("2024-08-01", "month")).toBe("2024-08");
    expect(formatTripDate({ date: "2024-08-01", precision: "month" })).toBe("August 2024");
    expect(formatTripDate({ date: "2024-01-01", precision: "year" })).toBe("2024");
  });

  it("finds all trips for a peak and computes honest stats", () => {
    const trips = [
      trip(),
      trip({ id: "trip-2", peaks: [{ slug: "mount-washington", outcome: "attempt" }] }),
    ];

    expect(getPeakTrips(trips, "mount-washington")).toHaveLength(2);
    expect(statsFor(trips)).toMatchObject({
      uniquePeaks: 1,
      summits: 1,
      trips: 2,
      attempts: 1,
      winterTrips: 0,
    });
  });

  it("counts custom climbs and records the style of the day", () => {
    const boulderTrip = trip({
      id: "trip-boulder",
      style: "boulder",
      peaks: [],
      customClimbs: [
        { id: "climb-1", name: "The Nose", area: "Pawtuckaway", outcome: "summit" },
        { id: "climb-2", name: "The Slab", area: "Pawtuckaway", outcome: "attempt" },
      ],
    });

    expect(statsFor([boulderTrip])).toMatchObject({
      uniquePeaks: 0,
      summits: 0,
      climbs: 2,
      attempts: 1,
      styles: { boulder: 1 },
    });
    expect(tripPeakNames(boulderTrip, new Map())).toContain("The Nose");
  });
});
