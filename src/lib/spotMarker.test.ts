import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { spotSlices } from "./climbingActivities";
import {
  CLIMBING_MARKER_COLOR,
  CLIMBING_MARKER_SHADES,
  climbingMarkerShade,
  spotMarkerBackground,
  spotMarkerColor,
  spotMarkerIconKey,
  spotMarkerLead,
  spotMarkerSegments,
} from "./spotMarker";

/**
 * The map marker of a climbing place.
 *
 * The marker must carry the place's own disciplines in the place's own shares.
 * The shares come from `spotSlices`, which is the function the place page's pie
 * uses, so these tests check one thing above all: the marker cannot drift away
 * from the pie. The third test repeats that check over the committed shards.
 */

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

const rows: RawSpot[] = Array.from({ length: 32 }, (_, bucket) =>
  JSON.parse(
    readFileSync(
      path.join(ROOT, "data", "climbing-spots", `${bucket}.json`),
      "utf8",
    ),
  ),
).flat();

const shown = rows.filter(
  (row) =>
    row[10] !== 0 &&
    row[17] !== 0 &&
    (row[14] === 2 || row[14] === 3 || verified.has(String(row[1]))),
);

function styles(row: RawSpot) {
  return (row[9] ?? []).map(([id, count]) => ({ id, count }));
}

describe("climbing marker colours", () => {
  it("gives every climbing discipline the one climbing colour", () => {
    expect(CLIMBING_MARKER_COLOR).toBe("#e39b73");
    for (const discipline of [
      "bouldering",
      "single-pitch-climbing",
      "multi-pitch-climbing",
      "ice-climbing",
      /* A style outside the four is still a climbing place. */
      "alpine-climbing",
    ]) {
      expect(spotMarkerColor(discipline)).toBe(CLIMBING_MARKER_COLOR);
    }
    /* A split marker repeats that one colour in shades, heaviest first, so a
       place never changes family when it records a second discipline. */
    expect(CLIMBING_MARKER_SHADES[0]).toBe(CLIMBING_MARKER_COLOR);
    expect(new Set(CLIMBING_MARKER_SHADES).size).toBe(
      CLIMBING_MARKER_SHADES.length,
    );
    expect(climbingMarkerShade(0)).toBe(CLIMBING_MARKER_COLOR);
    /* More slices than shades keeps the climbing colour, never a new one. */
    expect(climbingMarkerShade(99)).toBe(CLIMBING_MARKER_COLOR);
  });
});

describe("climbing marker segments", () => {
  it("paints a one-discipline place as one solid colour", () => {
    const segments = spotMarkerSegments([{ id: "ice", count: 12 }]);
    expect(segments).toHaveLength(1);
    expect(segments[0].key).toBe("ice-climbing");
    expect(segments[0].color).toBe(CLIMBING_MARKER_COLOR);
    expect(segments[0].percent).toBe(100);
    expect(spotMarkerLead(segments)).toBe("ice-climbing");
    expect(spotMarkerBackground(segments)).toBe(CLIMBING_MARKER_COLOR);
  });

  it("splits a two-discipline place in the right proportions", () => {
    /* 50 boulder problems and 2 trad lines: the trad lines fold into
       single-pitch, so the marker is two wedges, 96% and 4%. */
    const segments = spotMarkerSegments([
      { id: "bouldering", count: 50 },
      { id: "trad", count: 2 },
    ]);
    expect(segments.map((segment) => segment.key)).toEqual([
      "bouldering",
      "single-pitch-climbing",
    ]);
    /* Two disciplines are two shades of the one climbing colour. */
    expect(segments.map((segment) => segment.color)).toEqual([
      climbingMarkerShade(0),
      climbingMarkerShade(1),
    ]);
    expect(segments[0].share).toBeCloseTo(50 / 52, 10);
    expect(segments[1].share).toBeCloseTo(2 / 52, 10);
    /* One rounding at the end, to one decimal: no floor, no forced 1%. */
    expect(segments.map((segment) => segment.percent)).toEqual([96.2, 3.8]);
    /* The id the map layer puts in `marker` is the id the icon resolver
       answers, prefix included: a bare "bs/50-2" would draw nothing. The two
       numbers are the true weights, so the arc is 50/52 of the circle. */
    expect(spotMarkerIconKey(segments)).toBe("spot-marker-bs/50-2");
    expect(spotMarkerBackground(segments)).toBe(
      "conic-gradient(#e39b73 0% 96.1538%, #f8dcc8 96.1538% 100%)",
    );
  });

  it("draws a tiny share at its true angle, with no forced 1%", () => {
    const segments = spotMarkerSegments([
      { id: "sport", count: 399 },
      { id: "ice", count: 1 },
    ]);
    expect(segments).toHaveLength(2);
    /* 1 of 400 is 0.25%: the printed legend says 0.3%, the arc keeps 0.25%,
       and the largest wedge is 99.75%, not 99%. */
    expect(segments[1].share).toBeCloseTo(0.0025, 10);
    expect(segments[1].percent).toBe(0.3);
    expect(segments[0].percent).toBe(99.8);
    expect(spotMarkerIconKey(segments)).toBe("spot-marker-si/399-1");
    expect(spotMarkerBackground(segments)).toBe(
      "conic-gradient(#e39b73 0% 99.75%, #f8dcc8 99.75% 100%)",
    );
  });

  it("rounds each printed share once, and the shares still sum to one", () => {
    const segments = spotMarkerSegments([
      { id: "sport", count: 400 },
      { id: "bouldering", count: 3 },
      { id: "ice", count: 1 },
    ]);
    expect(segments).toHaveLength(3);
    expect(
      segments.reduce((sum, segment) => sum + segment.share, 0),
    ).toBeCloseTo(1, 10);
    for (const segment of segments) {
      expect(segment.percent).toBe(Math.round(segment.share * 1000) / 10);
    }
  });
});

describe("the marker split equals the place pie split", () => {
  it("matches the pie share for every published place", () => {
    let multiDiscipline = 0;
    let split = 0;
    for (const row of shown) {
      const pie = spotSlices(styles(row));
      const marker = spotMarkerSegments(styles(row));
      expect(marker).toHaveLength(pie.length);
      expect(marker.map((segment) => segment.key)).toEqual(
        pie.map((slice) => slice.key),
      );
      marker.forEach((segment, index) => {
        expect(segment.share).toBe(pie[index].share);
        expect(segment.weight).toBe(pie[index].weight);
        expect(segment.color).toBe(climbingMarkerShade(index));
        expect(segment.percent).toBe(Math.round(segment.share * 1000) / 10);
      });
      if (marker.length > 1) {
        multiDiscipline += 1;
        if (marker.length !== pie.length) split += 1;
        expect(marker.length).toBeGreaterThan(1);
      }
    }
    /* The check is only meaningful with real multi-discipline places in it. */
    expect(multiDiscipline).toBeGreaterThan(500);
    expect(split).toBe(0);
  });
});
