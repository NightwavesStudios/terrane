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
    startedLists: [],
    listStarts: {},
    badges: [],
    listCompletions: [],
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

  it("rejects an unknown style but keeps old records without one", () => {
    expect(() =>
      parseRecordData(record([{ ...trip, style: "underwater" }])),
    ).toThrow();
    expect(() =>
      parseRecordData(record([{ ...trip, style: undefined }])),
    ).not.toThrow();
  });
});
