// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import { climbingMarkerShade } from "../lib/spotMarker";
import { spotMarkerImage } from "./spotMarkerIcon";

/**
 * The generated split marker image.
 *
 * jsdom has no canvas, so the 2D context is stubbed and the fill calls are
 * recorded. The test reads the wedges back from those calls: one wedge per
 * discipline, in the marker's own order, each with the share the id states.
 * It does not check rendered pixels — that needs a real browser — but it does
 * check the id the map layer writes and the geometry the resolver draws, which
 * is where a marker can silently disappear.
 */

interface DrawnWedge {
  color: string;
  sweep: number;
}

function stubCanvas(): DrawnWedge[] {
  const wedges: DrawnWedge[] = [];
  let fillStyle = "";
  let lastArc: { from: number; to: number } | null = null;

  const context = {
    beginPath() {},
    moveTo() {},
    closePath() {},
    stroke() {},
    arc(_x: number, _y: number, _r: number, from: number, to: number) {
      lastArc = { from, to };
    },
    fill() {
      if (lastArc) {
        wedges.push({ color: fillStyle, sweep: lastArc.to - lastArc.from });
      }
    },
    getImageData() {
      return {} as ImageData;
    },
    get fillStyle() {
      return fillStyle;
    },
    set fillStyle(value: string) {
      fillStyle = value;
    },
    set strokeStyle(_value: string) {},
    set lineWidth(_value: number) {},
  };

  vi.spyOn(document, "createElement").mockImplementation((() => ({
    width: 0,
    height: 0,
    getContext: () => context,
  })) as unknown as typeof document.createElement);

  return wedges;
}

describe("split marker image", () => {
  it("draws one wedge per discipline, in the marker's own order", () => {
    const wedges = stubCanvas();
    expect(spotMarkerImage("spot-marker-bs/50-2")).not.toBeNull();
    /* One climbing colour, split into its first two shades: not two families. */
    expect(wedges.map((wedge) => wedge.color)).toEqual([
      climbingMarkerShade(0),
      climbingMarkerShade(1),
    ]);
    const total = wedges.reduce((sum, wedge) => sum + wedge.sweep, 0);
    expect(total).toBeCloseTo(Math.PI * 2, 6);
    expect(wedges[0].sweep / total).toBeCloseTo(50 / 52, 10);
    expect(wedges[1].sweep / total).toBeCloseTo(2 / 52, 10);
  });

  it("draws three disciplines with their own shares", () => {
    const wedges = stubCanvas();
    expect(spotMarkerImage("spot-marker-smx/2-1-1")).not.toBeNull();
    expect(wedges.map((wedge) => wedge.color)).toEqual([
      climbingMarkerShade(0),
      climbingMarkerShade(1),
      climbingMarkerShade(2),
    ]);
    const total = wedges.reduce((sum, wedge) => sum + wedge.sweep, 0);
    expect(
      wedges.map((wedge) => Math.round((wedge.sweep / total) * 100)),
    ).toEqual([50, 25, 25]);
  });

  it("refuses a key without the prefix or without segments", () => {
    stubCanvas();
    expect(spotMarkerImage("bs/50-2")).toBeNull();
    expect(spotMarkerImage("spot-marker-")).toBeNull();
    expect(spotMarkerImage("spot-marker-bs")).toBeNull();
    expect(spotMarkerImage("spot-marker-bs/0-100")).toBeNull();
    /* A 1-of-400 wedge is drawn, not rounded away. */
    expect(spotMarkerImage("spot-marker-si/399-1")).not.toBeNull();
  });
});
