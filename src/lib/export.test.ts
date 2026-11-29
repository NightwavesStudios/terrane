import { describe, expect, it } from "vitest";
import type { RecordState, Trip } from "../types/record";
import { buildCsv, buildExport } from "./export";
import { parseImportCsv } from "./import";

const trip: Trip = {
  id: "trip-round-trip",
  title: "A ridge day, with commas",
  date: "2026-06-21",
  precision: "day",
  source: "manual",
  notes: 'Cold, clear and "worth it".',
  style: "scramble",
  customClimbs: [
    { id: "custom-1", name: "The Nose", area: "Pawtuckaway", outcome: "summit" },
  ],
  peaks: [
    { slug: "mount-washington", outcome: "summit" },
    { slug: "mount-monroe", outcome: "attempt" },
  ],
  createdAt: "2026-06-21T20:00:00.000Z",
  updatedAt: "2026-06-21T20:00:00.000Z",
};

const state: RecordState = {
  profile: null,
  startedLists: [],
  listStarts: {},
  badges: [],
  listCompletions: [],
  trips: [trip],
};

describe("CSV export", () => {
  it("exports importable ISO dates rather than display labels", () => {
    const csv = buildCsv(state);
    expect(csv).toContain('"2026-06-21"');
    expect(csv).not.toContain('"June 21, 2026"');
  });

  it("round-trips a trip back to the duplicate merge path", () => {
    const preview = parseImportCsv(buildCsv(state), [trip]);
    expect(preview.errors).toEqual([]);
    expect(preview.rowCount).toBe(2);
    expect(preview.groups).toHaveLength(1);
    expect(preview.groups[0].duplicateTripId).toBe(trip.id);
    expect(preview.groups[0].duplicatePeaks).toEqual([
      "mount-washington",
      "mount-monroe",
    ]);
    expect(preview.groups[0].peaks.map((peak) => peak.outcome)).toEqual([
      "summit",
      "attempt",
    ]);
    expect(preview.groups[0].notes).toBe('Cold, clear and "worth it".');
    expect(preview.groups[0].style).toBe("scramble");
  });

  it("includes the style and custom climbs in the JSON archive", () => {
    const archive = buildExport(state);
    expect(archive.trips[0].style).toBe("scramble");
    expect(archive.trips[0].styleLabel).toBe("Scramble");
    expect(archive.trips[0].customClimbs?.[0].name).toBe("The Nose");
  });

  it("writes the style into the CSV", () => {
    expect(buildCsv(state)).toContain('"scramble"');
  });
});
