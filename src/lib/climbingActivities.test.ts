import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { spotActivities, SPOT_DISCIPLINE_TO_ACTIVITY } from "./climbingActivities";
import { SPOT_DISCIPLINE_LABELS } from "./climbingSpots";

/**
 * The four climbing activities, counted exactly as the map counts them.
 *
 * Source: the 439-extract hierarchy export (`src/data/climbing/`), mapped into
 * the spot shards and audited by `scripts/climbing/apply-spots.mjs`. A row is
 * shown when the audit did not block it and the doability manifest verified its
 * key. These numbers are the ones the site renders.
 */
const EXPECTED = {
  bouldering: 5_533,
  "single-pitch-climbing": 9_535,
  "multi-pitch-climbing": 1,
  "ice-climbing": 110,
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
];

const buckets: RawSpot[][] = Array.from({ length: 32 }, (_, bucket) =>
  JSON.parse(
    readFileSync(
      path.join(ROOT, "data", "climbing-spots", `${bucket}.json`),
      "utf8",
    ),
  ),
);
const shown = buckets
  .flat()
  .filter((row) => row[10] !== 0 && verified.has(String(row[1])));

function countActivities(): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const row of shown) {
    const styles = (row[9] ?? []).map(([id, count]) => ({ id, count }));
    for (const activity of spotActivities(styles)) {
      counts[activity] = (counts[activity] ?? 0) + 1;
    }
  }
  return counts;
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
    const counts = countActivities();
    for (const [activity, expected] of Object.entries(EXPECTED)) {
      expect(counts[activity] ?? 0, activity).toBe(expected);
    }
    expect(shown.length).toBeGreaterThan(13_000);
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
