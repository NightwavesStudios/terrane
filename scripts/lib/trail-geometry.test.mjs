import { describe, expect, it } from "vitest";
import {
  bboxOfLines,
  lineLengthKm,
  simplifyLine,
  statesFromTrailDescription,
  stitchLines,
  trailDifficulty,
} from "./trail-geometry.mjs";

describe("trail geometry", () => {
  it("measures a degree of latitude as roughly 111 km", () => {
    const km = lineLengthKm([
      [0, 0],
      [0, 1],
    ]);
    expect(km).toBeGreaterThan(110);
    expect(km).toBeLessThan(112);
  });

  it("simplifies a detailed line while keeping both endpoints", () => {
    const points = Array.from({ length: 200 }, (_, index) => [
      7 + Math.sin(index / 9) * 0.0004,
      46 + index * 0.0002,
    ]);
    const simplified = simplifyLine(points, 40);
    expect(simplified.length).toBeLessThanOrEqual(40);
    expect(simplified.length).toBeGreaterThan(1);
    expect(simplified[0]).toEqual([Number(points[0][0].toFixed(5)), Number(points[0][1].toFixed(5))]);
    expect(simplified.at(-1)).toEqual([
      Number(points.at(-1)[0].toFixed(5)),
      Number(points.at(-1)[1].toFixed(5)),
    ]);
  });

  it("joins member ways that meet end to end", () => {
    const joined = stitchLines([
      [
        [0, 0],
        [0, 1],
      ],
      [
        [0, 1],
        [0, 2],
      ],
      [
        [5, 5],
        [5, 6],
      ],
    ]);
    expect(joined).toHaveLength(2);
    expect(joined[0]).toEqual([
      [0, 0],
      [0, 1],
      [0, 2],
    ]);
    expect(joined[1]).toEqual([
      [5, 5],
      [5, 6],
    ]);
  });

  it("computes a bbox that contains both lines", () => {
    expect(
      bboxOfLines([
        [
          [7, 46],
          [8, 47],
        ],
        [
          [6, 45],
          [9, 48],
        ],
      ]),
    ).toEqual([6, 45, 9, 48]);
  });

  it("maps OSM difficulty tags without inventing a grade", () => {
    expect(trailDifficulty({ "mtb:scale": "1" }, "mountain-biking")).toBe("easy");
    expect(trailDifficulty({ "mtb:scale": "3" }, "mountain-biking")).toBe(
      "intermediate",
    );
    expect(trailDifficulty({ "piste:difficulty": "advanced" }, "alpine-skiing")).toBe(
      "expert",
    );
    expect(trailDifficulty({}, "hiking")).toBe("unknown");
  });

  it("splits an Adventure Projects-style state list", () => {
    expect(
      statesFromTrailDescription("Appalachian Trail - New Jersey & New York"),
    ).toEqual(["New Jersey", "New York"]);
    expect(
      statesFromTrailDescription("Appalachian Trail – North Carolina & Tennessee"),
    ).toEqual(["North Carolina", "Tennessee"]);
  });
});
