import { describe, expect, it } from "vitest";
import {
  ALL_PEAKS,
  canonicalPeakSlug,
  getObjective,
  getPeak,
  getPeakRecord,
  IDENTITY_ONLY_PEAKS,
  IDENTITY_PEAK_RECORDS,
  PEAKS,
  PEAK_ACTIVITY_COUNTS,
  peakEvidenceTier,
  PEAK_RECORDS,
  SOURCE_ONLY_PEAKS,
} from "../data/catalogue";
import {
  isPeakActivity,
  peakActivityBasis,
  peakActivityId,
  peakActivityLabel,
} from "./peakActivity";

describe("peak activities", () => {
  it("reads a source-stated route before list membership", () => {
    expect(peakActivityId({ ascent: "hike", rosterObjective: true })).toBe("hike");
    expect(peakActivityId({ ascent: "scramble" })).toBe("scramble");
    expect(peakActivityId({ rosterObjective: true })).toBe("peak-bagging");
    expect(peakActivityId({})).toBeNull();
    expect(peakActivityBasis({ ascent: "hike", rosterObjective: true })).toBe(
      "route",
    );
    expect(peakActivityBasis({ rosterObjective: true })).toBe("roster");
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

  it("gives every source-backed summit a page, ranked by evidence", () => {
    /* The source-only tier keeps a named peak visible without claiming a
       check it did not pass, and the identity tier keeps its own badge. */
    expect(PEAK_RECORDS).toHaveLength(
      PEAKS.length + SOURCE_ONLY_PEAKS.length + IDENTITY_PEAK_RECORDS.length,
    );
    expect(peakEvidenceTier(getPeakRecord("k2")!)).toBe("verified");
    expect(peakEvidenceTier(getPeakRecord("mount-everest")!)).toBe("source");
    expect(peakEvidenceTier(getPeakRecord("half-dome")!)).toBe("identity");

    /* Half Dome and Everest are famous and must not be invisible. */
    expect(getPeakRecord("half-dome")?.name).toBe("Half Dome");
    expect(getPeakRecord("mount-everest")?.name).toBe("Mount Everest");
    expect(canonicalPeakSlug("everest")).toBe("mount-everest");
    expect(canonicalPeakSlug("half-dome")).toBe("half-dome");
    expect(canonicalPeakSlug("no-such-summit")).toBeNull();

    /* A verified record is still first in the shared ranking order. */
    const tiers = PEAK_RECORDS.map(peakEvidenceTier);
    expect(tiers.indexOf("verified")).toBeLessThan(tiers.indexOf("source"));
    expect(tiers.indexOf("source")).toBeLessThan(tiers.indexOf("identity"));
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
