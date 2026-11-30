import { describe, expect, it } from "vitest";
import {
  CLIMB_STYLE_FAMILIES,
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
    expect(CLIMB_STYLES).toHaveLength(12);
    expect(new Set(CLIMB_STYLES.map((style) => style.id)).size).toBe(
      CLIMB_STYLES.length,
    );

    for (const style of CLIMB_STYLES) {
      expect(climbStyleLabel(style.id)).toBe(style.label);
      expect(climbStyleSummary(style.id)).toBe(style.summary);
      expect(climbSuccessLabel(style.id)).toBe(style.successLabel);
      expect(isClimbStyle(style.id)).toBe(true);
      expect(
        CLIMB_STYLE_FAMILIES.some((family) => family.id === style.family),
        style.id,
      ).toBe(true);
    }

    expect(new Set(CLIMB_STYLE_FAMILIES.map((family) => family.id)).size).toBe(
      CLIMB_STYLE_FAMILIES.length,
    );
    for (const family of CLIMB_STYLE_FAMILIES) {
      expect(
        CLIMB_STYLES.some((style) => style.family === family.id),
        family.id,
      ).toBe(true);
    }
  });

  it("names the rock disciplines and keeps the old rock style for records", () => {
    const labels = {
      trad: "Trad",
      sport: "Sport",
      multipitch: "Multipitch",
      bigwall: "Big wall",
    } as const;
    for (const [id, label] of Object.entries(labels)) {
      expect(climbStyleLabel(id as keyof typeof labels)).toBe(label);
      expect(climbSuccessLabel(id as keyof typeof labels)).toBe("Sent");
    }

    const legacy = CLIMB_STYLES.find((style) => style.id === "rock");
    expect(legacy?.legacy).toBe(true);
    expect(legacy?.family).toBe("rock");
    expect(climbStyleLabel("rock")).toBe("Rock");
    expect(CLIMB_STYLES.filter((style) => !style.legacy)).toHaveLength(11);
  });

  it("defaults old trips to summit and recognises every stored style", () => {
    expect(DEFAULT_CLIMB_STYLE).toBe("summit");
    expect(tripStyle({})).toBe("summit");
    expect(tripStyle({ style: "boulder" })).toBe("boulder");
    expect(tripStyle({ style: "trad" })).toBe("trad");
    expect(isClimbStyle("not-a-style")).toBe(false);
    expect(isClimbStyle("rock")).toBe(true);
  });

  it("uses a success word that fits the style", () => {
    expect(climbSuccessLabel("summit")).toBe("Summited");
    expect(climbSuccessLabel("boulder")).toBe("Sent");
    expect(climbSuccessLabel("cave")).toBe("Through");
  });
});
