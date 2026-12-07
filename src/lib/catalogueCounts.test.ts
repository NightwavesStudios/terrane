import { describe, expect, it } from "vitest";
import verification from "../../public/data/verification.json";
import { PEAKS } from "../data/catalogue";
import { isDoabilityVerified } from "./doabilityStatus";
import { peakActivityId } from "./peakActivity";
import {
  CATALOGUE_COUNTS,
  catalogueGroupTabCount,
  catalogueVerifiedDisciplineCount,
  catalogueVerifiedGroupCount,
} from "./catalogueCounts";

describe("catalogue counts", () => {
  it("counts exactly the verified records that ship", () => {
    expect(CATALOGUE_COUNTS.verified).toBe(
      verification.counts.totals.verified,
    );
    expect(CATALOGUE_COUNTS.total).toBe(CATALOGUE_COUNTS.verified);
    expect(CATALOGUE_COUNTS.climbing).toBe(verification.counts.climbing.verified);
    expect(CATALOGUE_COUNTS.activity).toBe(verification.counts.activity.verified);
    expect(catalogueVerifiedGroupCount("caving")).toBe(
      verification.counts.cave.verified,
    );
  });

  it("counts verified disciplines from the gate, never from all records", () => {
    expect(catalogueVerifiedDisciplineCount("caving", "show-caves")).toBe(
      verification.counts.cave.byDiscipline["show-caves"].verified,
    );
    const verifiedPeakBagging = PEAKS.filter(
      (peak) =>
        peakActivityId(peak) === "peak-bagging" &&
        isDoabilityVerified("peak", peak.slug),
    ).length;
    expect(
      catalogueVerifiedDisciplineCount("mountains-trails", "peak-bagging"),
    ).toBe(verifiedPeakBagging);
    expect(
      catalogueVerifiedDisciplineCount("climbing", "via-ferrata"),
    ).toBe(
      verification.counts.activity.byDiscipline["via-ferrata"]?.verified ?? 0,
    );
  });

  it("uses the cave layer for caving tabs", () => {
    expect(catalogueGroupTabCount("caving")).toBe(CATALOGUE_COUNTS.cave);
    expect(catalogueVerifiedGroupCount("caving")).toBe(
      catalogueGroupTabCount("caving"),
    );
  });
});
