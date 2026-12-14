import { describe, expect, it } from "vitest";
import {
  clampLayersWidth,
  LAYERS_PANEL_DEFAULT_WIDTH,
  LAYERS_PANEL_MAX_WIDTH,
  LAYERS_PANEL_MIN_WIDTH,
} from "./mapLayersPanel";

describe("clampLayersWidth", () => {
  it("keeps a dragged width between the panel limits", () => {
    expect(clampLayersWidth(100, 1440)).toBe(LAYERS_PANEL_MIN_WIDTH);
    expect(clampLayersWidth(900, 1440)).toBe(LAYERS_PANEL_MAX_WIDTH);
    expect(clampLayersWidth(380, 1440)).toBe(380);
  });

  it("leaves room for the map on a narrow screen", () => {
    expect(clampLayersWidth(560, 500)).toBe(412);
    expect(clampLayersWidth(560, 500)).toBeLessThanOrEqual(500 - 44);
  });

  it("falls back to the default width when the stored value is not a number", () => {
    expect(clampLayersWidth(Number.NaN, 1440)).toBe(LAYERS_PANEL_DEFAULT_WIDTH);
  });
});
