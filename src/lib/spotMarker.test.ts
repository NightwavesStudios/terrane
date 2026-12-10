import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { spotSlices } from "./climbingActivities";
import {
  CLIMBING_MARKER_COLORS,
  CLIMBING_MARKER_FALLBACK,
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
  (row) => row[10] !== 0 && (row[14] === 2 || verified.has(String(row[1]))),
);

function styles(row: RawSpot) {
  return (row[9] ?? []).map(([id, count]) => ({ id, count }));
}

describe("climbing marker colours", () => {
  it("gives each of the four disciplines its own fixed colour", () => {
    expect(Object.values(CLIMBING_MARKER_COLORS)).toEqual([
      "#e69f00",
      "#56b4e9",
      "#009e73",
      "#cc79a7",
    ]);
    expect(spotMarkerColor("bouldering")).toBe("#e69f00");
    expect(spotMarkerColor("single-pitch-climbing")).toBe("#56b4e9");
    expect(spotMarkerColor("multi-pitch-climbing")).toBe("#009e73");
    expect(spotMarkerColor("ice-climbing")).toBe("#cc79a7");
    /* A style outside the four keeps the neutral climbing colour. */
    expect(spotMarkerColor("alpine-climbing")).toBe(CLIMBING_MARKER_FALLBACK);
  });
});

describe("climbing marker segments", () => {
  it("paints a one-discipline place as one solid colour", () => {
    const segments = spotMarkerSegments([{ id: "ice", count: 12 }]);
    expect(segments).toHaveLength(1);
    expect(segments[0].key).toBe("ice-climbing");
    expect(segments[0].color).toBe(CLIMBING_MARKER_COLORS["ice-climbing"]);
    expect(segments[0].percent).toBe(100);
    expect(spotMarkerLead(segments)).toBe("ice-climbing");
    expect(spotMarkerBackground(segments)).toBe(
      CLIMBING_MARKER_COLORS["ice-climbing"],
    );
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
    expect(segments.map((segment) => segment.color)).toEqual([
      CLIMBING_MARKER_COLORS.bouldering,
      CLIMBING_MARKER_COLORS["single-pitch-climbing"],
    ]);
    expect(segments[0].share).toBeCloseTo(50 / 52, 10);
    expect(segments[1].share).toBeCloseTo(2 / 52, 10);
    expect(segments.map((segment) => segment.percent)).toEqual([96, 4]);
    expect(segments.reduce((sum, segment) => sum + segment.percent, 0)).toBe(100);
    /* The id the map layer puts in `marker` is the id the icon resolver
       answers, prefix included: a bare "bs/96-4" would draw nothing. */
    expect(spotMarkerIconKey(segments)).toBe("spot-marker-bs/96-4");
    expect(spotMarkerBackground(segments)).toBe(
      "conic-gradient(#e69f00 0% 96%, #56b4e9 96% 100%)",
    );
  });

  it("draws every segment the pie draws, so a tiny wedge still shows", () => {
    const segments = spotMarkerSegments([
      { id: "sport", count: 400 },
      { id: "bouldering", count: 3 },
      { id: "ice", count: 1 },
    ]);
    expect(segments).toHaveLength(3);
    /* 0.74% and 0.25% would both round to zero; each keeps one percent and
       the largest wedge gives the two points back. */
    expect(segments.map((segment) => segment.percent)).toEqual([98, 1, 1]);
    expect(segments.reduce((sum, segment) => sum + segment.percent, 0)).toBe(100);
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
        expect(segment.color).toBe(spotMarkerColor(pie[index].key));
      });
      if (marker.length > 1) {
        multiDiscipline += 1;
        if (marker.length !== pie.length) split += 1;
        expect(marker.length).toBeGreaterThan(1);
      }
      if (marker.length) {
        expect(
          marker.reduce((sum, segment) => sum + segment.percent, 0),
        ).toBe(100);
      }
    }
    /* The check is only meaningful with real multi-discipline places in it. */
    expect(multiDiscipline).toBeGreaterThan(1_000);
    expect(split).toBe(0);
  });
});
