import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";
import type { Peak } from "../types/geography";
import {
  dedupeMountains,
  matchExistingMountain,
  mountainCandidateInput,
  mountainBaseName,
  mountainReviewPriority,
  normalizeMountainName,
  parseWikidataPoint,
  qualifyMountainRecords,
  selectMountainCandidates,
  type MountainCandidate,
  type MountainRecord,
} from "./mountainDiscovery";

function record(overrides: Partial<MountainRecord> = {}): MountainRecord {
  return {
    qid: "Q1",
    name: "Example Mountain",
    country: "Switzerland",
    countryCode: "CH",
    lat: 46.5,
    lon: 8.5,
    elevationM: 4000,
    prominenceM: 2000,
    article: "https://en.wikipedia.org/wiki/Example_Mountain",
    ...overrides,
  };
}

function peak(overrides: Partial<Peak> = {}): Peak {
  return {
    slug: "existing-peak",
    name: "Existing Peak",
    elevationM: 4000,
    lat: 46.5,
    lon: 8.5,
    ...overrides,
  };
}

function candidate(overrides: Partial<MountainCandidate> = {}): MountainCandidate {
  const base = record(overrides);
  return {
    ...base,
    slug: overrides.slug ?? "example-mountain",
    significance: overrides.significance ?? 2000,
    ...overrides,
  };
}

