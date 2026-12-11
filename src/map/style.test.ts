import { describe, expect, it } from "vitest";
import { createStyle } from "./style";

describe("createStyle", () => {
  it("does not label basemap mountains", () => {
    const style = createStyle({ globe: true });
    expect(style.layers.some((layer) => layer.id === "label-peak")).toBe(false);
  });

  it("keeps the globe projection optional for flat maps", () => {
    expect(createStyle({ globe: true }).projection).toEqual({ type: "globe" });
    expect(createStyle().projection).toBeUndefined();
  });
});
