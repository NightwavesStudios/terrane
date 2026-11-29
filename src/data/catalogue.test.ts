import { describe, expect, it } from "vitest";
import type { Peak } from "../types/geography";
import {
  buildCatalogue,
  CATALOGUE,
  getList,
  getListForPeak,
  getObjective,
  getPeak,
  getPlace,
  LISTS,
  PEAKS,
  PLACES,
  type ListSeed,
} from "./catalogue";
import { LIST_SEEDS } from "./lists";
import { PLACE_SEEDS } from "./places";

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

const alpha: Peak = { slug: "alpha", name: "Alpha", elevationM: 1000 };
const beta: Peak = { slug: "beta", name: "Beta", elevationM: 2000 };

function peakPlaces() {
  return CATALOGUE.places.filter((place) => place.kind === "peak");
}

describe("generalised catalogue", () => {
  it("projects every peak to one peak place and one summit objective", () => {
    expect(peakPlaces()).toHaveLength(1475);
    expect(CATALOGUE.objectives).toHaveLength(1475);
    expect(peakPlaces()).toHaveLength(PEAKS.length);
    expect(CATALOGUE.objectives).toHaveLength(PEAKS.length);
    for (const place of peakPlaces()) expect(place.kind).toBe("peak");
    for (const objective of CATALOGUE.objectives) {
      expect(objective.kind).toBe("summit");
      expect(objective.placeSlug).toBe(objective.slug);
      expect(objective.peak).toBeDefined();
    }
  });

  it("keeps every peak slug as the place, objective and peak identity", () => {
    const peakSlugs = PEAKS.map((peak) => peak.slug).sort();
    expect(peakPlaces().map((place) => place.slug).sort()).toEqual(peakSlugs);
    expect(CATALOGUE.objectives.map((objective) => objective.slug).sort()).toEqual(
      peakSlugs,
    );
    expect(getPeak("mount-washington")?.name).toBe("Mount Washington");
    expect(getPlace("mount-washington")?.name).toBe("Mount Washington");
    expect(getObjective("mount-washington")?.name).toBe("Mount Washington");
    expect(getPeak("no-such-peak")).toBeUndefined();
    expect(getPlace("no-such-place")).toBeUndefined();
    expect(getObjective("no-such-objective")).toBeUndefined();
  });

  it("keeps all 23 lists and all 1,764 memberships in seed order", () => {
    expect(CATALOGUE.lists).toHaveLength(23);
    expect(LISTS).toBe(CATALOGUE.lists);

    let memberships = 0;
    for (const seedList of LIST_SEEDS) {
      const list = getList(seedList.slug);
      expect(list, seedList.id).toBeDefined();
      expect(list?.objectiveSlugs).toEqual(
        seedList.peaks.map((peak) => peak.slug),
      );
      expect(list?.peaks.map((peak) => peak.slug)).toEqual(
        seedList.peaks.map((peak) => peak.slug),
      );
      expect(list?.peaks.map((peak) => peak.rank)).toEqual(
        seedList.peaks.map((peak) => peak.rank),
      );
      memberships += list?.peaks.length ?? 0;
    }
    expect(memberships).toBe(1764);
  });

  it("reads peak membership from the lists, not a denormalised peak field", () => {
    const washington = getPeak("mount-washington");
    expect(washington).toBeDefined();
    expect(getListForPeak(washington!)).toEqual(
      LISTS.filter((list) => list.objectiveSlugs.includes("mount-washington")),
    );
    expect(getListForPeak(washington!).map((list) => list.id)).toEqual(
      washington?.listIds,
    );
    expect(getListForPeak(alpha)).toEqual([]);
  });

  it("keeps every peak's denormalised listIds consistent with list membership", () => {
    for (const peak of PEAKS) {
      expect(getListForPeak(peak).map((list) => list.id), peak.slug).toEqual(
        peak.listIds ?? [],
      );
    }
  });

  it("does not invent peak disciplines, licences, verification dates or confidence", () => {
    for (const place of peakPlaces()) expect(place.disciplines).toEqual([]);
    for (const objective of CATALOGUE.objectives) {
      expect(objective.disciplines).toEqual([]);
      for (const source of objective.sources) {
        expect(source.sourceUrl).not.toBe("");
        expect(source.license).toBeUndefined();
        expect(source.verifiedAt).toBeUndefined();
        expect(source.confidence).toBeUndefined();
      }
    }
  });

  it("adds the sourced non-peak places without touching peak identities", () => {
    expect(PLACES).toHaveLength(PLACE_SEEDS.length);
    expect(PLACES).toHaveLength(46);
    expect(PLACES.every((place) => place.kind !== "peak")).toBe(true);
    expect(getPlace("rumney")?.kind).toBe("crag");
    expect(getPeak("rumney")).toBeUndefined();

    const peakSlugs = new Set(PEAKS.map((peak) => peak.slug));
    for (const place of PLACES) {
      expect(peakSlugs.has(place.slug), place.slug).toBe(false);
      expect(place.sources.length, place.slug).toBeGreaterThan(0);
      expect(place.facts?.climbs, place.slug).toBeGreaterThan(0);
      for (const source of place.sources) {
        expect(source.sourceUrl).not.toBe("");
        expect(source.license).toBe("CC0-1.0");
        expect(source.verifiedAt).toBe("2026-11-29");
      }
      if (place.parentSlug) {
        expect(getPlace(place.parentSlug), place.slug).toBeDefined();
      }
    }
  });

  it("drops a non-peak place whose slug collides with a peak", () => {
    const catalogue = buildCatalogue(
      [alpha],
      [],
      [{ ...PLACE_SEEDS[0], slug: "alpha" }],
    );
    expect(catalogue.places.map((place) => place.slug)).toEqual(["alpha"]);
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
