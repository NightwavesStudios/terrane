import { describe, expect, it } from "vitest";
import { PEAKS, getPeak } from "../data/catalogue";
import { buildPeakFeatures } from "./peakFeatures";

describe("buildPeakFeatures", () => {
  it("creates one map feature for every mapped catalogue peak", () => {
    const features = buildPeakFeatures(PEAKS);
    const slugs = features.map((feature) => feature.properties.slug);

    expect(features).toHaveLength(1461);
    expect(new Set(slugs).size).toBe(features.length);
    expect(new Set(slugs)).toEqual(
      new Set(
        PEAKS.filter(
          (peak) =>
            typeof peak.lat === "number" && typeof peak.lon === "number",
        ).map((peak) => peak.slug),
      ),
    );
  });

  it("does not duplicate a peak shared by several lists", () => {
    const features = buildPeakFeatures(PEAKS);
    for (const slug of [
      "scafell-pike",
      "merrick",
      "mount-washington",
      "kilimanjaro",
      "ojos-del-salado",
    ]) {
      expect(getPeak(slug)?.listIds?.length).toBeGreaterThan(1);
      expect(
        features.filter((feature) => feature.properties.slug === slug),
      ).toHaveLength(1);
    }
  });

  it("omits peaks without coordinates rather than placing a placeholder", () => {
    const features = buildPeakFeatures(PEAKS);
    for (const peak of PEAKS) {
      const count = features.filter(
        (feature) => feature.properties.slug === peak.slug,
      ).length;
      expect(count).toBe(
        typeof peak.lat === "number" && typeof peak.lon === "number" ? 1 : 0,
      );
    }
  });
});
