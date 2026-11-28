import { describe, expect, it } from "vitest";
import { createStyle, peakLabelField } from "./style";

describe("createStyle", () => {
  it("does not label basemap mountains", () => {
    const style = createStyle({ globe: true });
    expect(style.layers.some((layer) => layer.id === "label-peak")).toBe(false);
  });

  it("labels catalogue peaks in feet or metres", () => {
    const imperial = JSON.stringify(peakLabelField("imperial"));
    const metric = JSON.stringify(peakLabelField("metric"));
    expect(imperial).toContain("elevationFt");
    expect(imperial).toContain('" ft"');
    expect(metric).toContain("elevationM");
    expect(metric).toContain('" m"');
  });

  it("keeps the globe projection optional for flat maps", () => {
    expect(createStyle({ globe: true }).projection).toEqual({ type: "globe" });
    expect(createStyle().projection).toBeUndefined();
  });
});
