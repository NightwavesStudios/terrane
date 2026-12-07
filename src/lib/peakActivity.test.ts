import { describe, expect, it } from "vitest";
import {
  ALL_PEAKS,
  getObjective,
  getPeak,
  IDENTITY_ONLY_PEAKS,
  PEAKS,
  PEAK_ACTIVITY_COUNTS,
} from "../data/catalogue";
import {
  isPeakActivity,
  peakActivityBasis,
  peakActivityId,
  peakActivityLabel,
} from "./peakActivity";

describe("peak activities", () => {
  it("reads a source-stated route before list membership", () => {
    expect(peakActivityId({ ascent: "hike", listIds: ["munros"] })).toBe("hike");
    expect(peakActivityId({ ascent: "scramble" })).toBe("scramble");
    expect(peakActivityId({ listIds: ["munros"] })).toBe("peak-bagging");
    expect(peakActivityId({})).toBeNull();
    expect(peakActivityBasis({ ascent: "hike", listIds: ["munros"] })).toBe(
      "route",
    );
    expect(peakActivityBasis({ listIds: ["munros"] })).toBe("list");
    expect(peakActivityBasis({})).toBeNull();
  });

  it("labels every activity and never invents one", () => {
    expect(peakActivityLabel("hike")).toBe("Hike");
    expect(peakActivityLabel("scramble")).toBe("Scramble");
    expect(peakActivityLabel("mountaineering")).toBe("Mountaineering");
    expect(peakActivityLabel("peak-bagging")).toBe("Peak bagging");
    expect(peakActivityLabel(null)).toBe("");
    expect(isPeakActivity({})).toBe(false);
  });

  it("admits only summits that carry an activity", () => {
    for (const peak of PEAKS) {
      expect(isPeakActivity(peak), peak.slug).toBe(true);
      expect(
        peakActivityId(peak),
        peak.slug,
      ).toMatch(/^(hike|scramble|mountaineering|peak-bagging)$/);
    }
    expect(PEAK_ACTIVITY_COUNTS.identityOnly).toBe(IDENTITY_ONLY_PEAKS.length);
    expect(PEAK_ACTIVITY_COUNTS.published).toBe(PEAKS.length);
    expect(PEAK_ACTIVITY_COUNTS.sourceSummits).toBe(
      ALL_PEAKS.length +
        PEAK_ACTIVITY_COUNTS.unplaceable +
        PEAK_ACTIVITY_COUNTS.identityOnly,
    );
  });

  it("removes mechanical-access and identity-only summits from the layer", () => {
    expect(getPeak("mount-tai")).toBeUndefined();
    expect(getPeak("niesen")).toBeUndefined();
    expect(getPeak("patscherkofel")).toBeUndefined();
    expect(getObjective("mount-tai")).toBeUndefined();

    expect(getObjective("camelback-mountain")?.activity).toBe("hike");
    expect(getObjective("k2")?.activity).toBe("peak-bagging");
    expect(getObjective("mount-mansfield")?.activity).toBe("peak-bagging");
  });
});
