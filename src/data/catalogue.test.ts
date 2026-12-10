import { describe, expect, it } from "vitest";
import type { Peak } from "../types/geography";
import type { Place } from "../types/catalogue";
import {
  ALL_PEAKS,
  buildCatalogue,
  CATALOGUE,
  getObjective,
  getPeak,
  getPlace,
  getSourcePeak,
  IDENTITY_ONLY_PEAKS,
  PEAKS,
  PEAK_ACTIVITY_COUNTS,
  UNPLACEABLE_PEAKS,
} from "./catalogue";
import { SUMMIT_ROSTER_PEAKS } from "./summits";
import { WORLD_SUMMIT_PEAKS } from "./worldSummits";
import { TENSLEEP_PLACE, TENSLEEP_ROUTES } from "./tensleep";

/* Roster peaks, less the 14 UIAA sub-summits whose source gives no coordinate,
   plus the global-index summits with a source-stated ascent activity.
   Identity-only summits never reach the catalogue. */
const ROSTER_SLUGS = new Set(SUMMIT_ROSTER_PEAKS.map((peak) => peak.slug));
const ACTIVITY_WORLD_PEAKS = WORLD_SUMMIT_PEAKS.filter(
  (peak) => peak.ascent,
).length;
const alpha: Peak = { slug: "alpha", name: "Alpha", elevationM: 1000 };
const beta: Peak = { slug: "beta", name: "Beta", elevationM: 2000 };

function peakPlaces() {
  return CATALOGUE.places.filter((place) => place.kind === "peak");
}

describe("generalised catalogue", () => {
  it("projects every peak to one peak place and one summit objective", () => {
    const summitObjectives = CATALOGUE.objectives.filter(
      (objective) => objective.kind === "summit",
    );
    expect(peakPlaces()).toHaveLength(PEAKS.length);
    expect(summitObjectives).toHaveLength(PEAKS.length);
    for (const place of peakPlaces()) expect(place.kind).toBe("peak");
    for (const objective of summitObjectives) {
      expect(objective.placeSlug).toBe(objective.slug);
      expect(objective.peak).toBeDefined();
    }
  });

  it("ships no summit without a published coordinate", () => {
    for (const peak of ALL_PEAKS) {
      expect(Number.isFinite(peak.lat), peak.slug).toBe(true);
      expect(Number.isFinite(peak.lon), peak.slug).toBe(true);
    }
    expect(UNPLACEABLE_PEAKS).toHaveLength(14);
    expect(ALL_PEAKS.length + UNPLACEABLE_PEAKS.length).toBe(
      ROSTER_SLUGS.size + ACTIVITY_WORLD_PEAKS,
    );
  });

  it("publishes only summits that name an activity", () => {
    for (const peak of PEAKS) {
      expect(Boolean(peak.ascent || peak.rosterObjective), peak.slug).toBe(
        true,
      );
    }
    expect(PEAK_ACTIVITY_COUNTS.published).toBe(PEAKS.length);
    expect(PEAK_ACTIVITY_COUNTS.sourceSummits).toBe(
      ALL_PEAKS.length + UNPLACEABLE_PEAKS.length + IDENTITY_ONLY_PEAKS.length,
    );
    expect(PEAK_ACTIVITY_COUNTS.identityOnly).toBe(
      WORLD_SUMMIT_PEAKS.filter((peak) => !peak.ascent).length,
    );
    expect(
      Object.values(PEAK_ACTIVITY_COUNTS.byActivity).reduce(
        (total, count) => total + count,
        0,
      ),
    ).toBe(PEAKS.length);

    /* A cable car is not an ascent activity; a route-stated hike is. */
    expect(getSourcePeak("mount-tai")).toBeUndefined();
    expect(getSourcePeak("niesen")).toBeUndefined();
    expect(getSourcePeak("patscherkofel")).toBeUndefined();
    expect(getSourcePeak("mount-kota-kinabalu")?.ascent).toBe("hike");
  });

  it("keeps every peak slug as the place, objective and peak identity", () => {
    const peakSlugs = PEAKS.map((peak) => peak.slug).sort();
    expect(peakPlaces().map((place) => place.slug).sort()).toEqual(peakSlugs);
    expect(
      CATALOGUE.objectives
        .filter((objective) => objective.kind === "summit")
        .map((objective) => objective.slug)
        .sort(),
    ).toEqual(peakSlugs);
    expect(getPeak("mount-mansfield")?.name).toBe("Mount Mansfield");
    expect(getPlace("mount-mansfield")?.name).toBe("Mount Mansfield");
    expect(getObjective("mount-mansfield")?.name).toBe("Mount Mansfield");
    expect(getPeak("no-such-peak")).toBeUndefined();
    expect(getPlace("no-such-place")).toBeUndefined();
    expect(getObjective("no-such-objective")).toBeUndefined();
  });

  it("projects each peak's activity onto its summit objective", () => {
    expect(getObjective("camelback-mountain")?.activity).toBe("hike");
    expect(getObjective("k2")?.activity).toBe("peak-bagging");
    expect(getObjective("mount-mansfield")?.activity).toBe("peak-bagging");
  });

  it("does not invent peak disciplines, licences, verification dates or confidence", () => {
    for (const place of peakPlaces()) expect(place.disciplines).toEqual([]);
    for (const objective of CATALOGUE.objectives.filter(
      (item) => item.kind === "summit",
    )) {
      expect(objective.disciplines).toEqual([]);
      expect(objective.activity).toBeDefined();
      for (const source of objective.sources) {
        expect(source.sourceUrl).not.toBe("");
        expect(source.license).toBeUndefined();
        expect(source.verifiedAt).toBeUndefined();
        expect(source.confidence).toBeUndefined();
      }
    }
  });

  it("publishes the sourced Tensleep place and its routes", () => {
    expect(getPlace("tensleep-canyon")).toMatchObject({
      kind: TENSLEEP_PLACE.kind,
      coverage: "verified",
    });
    expect(getPeak("tensleep-canyon")).toBeUndefined();
    for (const objective of TENSLEEP_ROUTES) {
      expect(getObjective(objective.slug)).toMatchObject({
        kind: "route",
        placeSlug: "tensleep-canyon",
      });
    }
    expect(getPlace("rumney")).toBeUndefined();
    expect(getPeak("rumney")).toBeUndefined();
  });

  it("drops a non-peak place whose slug collides with a peak", () => {
    const crag: Place = {
      slug: "alpha",
      name: "Alpha crag",
      kind: "crag",
      disciplines: [],
      coverage: "community",
      sources: [{ sourceUrl: "https://example.com/alpha" }],
    };
    const catalogue = buildCatalogue([alpha], [crag]);
    expect(catalogue.places.map((place) => place.slug)).toEqual(["alpha"]);
    expect(catalogue.places[0].kind).toBe("peak");
  });

  it("keeps the first peak when a slug is duplicated", () => {
    const catalogue = buildCatalogue([
      alpha,
      { ...alpha, name: "Alpha again", elevationM: 1200 },
      beta,
    ]);
    expect(catalogue.places).toHaveLength(2);
    expect(catalogue.objectives).toHaveLength(2);
    expect(catalogue.objectives[0].peak?.name).toBe("Alpha");
    expect(catalogue.objectives[1].peak?.name).toBe("Beta");
  });

  it("builds an independent catalogue from an arbitrary peak set", () => {
    const one = buildCatalogue([alpha]);
    expect(one.places).toHaveLength(1);
    expect(one.objectives).toHaveLength(1);
    expect(peakPlaces()).toHaveLength(PEAKS.length);
  });
});
