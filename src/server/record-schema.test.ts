import { describe, expect, it } from "vitest";
import { parseRecordData } from "./record-schema";

const trip = {
  id: "trip-custom-1",
  title: "Boulder session",
  date: "2026-06-01",
  precision: "day" as const,
  source: "manual" as const,
  notes: "",
  peaks: [],
  style: "boulder" as const,
  customClimbs: [
    {
      id: "custom-1",
      name: "The Nose",
      area: "Pawtuckaway",
      outcome: "summit" as const,
    },
  ],
  createdAt: "2026-06-01T12:00:00.000Z",
  updatedAt: "2026-06-01T12:00:00.000Z",
};

function record(trips: unknown[]) {
  return {
    trips,
  };
}

const routeTrip = {
  ...trip,
  id: "trip-route-1",
  title: "Tensleep",
  style: "rock" as const,
  customClimbs: [],
  objectives: [
    {
      slug: "tensleep-canyon--rage-rocks-testify",
      outcome: "sent" as const,
    },
  ],
};

describe("record schema", () => {
  it("accepts a sourced route objective as the only climb", () => {
    expect(() => parseRecordData(record([routeTrip]))).not.toThrow();
  });

  it("rejects an unknown, duplicate or invalid route outcome", () => {
    expect(() =>
      parseRecordData(
        record([
          {
            ...routeTrip,
            objectives: [{ slug: "not-a-route", outcome: "sent" }],
          },
        ]),
      ),
    ).toThrow(/Unknown route objective/);

    expect(() =>
      parseRecordData(
        record([
          {
            ...routeTrip,
            objectives: [
              { slug: routeTrip.objectives[0].slug, outcome: "sent" },
              { slug: routeTrip.objectives[0].slug, outcome: "repeat" },
            ],
          },
        ]),
      ),
    ).toThrow(/only once/);

    expect(() =>
      parseRecordData(
        record([
          {
            ...routeTrip,
            objectives: [{ slug: routeTrip.objectives[0].slug, outcome: "summit" }],
          },
        ]),
      ),
    ).toThrow();
  });

  it("accepts a custom non-peak climb as the only objective", () => {
    expect(() => parseRecordData(record([trip]))).not.toThrow();
  });

  it("rejects a trip with no peak and no custom climb", () => {
    expect(() =>
      parseRecordData(
        record([{ ...trip, customClimbs: [] }]),
      ),
    ).toThrow(/at least one climb/);
  });

  it("accepts a private user list of stored objectives", () => {
    expect(() =>
      parseRecordData({
        ...record([]),
        userLists: [
          {
            id: "wishlist",
            title: "Wyoming summer",
            objectiveSlugs: ["tensleep-canyon--rage-rocks-testify"],
            createdAt: "2026-06-01T12:00:00.000Z",
            updatedAt: "2026-06-01T12:00:00.000Z",
          },
        ],
      }),
    ).not.toThrow();
  });

  it("keeps a retired peak reference readable as an opaque slug", () => {
    /* The summit catalogue left main. An older record keeps its peak slug: the
       schema checks the shape and the duplicate rule, not membership. */
    expect(() =>
      parseRecordData(
        record([{ ...trip, peaks: [{ slug: "mount-mansfield", outcome: "summit" }] }]),
      ),
    ).not.toThrow();
    expect(() =>
      parseRecordData({
        ...record([]),
        userLists: [
          {
            id: "wishlist",
            title: "New England",
            objectiveSlugs: ["mount-mansfield"],
            createdAt: "2026-06-01T12:00:00.000Z",
            updatedAt: "2026-06-01T12:00:00.000Z",
          },
        ],
      }),
    ).not.toThrow();
  });

  it("accepts saved spots, caves and places in a user list", () => {
    const base = {
      id: "weekend",
      title: "Weekend plans",
      objectiveSlugs: [],
      createdAt: "2026-06-01T12:00:00.000Z",
      updatedAt: "2026-06-01T12:00:00.000Z",
    };
    expect(() =>
      parseRecordData({
        ...record([]),
        userLists: [
          {
            ...base,
            locations: [
              { kind: "spot", slug: "rumney", name: "Rumney" },
              { kind: "cave", slug: "skocjan", name: "Škocjan" },
              { kind: "place", slug: "tensleep-canyon", name: "Tensleep Canyon" },
            ],
          },
        ],
      }),
    ).not.toThrow();

    expect(() =>
      parseRecordData({
        ...record([]),
        userLists: [
          {
            ...base,
            locations: [
              { kind: "cave", slug: "skocjan", name: "Škocjan" },
              { kind: "cave", slug: "skocjan", name: "Again" },
            ],
          },
        ],
      }),
    ).toThrow(/only once/);

    expect(() =>
      parseRecordData({
        ...record([]),
        userLists: [
          {
            ...base,
            locations: [{ kind: "peak", slug: "mount-mansfield", name: "Mount Mansfield" }],
          },
        ],
      }),
    ).toThrow();
  });

  it("rejects a blank and duplicate user-list objective", () => {
    const base = {
      id: "wishlist",
      title: "Wyoming summer",
      createdAt: "2026-06-01T12:00:00.000Z",
      updatedAt: "2026-06-01T12:00:00.000Z",
    };
    expect(() =>
      parseRecordData({
        ...record([]),
        userLists: [{ ...base, objectiveSlugs: ["  "] }],
      }),
    ).toThrow(/needs a slug/);
    expect(() =>
      parseRecordData({
        ...record([]),
        userLists: [
          {
            ...base,
            objectiveSlugs: ["mount-mansfield", "mount-mansfield"],
          },
        ],
      }),
    ).toThrow(/only once/);
  });

  it("rejects a trip date that is not on the calendar", () => {
    expect(() =>
      parseRecordData(record([{ ...trip, date: "2026-02-31" }])),
    ).toThrow(/calendar/);
    expect(() => parseRecordData(record([trip]))).not.toThrow();
  });

  it("rejects an unknown style but keeps old records without one", () => {
    expect(() =>
      parseRecordData(record([{ ...trip, style: "underwater" }])),
    ).toThrow();
    expect(() =>
      parseRecordData(record([{ ...trip, style: undefined }])),
    ).not.toThrow();
  });
});
