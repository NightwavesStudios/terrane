import { describe, expect, it } from "vitest";
import verification from "../../public/data/verification.json";
import alpineCatalog from "../data/alpine/catalog.json";
import {
  IDENTITY_PEAK_RECORDS,
  PEAKS,
  PEAK_RECORDS,
  SOURCE_ONLY_PEAKS,
} from "../data/catalogue";
import ferrataCatalog from "../data/ferrata/catalog.json";
import {
  CATALOGUE_COUNTS,
  CLIMBING_LAYER_COUNTS,
  verifiedPeakActivityCount,
} from "./catalogueCounts";
import { PEAK_ACTIVITY_OPTIONS, peakActivityId } from "./peakActivity";

describe("catalogue counts", () => {
  it("counts the climbing layers the globe draws", () => {
    expect(CLIMBING_LAYER_COUNTS.ferrata).toBe(ferrataCatalog.count);
    expect(CLIMBING_LAYER_COUNTS.alpine).toBe(alpineCatalog.count);
    expect(CATALOGUE_COUNTS.climbing).toBe(
      CLIMBING_LAYER_COUNTS.mapPoints +
        CLIMBING_LAYER_COUNTS.ferrata +
        CLIMBING_LAYER_COUNTS.alpine,
    );
  });

  it("counts every published summit page and no other record", () => {
    expect(CATALOGUE_COUNTS.peak).toBe(PEAK_RECORDS.length);
    expect(
      CATALOGUE_COUNTS.peakVerified +
        CATALOGUE_COUNTS.peakSourceOnly +
        CATALOGUE_COUNTS.peakIdentity,
    ).toBe(CATALOGUE_COUNTS.peak);
    expect(CATALOGUE_COUNTS.peakVerified).toBe(PEAKS.length);
    expect(CATALOGUE_COUNTS.peakSourceOnly).toBe(SOURCE_ONLY_PEAKS.length);
    expect(CATALOGUE_COUNTS.peakIdentity).toBe(IDENTITY_PEAK_RECORDS.length);
    expect(CATALOGUE_COUNTS.total).toBe(
      CATALOGUE_COUNTS.climbing + CATALOGUE_COUNTS.peak,
    );
  });

  it("counts the verified peak activities from the summit gate", () => {
    const verified = PEAK_RECORDS.filter(
      (peak) => peakActivityId(peak) !== null,
    ).length;
    const counted = PEAK_ACTIVITY_OPTIONS.reduce(
      (total, option) => total + verifiedPeakActivityCount(option.id),
      0,
    );
    /* Every published peak activity is counted once, under its own activity. */
    expect(counted).toBe(CATALOGUE_COUNTS.peakVerified);
    expect(verified).toBeGreaterThan(0);
  });

  it("keeps the climbing manifest set equal to its own count", () => {
    expect(verification.verified.climbing.length).toBe(
      verification.counts.climbing.verified,
    );
    expect(verification.verified.peak.length).toBe(
      verification.counts.peak.verified,
    );
  });
});
