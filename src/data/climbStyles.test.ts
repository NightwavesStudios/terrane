import { describe, expect, it } from "vitest";
import {
  CLIMB_STYLES,
  DEFAULT_CLIMB_STYLE,
  climbStyleLabel,
  climbStyleSummary,
  climbSuccessLabel,
  isClimbStyle,
  tripStyle,
} from "./climbStyles";

describe("climb styles", () => {
  it("publishes one unique, labelled style for each kind of climbing", () => {
    expect(CLIMB_STYLES).toHaveLength(8);
    expect(new Set(CLIMB_STYLES.map((style) => style.id)).size).toBe(
      CLIMB_STYLES.length,
    );

    for (const style of CLIMB_STYLES) {
      expect(climbStyleLabel(style.id)).toBe(style.label);
      expect(climbStyleSummary(style.id)).toBe(style.summary);
      expect(climbSuccessLabel(style.id)).toBe(style.successLabel);
      expect(isClimbStyle(style.id)).toBe(true);
    }
  });

  it("defaults old trips to summit and recognises every stored style", () => {
    expect(DEFAULT_CLIMB_STYLE).toBe("summit");
    expect(tripStyle({})).toBe("summit");
    expect(tripStyle({ style: "boulder" })).toBe("boulder");
    expect(isClimbStyle("not-a-style")).toBe(false);
  });

  it("uses a success word that fits the style", () => {
    expect(climbSuccessLabel("summit")).toBe("Summited");
    expect(climbSuccessLabel("boulder")).toBe("Sent");
    expect(climbSuccessLabel("cave")).toBe("Through");
  });
});
