import { describe, expect, it } from "vitest";
import { markerClick, markerKey } from "./markerClick";

describe("markerClick", () => {
  it("selects on the first click and opens on the second", () => {
    const first = markerClick(null, "spot", "lone-rock");
    expect(first.action).toBe("select");
    expect(first.next).toBe(markerKey("spot", "lone-rock"));

    const second = markerClick(first.next, "spot", "lone-rock");
    expect(second.action).toBe("open");
    /* After the page opens, the next click is a first click again. */
    expect(second.next).toBeNull();
  });

  it("treats another marker as a first click", () => {
    const first = markerClick(null, "peak", "a");
    const other = markerClick(first.next, "peak", "b");
    expect(other.action).toBe("select");
    expect(other.next).toBe(markerKey("peak", "b"));
  });

  it("keeps the same slug of another kind separate", () => {
    const first = markerClick(null, "peak", "shared");
    const other = markerClick(first.next, "cave", "shared");
    expect(other.action).toBe("select");
  });

  it("never opens a page after the map cleared the pending marker", () => {
    expect(markerClick(null, "ferrata", "via").action).toBe("select");
  });
});
