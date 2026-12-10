import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  areaCounts,
  sliceShares,
  spotActivities,
  SPOT_DISCIPLINE_TO_ACTIVITY,
  spotSlices,
  spotWeights,
} from "./climbingActivities";
import { SPOT_DISCIPLINE_LABELS } from "./climbingSpots";

/**
 * The four climbing activities, counted exactly as the map counts them.
 *
 * Source: the 439-extract hierarchy export (`src/data/climbing/`), mapped into
 * the spot shards and audited by `scripts/climbing/apply-spots.mjs`. A row is
 * shown when the audit did not block it and either the doability manifest
 * verified its key (tier 1) or it cites its OpenStreetMap element page (tier 2,
 * labelled "OSM only"). These numbers are the ones the site renders.
 */
const EXPECTED = {
  bouldering: 2_872,
  "single-pitch-climbing": 6_603,
  "multi-pitch-climbing": 471,
  "ice-climbing": 151,
} as const;

const ROOT = process.cwd();
const manifest = JSON.parse(
  readFileSync(path.join(ROOT, "public", "data", "verification.json"), "utf8"),
);
const verified = new Set<string>(manifest.verified?.climbing ?? []);

type RawSpot = [
  name: string,
  key: string,
  country: string,
  region: string,
  lat: number | null,
  lon: number | null,
  kind: string,
  parentKey: string | null,
  childBuckets: number[],
  disciplines: [string, number][],
  auditCode: number,
  article?: string | null,
  recorded?: number,
  sourceUrl?: string | null,
  sourceTier?: number | null,
  mpId?: string | null,
  mpAreaType?: string | null,
  mapPoint?: 0 | 1 | null,
];

const buckets: RawSpot[][] = Array.from({ length: 32 }, (_, bucket) =>
  JSON.parse(
    readFileSync(
      path.join(ROOT, "data", "climbing-spots", `${bucket}.json`),
      "utf8",
    ),
  ),
);
const rows = buckets.flat();
const shown = rows.filter(
  (row) =>
    row[10] !== 0 &&
    row[17] !== 0 &&
    (row[14] === 2 || row[14] === 3 || verified.has(String(row[1]))),
);

function spots() {
  return shown.map((row) => ({
    key: String(row[1]),
    disciplines: (row[9] ?? []).map(([id, count]) => ({ id, count })),
    sourceTier: row[14] === 2 ? 2 : row[14] === 3 ? 3 : null,
  }));
}

describe("climbing activities", () => {
  it("folds every source style into a known activity", () => {
    for (const style of Object.keys(SPOT_DISCIPLINE_LABELS)) {
      if (style === "alpine" || style === "snow" || style === "aid") continue;
      expect(
        SPOT_DISCIPLINE_TO_ACTIVITY[style],
        `style ${style} has no activity`,
      ).toBeTruthy();
    }
  });

  it("renders the four counts the audited dataset states", () => {
    const counts = areaCounts(spots());
    for (const [activity, expected] of Object.entries(EXPECTED)) {
      expect(counts.get(activity as never) ?? 0, activity).toBe(expected);
    }
    /* One point per crag: sections keep their page but are not counted. */
    expect(shown.length).toBeGreaterThan(8_000);
  });

  it("returns the OSM-only rows at tier 2 with their own citation", () => {
    const tier2 = shown.filter((row) => row[14] === 2);
    expect(tier2.length).toBe(7_587);
    /* Parent areas admitted on their own source page, because their sections
       already ship. They are not access-checked and are not tier 1. */
    expect(rows.filter((row) => row[14] === 3).length).toBe(5_196);
    for (const row of tier2) {
      expect(String(row[13])).toMatch(
        /^https:\/\/(?:www\.)?openstreetmap\.org\/(?:node|way|relation)\/\d+$/,
      );
    }
    const tier1 = shown.filter((row) => row[14] === 1);
    for (const row of tier1) {
      expect(row[14]).not.toBe(2);
    }
  });

  it("counts a spot once when two styles fold into one activity", () => {
    expect(
      spotActivities([
        { id: "sport", count: 12 },
        { id: "trad", count: 3 },
      ]),
    ).toEqual(["single-pitch-climbing"]);
    expect(spotActivities([{ id: "sport", count: 0 }])).toEqual([]);
  });
});

describe("weighted disciplines", () => {
  it("gives 50 boulder problems and 2 trad lines two slices, 96% and 4%", () => {
    const weights = spotWeights([
      { id: "bouldering", count: 50 },
      { id: "trad", count: 2 },
    ]);
    expect(weights).toEqual([
      { key: "bouldering", weight: 50 },
      { key: "single-pitch-climbing", weight: 2 },
    ]);
    const slices = sliceShares(weights);
    expect(slices).toHaveLength(2);
    expect(slices[0].share).toBeCloseTo(50 / 52, 10);
    expect(slices[1].share).toBeCloseTo(2 / 52, 10);
    expect(Math.round(slices[0].share * 100)).toBe(96);
    expect(Math.round(slices[1].share * 100)).toBe(4);
  });

  it("sums each spot's slices to 1", () => {
    for (const spot of spots()) {
      const slices = spotSlices(spot.disciplines);
      if (!slices.length) continue;
      const total = slices.reduce((sum, slice) => sum + slice.share, 0);
      expect(total).toBeCloseTo(1, 10);
    }
  });

  it("counts at least as many areas you can do X as areas where X leads", () => {
    const counts = areaCounts(spots());
    const primary = new Map<string, number>();
    for (const spot of spots()) {
      const top = spotSlices(spot.disciplines)[0];
      if (!top) continue;
      primary.set(top.key, (primary.get(top.key) ?? 0) + 1);
    }
    for (const [activity, total] of counts) {
      expect(total).toBeGreaterThanOrEqual(primary.get(activity) ?? 0);
    }
  });
});
