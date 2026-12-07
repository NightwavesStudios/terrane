import { describe, expect, it } from "vitest";
import { PEAKS, getPeak } from "../data/catalogue";
import { buildPeakFeatures, peakMapTier } from "./peakFeatures";

describe("buildPeakFeatures", () => {
  it("creates one map feature for every mapped catalogue peak", () => {
    const features = buildPeakFeatures(PEAKS);
    const slugs = features.map((feature) => feature.properties.slug);

    expect(features).toHaveLength(
      PEAKS.filter(
        (peak) =>
          typeof peak.lat === "number" && typeof peak.lon === "number",
      ).length,
    );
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
    const shared = PEAKS.filter((peak) => (peak.listIds?.length ?? 0) > 1);
    expect(shared.length).toBeGreaterThan(0);
    for (const peak of shared) {
      expect(getPeak(peak.slug)?.listIds?.length).toBeGreaterThan(1);
      expect(
        features.filter((feature) => feature.properties.slug === peak.slug),
      ).toHaveLength(1);
    }
  });

  it("tiers every mapped summit, keeping the notable ones at world zoom", () => {
    const features = buildPeakFeatures(PEAKS);
    const counts = new Map<string, number>();
    for (const feature of features) {
      const tier = feature.properties.tier;
      counts.set(tier, (counts.get(tier) ?? 0) + 1);
    }

    /* No summit is lost to tiering. */
    expect([...counts.values()].reduce((sum, n) => sum + n, 0)).toBe(
      features.length,
    );
    /* The world view is selective, and the close view is the full tail. */
    expect(counts.get("world")).toBeGreaterThan(0);
    expect(counts.get("regional")).toBeGreaterThan(0);
    expect(counts.get("local")).toBeGreaterThan(0);
    expect(counts.get("world")!).toBeLessThan(features.length / 2);

    /* A missing prominence field must not hide a 4,000 m summit. */
    expect(getPeak("mount-rainier")?.prominenceM).toBeUndefined();
    expect(
      features.find((feature) => feature.properties.slug === "mount-rainier")
        ?.properties.tier,
    ).toBe("world");
  });

  it("classifies by prominence before elevation", () => {
    const lowProminence = PEAKS.find(
      (peak) =>
        peak.prominenceM !== undefined &&
        peak.prominenceM < 300 &&
        peak.elevationM < 4000,
    );
    const midProminence = PEAKS.find(
      (peak) =>
        peak.prominenceM !== undefined &&
        peak.prominenceM >= 300 &&
        peak.prominenceM < 600,
    );

    expect(lowProminence && peakMapTier(lowProminence)).toBe("local");
    expect(midProminence && peakMapTier(midProminence)).toBe("regional");
  });

  it("carries the source-stated activity for every published peak", () => {
    const features = buildPeakFeatures(PEAKS);
    for (const feature of features) {
      expect(feature.properties.activity).toMatch(
        /^(hike|scramble|mountaineering|peak-bagging)$/,
      );
    }
    expect(
      features.find((feature) => feature.properties.slug === "camelback-mountain")
        ?.properties.activity,
    ).toBe("hike");
    expect(
      features.find((feature) => feature.properties.slug === "k2")
        ?.properties.activity,
    ).toBe("peak-bagging");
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
