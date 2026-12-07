import { describe, expect, it } from "vitest";
import verification from "../../public/data/verification.json";
import {
  CATALOGUE_COUNTS,
  catalogueGroupTabCount,
  catalogueVerifiedDisciplineCount,
  catalogueVerifiedGroupCount,
} from "./catalogueCounts";

describe("catalogue counts", () => {
  it("keeps the verified number no larger than the source-admitted total", () => {
    expect(CATALOGUE_COUNTS.verified).toBe(
      verification.counts.totals.verified,
    );
    expect(CATALOGUE_COUNTS.verified).toBeLessThan(CATALOGUE_COUNTS.total);
    expect(catalogueVerifiedGroupCount("climbing")).toBeLessThanOrEqual(
      CATALOGUE_COUNTS.climbing,
    );
    expect(catalogueVerifiedGroupCount("mountains-trails")).toBeLessThanOrEqual(
      CATALOGUE_COUNTS.peak,
    );
    expect(catalogueVerifiedGroupCount("caving")).toBe(
      verification.counts.cave.verified,
    );
  });

  it("counts verified disciplines from the gate, never from all records", () => {
    expect(catalogueVerifiedDisciplineCount("caving", "show-caves")).toBe(
      verification.counts.cave.byDiscipline["show-caves"].verified,
    );
    expect(
      catalogueVerifiedDisciplineCount("mountains-trails", "peak-bagging"),
    ).toBe(verification.counts.peak.verified);
    expect(
      catalogueVerifiedDisciplineCount("climbing", "via-ferrata"),
    ).toBe(
      verification.counts.activity.byDiscipline["via-ferrata"]?.verified ?? 0,
    );
  });

  it("uses the cave layer for caving tabs", () => {
    expect(catalogueGroupTabCount("caving")).toBe(CATALOGUE_COUNTS.cave);
    expect(catalogueVerifiedGroupCount("caving")).toBeLessThan(
      catalogueGroupTabCount("caving"),
    );
  });
});
