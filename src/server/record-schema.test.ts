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

describe("record schema", () => {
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
