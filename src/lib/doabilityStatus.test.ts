import { describe, expect, it } from "vitest";
import verification from "../../public/data/verification.json";
import {
  DOABILITY_COUNTS,
  doabilitySource,
  isDoabilityVerified,
} from "./doabilityStatus";

describe("doability status", () => {
  it("reads the published verified sets and counts", () => {
    expect(DOABILITY_COUNTS.totals.verified).toBe(
      verification.counts.totals.verified,
    );
    expect(DOABILITY_COUNTS.climbing.verified).toBe(
      verification.counts.climbing.verified,
    );
    expect(DOABILITY_COUNTS.peak.verified).toBe(
      verification.counts.peak.verified,
    );
  });

  it("verifies listed keys and fails closed for every other key", () => {
    const climbing = verification.verified.climbing[0];
    const peak = verification.verified.peak[0];

    expect(isDoabilityVerified("climbing", climbing)).toBe(true);
    expect(isDoabilityVerified("peak", peak)).toBe(true);

    expect(isDoabilityVerified("climbing", `${climbing}-missing`)).toBe(false);
    expect(isDoabilityVerified("peak", "not-a-summit")).toBe(false);
  });

  it("only returns an exact live source for a verified summit", () => {
    const peak = verification.verified.peak[0];
    const source = doabilitySource("peak", peak);

    expect(source?.url).toMatch(/^https:\/\//);
    expect(source?.checkedAt).toBeTruthy();
    expect(doabilitySource("peak", "not-a-summit")).toBeNull();
  });
});
