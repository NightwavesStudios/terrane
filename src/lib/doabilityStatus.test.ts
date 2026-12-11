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
  });

  it("verifies listed keys and fails closed for every other key", () => {
    const climbing = verification.verified.climbing[0];

    expect(isDoabilityVerified("climbing", climbing)).toBe(true);
    expect(isDoabilityVerified("climbing", `${climbing}-missing`)).toBe(false);
    expect(doabilitySource("climbing", `${climbing}-missing`)).toBeNull();
  });
});