describe("mountain discovery", () => {
  it("normalizes names and removes only a leading mountain word", () => {
    expect(normalizeMountainName("  Pico  Cristóbal Colón ")).toBe(
      "pico cristobal colon",
    );
    expect(mountainBaseName("Mount Example")).toBe("example");
    expect(mountainBaseName("Mountain Example")).toBe("example");
    expect(mountainBaseName("Example Mountain")).toBe("example mountain");
  });

  it("parses normal and globe-prefixed WKT points and rejects bad coordinates", () => {
    expect(parseWikidataPoint("Point(8.5 46.5)")).toEqual({
      lat: 46.5,
      lon: 8.5,
    });
    expect(
      parseWikidataPoint("<http://www.wikidata.org/entity/Q2> Point(8.5 46.5)"),
    ).toEqual({ lat: 46.5, lon: 8.5 });
    expect(parseWikidataPoint("Point(181 46.5)")).toBeNull();
    expect(parseWikidataPoint("not a point")).toBeNull();
  });

  it("keeps a valid record and rejects missing country, elevation and impossible prominence", () => {
    const result = qualifyMountainRecords(
      [
        record(),
        record({ qid: "Q2", name: "No Country", country: "" }),
        record({ qid: "Q3", name: "No Elevation", elevationM: Number.NaN }),
        record({
          qid: "Q4",
          name: "Prominence Too High",
          elevationM: 3000,
          prominenceM: 4000,
        }),
        record({
          qid: "Q5",
          name: "Below Prominence Floor",
          prominenceM: 900,
        }),
      ],
      [],
    );
    expect(result.qualified).toHaveLength(1);
    expect(result.qualified[0]?.qid).toBe("Q1");
    expect(result.rejected.country).toBe(1);
    expect(result.rejected.elevationMissing).toBe(1);
    expect(result.rejected.prominenceOverElevation).toBe(1);
    expect(result.rejected.prominenceInvalid).toBe(1);
    expect(result.problems.noCountry[0]?.name).toBe("No Country");
    expect(result.problems.prominenceOverElevation[0]?.name).toBe(
      "Prominence Too High",
    );
  });

  it("keeps the strongest row for a repeated QID instead of double-counting it", () => {
    const result = qualifyMountainRecords(
      [
        record({ qid: "Q1", prominenceM: 1100, elevationM: 3000 }),
        record({ qid: "Q1", prominenceM: 2500, elevationM: 5000 }),
      ],
      [],
    );
    expect(result.qualified).toHaveLength(1);
    expect(result.qualified[0]?.prominenceM).toBe(2500);
    expect(result.rejected.duplicateQid).toBe(1);
  });

  it("breaks equal QID facts deterministically instead of taking result order", () => {
    const result = qualifyMountainRecords(
      [
        record({ qid: "Q1", lat: 46.6, lon: 8.6 }),
        record({ qid: "Q1", lat: 46.4, lon: 8.4 }),
      ],
      [],
    );
    expect(result.qualified).toHaveLength(1);
    expect(result.qualified[0]?.lat).toBe(46.4);
    expect(result.qualified[0]?.lon).toBe(8.4);
  });

  it("rejects an existing canonical identity", () => {
    const existing = peak({
      slug: "existing-peak",
      name: "Existing Peak",
      lat: 46.5,
      lon: 8.5,
    });
    expect(
      matchExistingMountain(
        { name: "Existing Peak", lat: 46.5, lon: 8.5 },
        [existing],
      )?.reason,
    ).toBe("canonical slug already exists");
    const result = qualifyMountainRecords(
      [record({ name: "Existing Peak" })],
      [existing],
    );
    expect(result.qualified).toHaveLength(0);
    expect(result.rejected.existingIdentity).toBe(1);
    expect(result.problems.existingIdentity[0]?.existingSlug).toBe(
      "existing-peak",
    );
  });

  it("matches the same name only near the existing summit", () => {
    const existing = peak({
      slug: "old-example",
      name: "Example Mountain",
      lat: 47.5,
      lon: 9.5,
    });
    expect(
      matchExistingMountain(
        { name: "Example Mountain", lat: 46.5, lon: 8.5 },
        [existing],
      ),
    ).toBeNull();
    expect(
      matchExistingMountain(
        { name: "Example Mountain", lat: 47.55, lon: 9.5 },
        [existing],
      )?.reason,
    ).toBe("same name within 10 km");
  });

  it("matches Mount X and X within the base-name radius", () => {
    const existing = peak({
      slug: "example",
      name: "Example",
      lat: 46.5,
      lon: 8.5,
    });
    expect(
      matchExistingMountain(
        { name: "Mount Example", lat: 46.52, lon: 8.5 },
        [existing],
      )?.reason,
    ).toBe("same base name within 5 km");
  });

  it("deduplicates the same physical summit by name, country and proximity", () => {
    const first = candidate({
      qid: "Q1",
      name: "Same Mountain",
      country: "Peru",
      lat: -10,
      lon: -75,
      prominenceM: 2500,
      significance: 3000,
      slug: "same-mountain",
    });
    const second = candidate({
      qid: "Q2",
      name: "Same Mountain",
      country: "Peru",
      lat: -10.001,
      lon: -75.001,
      prominenceM: 2000,
      significance: 2500,
      slug: "same-mountain",
    });
    const deduped = dedupeMountains([second, first]);
    expect(deduped).toHaveLength(1);
    expect(deduped[0]?.qid).toBe("Q1");
    expect(deduped[0]?.duplicates).toEqual(["Q2"]);
  });

  it("selects a bounded global and country list without duplicate slugs", () => {
    const candidates = [
      candidate({
        qid: "Q1",
        name: "First",
        country: "A",
        prominenceM: 3000,
        significance: 3500,
        slug: "first",
      }),
      candidate({
        qid: "Q2",
        name: "Second",
        country: "B",
        prominenceM: 2500,
        significance: 3000,
        slug: "second",
      }),
      candidate({
        qid: "Q3",
        name: "First",
        country: "C",
        prominenceM: 1500,
        significance: 2000,
        slug: "first",
      }),
      candidate({
        qid: "Q4",
        name: "Third",
        country: "C",
        prominenceM: 1200,
        significance: 1700,
        slug: "third",
      }),
    ];
    const selection = selectMountainCandidates(candidates, {
      globalLimit: 2,
      totalLimit: 3,
    });
    expect(selection.selected).toHaveLength(3);
    expect(selection.slugCollisions).toBe(1);
    expect(new Set(selection.selected.map((entry) => entry.slug)).size).toBe(3);
    expect(new Set(selection.selected.map((entry) => entry.country))).toEqual(
      new Set(["A", "B", "C"]),
    );
  });

  it("records Wikipedia as supporting context on the Wikidata lineage", () => {
    const input = mountainCandidateInput(
      candidate({ qid: "Q42", article: "https://en.wikipedia.org/wiki/Example" }),
      "2026-11-30",
    );
    expect(input.sources).toHaveLength(2);
    expect(new Set(input.sources.map((source) => source.independenceKey))).toEqual(
      new Set(["wikidata:Q42"]),
    );
    expect(input.sources[0]?.license).toBe("CC0-1.0");
    expect(input.sources[1]?.license).toBe("CC-BY-SA-4.0");
    expect(input.identityConfidence).toBe("high");
    expect(input.licensingStatus).toBe("clear");
  });

  it("assigns review priority from prominence and article evidence", () => {
    expect(
      mountainReviewPriority({ article: null, prominenceM: 2500 }),
    ).toBe("medium");
    expect(
      mountainReviewPriority({
        article: "https://en.wikipedia.org/wiki/X",
        prominenceM: 2500,
      }),
    ).toBe("high");
    expect(
      mountainReviewPriority({ article: null, prominenceM: 1200 }),
    ).toBe("low");
  });

  it("keeps the generated shortlist private and unreviewed", async () => {
    const payload = JSON.parse(
      await readFile(
        new URL("../../data/mountain-candidates.json", import.meta.url),
        "utf8",
      ),
    ) as {
      review: { published: number; status: string };
      candidates: Array<{
        qid: string;
        status: string;
        proposedId: string;
        checks: Array<{ status: string }>;
        input: { geometry: { coordinates: [number, number] }; sources: unknown[] };
      }>;
    };
    expect(payload.review.status).toBe("awaiting_review");
    expect(payload.review.published).toBe(0);
    expect(payload.candidates.length).toBeGreaterThan(0);
    expect(payload.candidates.length).toBeLessThanOrEqual(350);
    expect(new Set(payload.candidates.map((entry) => entry.qid)).size).toBe(
      payload.candidates.length,
    );
    expect(
      new Set(payload.candidates.map((entry) => entry.proposedId)).size,
    ).toBe(payload.candidates.length);
    for (const entry of payload.candidates) {
      expect(entry.status).toBe("awaiting_review");
      expect(entry.checks.every((check) => check.status !== "fail")).toBe(true);
      expect(entry.input.geometry.coordinates).toHaveLength(2);
      expect(entry.input.sources.length).toBeGreaterThan(0);
    }
  });
});
