import { describe, expect, it } from "vitest";
import verification from "../../public/data/verification.json";
import {
  ACTIVITY_GROUP_ACTIVITY_COUNTS,
  ACTIVITY_GROUP_COUNTS,
} from "../data/activityPlaces";
import { PEAKS } from "../data/catalogue";
import { ACTIVITY_GROUPS } from "../types/activity";
import { isDoabilityVerified } from "./doabilityStatus";
import { peakActivityId } from "./peakActivity";
import {
  CATALOGUE_COUNTS,
  CATALOGUE_GROUPS,
  CLIMBING_LAYER_COUNTS,
  catalogueGroupTabCount,
  catalogueVerifiedDisciplineCount,
  catalogueVerifiedGroupCount,
} from "./catalogueCounts";

describe("catalogue counts", () => {
  it("counts exactly the verified records that ship", () => {
    expect(CATALOGUE_COUNTS.verified).toBe(
      verification.counts.totals.verified,
    );
    expect(CATALOGUE_COUNTS.climbing).toBe(
      CLIMBING_LAYER_COUNTS.mapPoints +
        CLIMBING_LAYER_COUNTS.ferrata +
        CLIMBING_LAYER_COUNTS.alpine +
        CLIMBING_LAYER_COUNTS.activityPlaces,
    );
    expect(CATALOGUE_COUNTS.activity).toBe(verification.counts.activity.verified);
    expect(catalogueVerifiedGroupCount("caving")).toBe(
      verification.counts.cave.verified,
    );
  });

  it("counts verified disciplines from the verified catalogue, never from all records", () => {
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
    ).toBe(CLIMBING_LAYER_COUNTS.ferrata);
    expect(
      catalogueVerifiedDisciplineCount("climbing", "alpine-climbing"),
    ).toBe(CLIMBING_LAYER_COUNTS.alpine);
  });

  it("counts activity tabs and disciplines as the places they control", () => {
    for (const group of ACTIVITY_GROUPS) {
      if (group === "caving") continue;
      expect(catalogueGroupTabCount(group), group).toBe(
        ACTIVITY_GROUP_COUNTS[group],
      );
    }
    expect(
      ACTIVITY_GROUPS.reduce(
        (total, group) => total + catalogueGroupTabCount(group),
        0,
      ),
    ).toBe(CATALOGUE_COUNTS.activity + CATALOGUE_COUNTS.cave);

    /* Membership counts, not a primary-discipline partition: 60 places carry
       backpacking and 274 carry cross-country skiing, even though the gate
       records them under their first discipline. */
    expect(
      catalogueVerifiedDisciplineCount("mountains-trails", "backpacking"),
    ).toBe(
      ACTIVITY_GROUP_ACTIVITY_COUNTS["mountains-trails"].backpacking ?? 0,
    );
    expect(
      catalogueVerifiedDisciplineCount("snow-ice", "cross-country-skiing"),
    ).toBe(
      ACTIVITY_GROUP_ACTIVITY_COUNTS["snow-ice"]["cross-country-skiing"] ??
        0,
    );
  });

  it("sums the map layer rows to the mapped total", () => {
    expect(
      catalogueVerifiedGroupCount("climbing"),
    ).toBe(CATALOGUE_COUNTS.climbing + catalogueGroupTabCount("climbing"));
    expect(catalogueVerifiedGroupCount("mountains-trails")).toBe(
      CATALOGUE_COUNTS.peak + catalogueGroupTabCount("mountains-trails"),
    );
    const layerTotal = ACTIVITY_GROUPS.reduce(
      (total, group) => total + catalogueVerifiedGroupCount(group),
      0,
    );
    expect(layerTotal).toBe(CATALOGUE_COUNTS.total);
  });

  it("lists no empty group and makes the summary arithmetic match the tabs", () => {
    const groupIds = CATALOGUE_GROUPS.map((group) => group.id);
    /* Climbing has no activity places and caving has its own cave tab, so
       neither is a second place group. */
    expect(groupIds).not.toContain("climbing");
    expect(groupIds).not.toContain("caving");
    for (const group of CATALOGUE_GROUPS) {
      expect(catalogueGroupTabCount(group.id), group.id).toBeGreaterThan(0);
    }

    /* The sentence and the tabs list the same four totals. */
    const activityPlaces = CATALOGUE_GROUPS.reduce(
      (total, group) => total + catalogueGroupTabCount(group.id),
      0,
    );
    expect(activityPlaces).toBe(CATALOGUE_COUNTS.activity);
    expect(
      CATALOGUE_COUNTS.climbing +
        activityPlaces +
        CATALOGUE_COUNTS.cave +
        CATALOGUE_COUNTS.peak,
    ).toBe(CATALOGUE_COUNTS.total);
  });

  it("uses the cave layer for caving tabs", () => {
    expect(catalogueGroupTabCount("caving")).toBe(CATALOGUE_COUNTS.cave);
    expect(catalogueVerifiedGroupCount("caving")).toBe(
      catalogueGroupTabCount("caving"),
    );
  });
});
