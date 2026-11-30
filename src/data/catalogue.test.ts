import { describe, expect, it } from "vitest";
import type { Peak } from "../types/geography";
import type { Place } from "../types/catalogue";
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
  type ListSeed,
} from "./catalogue";
import { LIST_SEEDS } from "./lists";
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
    expect(peakPlaces()).toHaveLength(1475);
    expect(summitObjectives).toHaveLength(1475);
    expect(peakPlaces()).toHaveLength(PEAKS.length);
    expect(summitObjectives).toHaveLength(PEAKS.length);
    for (const place of peakPlaces()) expect(place.kind).toBe("peak");
    for (const objective of summitObjectives) {
      expect(objective.placeSlug).toBe(objective.slug);
      expect(objective.peak).toBeDefined();
    }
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
    expect(getPeak("mount-washington")?.name).toBe("Mount Washington");
    expect(getPlace("mount-washington")?.name).toBe("Mount Washington");
    expect(getObjective("mount-washington")?.name).toBe("Mount Washington");
    expect(getPeak("no-such-peak")).toBeUndefined();
    expect(getPlace("no-such-place")).toBeUndefined();
    expect(getObjective("no-such-objective")).toBeUndefined();
  });

  it("keeps all 23 peak lists and adds the Tensleep route list", () => {
    expect(CATALOGUE.lists).toHaveLength(24);
    expect(LISTS).toBe(CATALOGUE.lists);
    expect(LISTS.filter((list) => list.subject === "peak")).toHaveLength(23);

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

    const tensleep = getList(TENSLEEP_LIST.slug);
    expect(tensleep).toMatchObject({
      subject: "route",
      objectiveSlugs: TENSLEEP_LIST.objectiveSlugs,
    });
    expect(tensleep?.objectives).toHaveLength(12);
    expect(tensleep?.peaks).toEqual([]);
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
    for (const objective of CATALOGUE.objectives.filter(
      (item) => item.kind === "summit",
    )) {
      expect(objective.disciplines).toEqual([]);
      for (const source of objective.sources) {
        expect(source.sourceUrl).not.toBe("");
        expect(source.license).toBeUndefined();
        expect(source.verifiedAt).toBeUndefined();
        expect(source.confidence).toBeUndefined();
      }
    }
  });

  it("publishes community OSM places without shadowing a peak", () => {
    const community = CATALOGUE.places.filter(
      (place) => place.coverage === "community",
    );
    const peakSlugs = new Set(PEAKS.map((peak) => peak.slug));
    expect(community.length).toBeGreaterThan(700);
    for (const place of community) {
      expect(peakSlugs.has(place.slug), place.slug).toBe(false);
      expect(place.sources[0].license, place.slug).toBe("ODbL 1.0");
      expect(getPlace(place.slug)?.name, place.slug).toBe(place.name);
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
