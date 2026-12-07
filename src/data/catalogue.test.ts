import { describe, expect, it } from "vitest";
import type { Peak } from "../types/geography";
import type { Place } from "../types/catalogue";
import {
  ALL_LISTS,
  ALL_PEAKS,
  buildCatalogue,
  CATALOGUE,
  getObjective,
  getPeak,
  getPlace,
  getSourceList,
  getSourceListForPeak,
  getSourcePeak,
  IDENTITY_ONLY_PEAKS,
  LISTS,
  PEAKS,
  PEAK_ACTIVITY_COUNTS,
  UNPLACEABLE_PEAKS,
  type ListSeed,
} from "./catalogue";
import { LIST_SEEDS } from "./lists";
import { WORLD_SUMMIT_PEAKS } from "./worldSummits";
import {
  TENSLEEP_LIST,
  TENSLEEP_PLACE,
  TENSLEEP_ROUTES,
} from "./tensleep";

const metadata = {
  id: "test-list",
  slug: "test-list",
  title: "Test list",
  publisher: "Test publisher",
  publisherUrl: "https://example.com/publisher",
  edition: "2026 edition",
  version: "2026",
  sourceUrl: "https://example.com/source",
  description: "A test list.",
  rules: "A test rule.",
};

function seed(peakSlugs: string[], overrides: Partial<ListSeed> = {}): ListSeed {
  return { ...metadata, peakSlugs, ...overrides };
}

/* 1,475 publisher-list peaks, less the 14 UIAA sub-summits whose publisher list
   gives no coordinate, plus the global-index summits with a source-stated
   ascent activity. Identity-only summits never reach the catalogue. */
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
      1475 + ACTIVITY_WORLD_PEAKS,
    );
  });

  it("publishes only summits that name an activity", () => {
    for (const peak of PEAKS) {
      expect(Boolean(peak.ascent || peak.listIds?.length), peak.slug).toBe(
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

  it("keeps all 23 peak lists and adds the Tensleep route list", () => {
    expect(ALL_LISTS).toHaveLength(24);
    expect(LISTS).toHaveLength(24);
    expect(ALL_LISTS.filter((list) => list.subject === "peak")).toHaveLength(
      23,
    );

    /* Source memberships stay complete before the gate. */
    let memberships = 0;
    for (const seedList of LIST_SEEDS) {
      const list = getSourceList(seedList.slug);
      expect(list, seedList.id).toBeDefined();
      expect(list?.objectiveSlugs).toEqual(
        seedList.peaks
          .filter((peak) => ALL_PEAKS.some((entry) => entry.slug === peak.slug))
          .map((peak) => peak.slug),
      );
      memberships += list?.peaks.length ?? 0;
    }
    expect(memberships).toBe(1764 - UNPLACEABLE_PEAKS.length);

    const tensleep = getSourceList(TENSLEEP_LIST.slug);
    expect(tensleep).toMatchObject({
      subject: "route",
      objectiveSlugs: TENSLEEP_LIST.objectiveSlugs,
    });
    expect(tensleep?.objectives).toHaveLength(12);
    expect(tensleep?.peaks).toEqual([]);
  });

  it("reads peak membership from the lists, not a denormalised peak field", () => {
    const washington = getSourcePeak("mount-washington");
    expect(washington).toBeDefined();
    expect(getSourceListForPeak(washington!)).toEqual(
      ALL_LISTS.filter((list) =>
        list.objectiveSlugs.includes("mount-washington"),
      ),
    );
    expect(getSourceListForPeak(washington!).map((list) => list.id)).toEqual(
      washington?.listIds,
    );
    expect(getSourceListForPeak(alpha)).toEqual([]);
  });

  it("projects each peak's activity onto its summit objective", () => {
    expect(getObjective("camelback-mountain")?.activity).toBe("hike");
    expect(getObjective("k2")?.activity).toBe("peak-bagging");
    expect(getObjective("mount-mansfield")?.activity).toBe("peak-bagging");
  });

  it("keeps every peak's denormalised listIds consistent with list membership", () => {
    for (const peak of ALL_PEAKS) {
      expect(getSourceListForPeak(peak).map((list) => list.id), peak.slug).toEqual(
        peak.listIds ?? [],
      );
    }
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

  it("publishes the sourced Tensleep place and route list without a peak projection", () => {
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
    const catalogue = buildCatalogue([alpha], [], [crag]);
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

  it("drops missing memberships, dedupes repeats and keeps order", () => {
    const catalogue = buildCatalogue(
      [alpha, beta],
      [seed(["beta", "missing", "beta", "", "alpha"])],
    );
    const list = catalogue.lists[0];
    expect(list.objectiveSlugs).toEqual(["beta", "alpha"]);
    expect(list.objectives.map((objective) => objective.slug)).toEqual([
      "beta",
      "alpha",
    ]);
    expect(list.peaks.map((peak) => peak.slug)).toEqual(["beta", "alpha"]);
  });

  it("handles an empty list without a broken row", () => {
    const catalogue = buildCatalogue(
      [alpha],
      [seed([], { id: "empty", slug: "empty" })],
    );
    expect(catalogue.lists[0].objectiveSlugs).toEqual([]);
    expect(catalogue.lists[0].objectives).toEqual([]);
    expect(catalogue.lists[0].peaks).toEqual([]);
    expect(catalogue.lists[0].id).toBe("empty");
  });

  it("builds an independent catalogue from an arbitrary peak set", () => {
    const one = buildCatalogue([alpha]);
    expect(one.places).toHaveLength(1);
    expect(one.objectives).toHaveLength(1);
    expect(one.lists).toEqual([]);
    expect(peakPlaces()).toHaveLength(PEAKS.length);
  });
});
