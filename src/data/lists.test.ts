import { describe, expect, it } from "vitest";
import { ADK46_LIST, ADK46_PEAKS } from "./adk46";
import {
  CALIFORNIA_14ERS_LIST,
  CALIFORNIA_14ERS_PEAKS,
} from "./california14ers";
import { CATSKILL3500_LIST, CATSKILL3500_PEAKS } from "./catskills";
import { CO14ERS_LIST, CO14ERS_PEAKS } from "./co14ers";
import { CORBETTS_LIST, CORBETTS_PEAKS } from "./corbetts";
import { DONALDS_LIST, DONALDS_PEAKS } from "./donalds";
import {
  EIGHT_THOUSANDERS_LIST,
  EIGHT_THOUSANDERS_PEAKS,
} from "./eightThousanders";
import { FURTHS_LIST, FURTHS_PEAKS } from "./furths";
import { GEORGIA_4000_LIST, GEORGIA_4000_PEAKS } from "./georgia4000";
import { GRAHAMS_LIST, GRAHAMS_PEAKS } from "./grahams";
import {
  ALL_LISTS as LISTS,
  ALL_PEAKS as PEAKS,
  buildPeakCatalogue,
  UNPLACEABLE_PEAKS,
  getSourceList as getList,
  getSourceListForPeak as getListForPeak,
  getSourcePeak as getPeak,
} from "./catalogue";
import type { MountainList } from "./lists";
import { MUNROS_LIST, MUNROS_PEAKS } from "./munros";
import { NE67_LIST, NE67_PEAKS } from "./newengland67";
import { NEHH_LIST, NEHH_PEAKS } from "./newengland100";
import { NH48_LIST, NH48_PEAKS } from "./nh48";
import { NE115_LIST, NE115_PEAKS } from "./northeast115";
import {
  SEVEN_SUMMITS_BASS_LIST,
  SEVEN_SUMMITS_BASS_PEAKS,
  SEVEN_SUMMITS_MESSNER_LIST,
  SEVEN_SUMMITS_MESSNER_PEAKS,
} from "./sevenSummits";
import {
  SEVEN_SECOND_SUMMITS_BASS_LIST,
  SEVEN_SECOND_SUMMITS_BASS_PEAKS,
  SEVEN_SECOND_SUMMITS_MESSNER_LIST,
  SEVEN_SECOND_SUMMITS_MESSNER_PEAKS,
} from "./sevenSecondSummits";
import {
  STATE_HIGHPOINTS_LIST,
  STATE_HIGHPOINTS_PEAKS,
} from "./stateHighpoints";
import { UIAA_4000_LIST, UIAA_4000_PEAKS } from "./uiaa4000";
import {
  VOLCANIC_SEVEN_LIST,
  VOLCANIC_SEVEN_PEAKS,
} from "./volcanicSeven";
import { WAINWRIGHTS_LIST, WAINWRIGHTS_PEAKS } from "./wainwrights";
import { WORLD_SUMMIT_PEAKS } from "./worldSummits";

const ACTIVITY_WORLD_PEAKS = WORLD_SUMMIT_PEAKS.filter(
  (peak) => peak.ascent,
).length;

describe("complete list registry", () => {
  it("has all twenty-three complete peak lists plus the Tensleep route list", () => {
    expect(
      LISTS.filter((list) => list.subject === "peak").map((list) => list.id),
    ).toEqual([
      "nh48",
      "co14ers",
      "munros",
      "adk46",
      "catskill3500",
      "newengland67",
      "newengland100",
      "northeast115",
      "georgia4000",
      "seven-summits-bass",
      "seven-summits-messner",
      "california14ers",
      "state-highpoints",
      "uiaa4000",
      "seven-second-summits-bass",
      "seven-second-summits-messner",
      "eight-thousanders",
      "corbetts",
      "donalds",
      "wainwrights",
      "furths",
      "grahams",
      "volcanic-seven",
    ]);
    expect(LISTS.filter((list) => list.subject === "route").map((list) => list.id)).toEqual([
      "tensleep-editorial",
    ]);
    expect(NH48_LIST.peaks).toHaveLength(48);
    expect(CO14ERS_LIST.peaks).toHaveLength(58);
    expect(CO14ERS_PEAKS).toHaveLength(58);
    expect(MUNROS_LIST.peaks).toHaveLength(282);
    expect(MUNROS_PEAKS).toHaveLength(282);
    expect(ADK46_LIST.peaks).toHaveLength(46);
    expect(ADK46_PEAKS).toHaveLength(46);
    expect(CATSKILL3500_LIST.peaks).toHaveLength(33);
    expect(CATSKILL3500_PEAKS).toHaveLength(33);
    expect(NE67_LIST.peaks).toHaveLength(67);
    expect(NEHH_LIST.peaks).toHaveLength(100);
    expect(NE115_LIST.peaks).toHaveLength(115);
    expect(GEORGIA_4000_LIST.peaks).toHaveLength(32);
    expect(SEVEN_SUMMITS_BASS_LIST.peaks).toHaveLength(7);
    expect(SEVEN_SUMMITS_MESSNER_LIST.peaks).toHaveLength(7);
    expect(CALIFORNIA_14ERS_LIST.peaks).toHaveLength(12);
    expect(CALIFORNIA_14ERS_PEAKS).toHaveLength(12);
    expect(STATE_HIGHPOINTS_LIST.peaks).toHaveLength(50);
    expect(STATE_HIGHPOINTS_PEAKS).toHaveLength(50);
    expect(UIAA_4000_LIST.peaks).toHaveLength(82);
    expect(UIAA_4000_PEAKS).toHaveLength(82);
    expect(SEVEN_SECOND_SUMMITS_BASS_LIST.peaks).toHaveLength(7);
    expect(SEVEN_SECOND_SUMMITS_BASS_PEAKS).toHaveLength(7);
    expect(SEVEN_SECOND_SUMMITS_MESSNER_LIST.peaks).toHaveLength(7);
    expect(SEVEN_SECOND_SUMMITS_MESSNER_PEAKS).toHaveLength(7);
    expect(EIGHT_THOUSANDERS_LIST.peaks).toHaveLength(14);
    expect(EIGHT_THOUSANDERS_PEAKS).toHaveLength(14);
    expect(CORBETTS_LIST.peaks).toHaveLength(222);
    expect(CORBETTS_PEAKS).toHaveLength(222);
    expect(DONALDS_LIST.peaks).toHaveLength(89);
    expect(DONALDS_PEAKS).toHaveLength(89);
    expect(WAINWRIGHTS_LIST.peaks).toHaveLength(214);
    expect(WAINWRIGHTS_PEAKS).toHaveLength(214);
    expect(FURTHS_LIST.peaks).toHaveLength(34);
    expect(FURTHS_PEAKS).toHaveLength(34);
    expect(GRAHAMS_LIST.peaks).toHaveLength(231);
    expect(GRAHAMS_PEAKS).toHaveLength(231);
    expect(VOLCANIC_SEVEN_LIST.peaks).toHaveLength(7);
    expect(VOLCANIC_SEVEN_PEAKS).toHaveLength(7);
    expect(PEAKS).toHaveLength(
      1475 + ACTIVITY_WORLD_PEAKS - UNPLACEABLE_PEAKS.length,
    );
    expect(
      LISTS.reduce((total, list) => total + list.peaks.length, 0),
    ).toBe(1764 - UNPLACEABLE_PEAKS.length);
  });

  it("keeps peak identity unique across every entry", () => {
    expect(PEAKS).toHaveLength(
      1475 + ACTIVITY_WORLD_PEAKS - UNPLACEABLE_PEAKS.length,
    );
    expect(new Set(PEAKS.map((peak) => peak.slug)).size).toBe(PEAKS.length);
    expect(getPeak("mount-marcy")?.listIds).toEqual([
      "adk46",
      "northeast115",
      "state-highpoints",
    ]);
    expect(getPeak("slide")?.listIds).toEqual(["catskill3500", "northeast115"]);
    expect(getPeak("mount-wilson-vt")?.listIds).toEqual(["newengland100"]);
  });

  it("merges a peak shared by two lists into one catalogue record", () => {
    const base = NH48_PEAKS[0];
    const listA: MountainList = {
      ...NH48_LIST,
      id: "list-a",
      slug: "list-a",
      peaks: [{ ...base, rank: 1, listIds: ["list-a"] }],
    };
    const listB: MountainList = {
      ...NH48_LIST,
      id: "list-b",
      slug: "list-b",
      peaks: [{ ...base, rank: 7, listIds: ["list-b"] }],
    };

    const catalogue = buildPeakCatalogue([listA, listB]);
    expect(catalogue).toHaveLength(1);
    expect(catalogue[0].listIds).toEqual(["list-a", "list-b"]);
    expect(catalogue[0].listRanks).toEqual({ "list-a": 1, "list-b": 7 });
  });

  it("carries real shared memberships and list-specific ranks", () => {
    const washington = getPeak("mount-washington");
    expect(washington?.listIds).toEqual([
      "nh48",
      "newengland67",
      "newengland100",
      "northeast115",
      "state-highpoints",
    ]);
    expect(washington?.listRanks).toMatchObject({
      nh48: 1,
      newengland67: 1,
      newengland100: 1,
      northeast115: 1,
      "state-highpoints": 18,
    });

    const marcy = getPeak("mount-marcy");
    expect(marcy?.listIds).toEqual([
      "adk46",
      "northeast115",
      "state-highpoints",
    ]);
    expect(marcy?.listRanks?.adk46).toBe(1);
    expect(marcy?.listRanks?.northeast115).toBeGreaterThan(1);
    expect(marcy?.listRanks?.["state-highpoints"]).toBeGreaterThan(1);

    const slide = getPeak("slide");
    expect(slide?.listIds).toEqual(["catskill3500", "northeast115"]);
    expect(slide?.listRanks?.catskill3500).toBe(1);
    expect(slide?.listRanks?.northeast115).toBeGreaterThan(0);

    expect(
      NE67_PEAKS.every((peak) => peak.listIds?.includes("newengland67")),
    ).toBe(true);
    expect(
      NEHH_PEAKS.every((peak) => peak.listIds?.includes("newengland100")),
    ).toBe(true);
    expect(
      NE67_PEAKS.every((peak) =>
        NEHH_PEAKS.some((member) => member.slug === peak.slug),
      ),
    ).toBe(true);
    expect(new Set(NEHH_PEAKS.map((peak) => peak.slug)).size).toBe(100);
  });

  it("builds the Northeast 115 from the three official source lists", () => {
    expect(NE115_PEAKS).toHaveLength(115);
    expect(new Set(NE115_PEAKS.map((peak) => peak.slug)).size).toBe(115);
    expect(
      NE115_PEAKS.filter((peak) => peak.listIds?.includes("newengland67")),
    ).toHaveLength(0);
    expect(NE115_PEAKS.map((peak) => peak.slug)).toEqual(
      expect.arrayContaining([
        ...NE67_PEAKS.map((peak) => peak.slug),
        ...ADK46_PEAKS.map((peak) => peak.slug),
        "slide",
        "hunter",
      ]),
    );
    expect(NE115_PEAKS.some((peak) => peak.slug === "mount-washington")).toBe(
      true,
    );
    expect(NE115_PEAKS.some((peak) => peak.slug === "mount-marcy")).toBe(true);
    expect(NE115_PEAKS.some((peak) => peak.slug === "hunter")).toBe(true);
  });

  it("keeps the Georgia 4,000 challenge complete", () => {
    expect(GEORGIA_4000_PEAKS).toHaveLength(32);
    expect(GEORGIA_4000_PEAKS[0]).toMatchObject({
      slug: "brasstown-bald",
      elevationFt: 4784,
      isHighpoint: true,
    });
    expect(
      GEORGIA_4000_PEAKS.every((peak) => (peak.elevationFt ?? 0) >= 4000),
    ).toBe(true);
    expect(
      GEORGIA_4000_PEAKS.every(
        (peak) =>
          peak.lat !== undefined &&
          peak.lon !== undefined &&
          peak.rank !== undefined &&
          peak.sourceUrl ===
            "https://georgia-atclub.org/for-hikers/georgia-4000/",
      ),
    ).toBe(true);
    expect(getList("georgia4000")?.sourceUrl).toBe(
      "https://georgia-atclub.org/for-hikers/georgia-4000/",
    );
  });

  it("publishes both Seven Summits definitions instead of flattening them", () => {
    expect(SEVEN_SUMMITS_BASS_PEAKS).toHaveLength(7);
    expect(SEVEN_SUMMITS_MESSNER_PEAKS).toHaveLength(7);
    for (const list of [
      SEVEN_SUMMITS_BASS_LIST,
      SEVEN_SUMMITS_MESSNER_LIST,
    ]) {
      expect(list.sourceUrl).toBe(
        "https://en.wikipedia.org/wiki/Seven_Summits",
      );
      expect(list.publisherUrl).toBe(
        "https://en.wikipedia.org/wiki/Seven_Summits",
      );
      expect(list.license).toBe("Wikipedia data CC BY-SA 4.0");
      expect(
        list.peaks.every(
          (peak) => peak.sourceUrl && peak.elevationSourceUrl,
        ),
      ).toBe(true);
    }
    expect(SEVEN_SUMMITS_BASS_PEAKS.map((peak) => peak.slug)).toContain(
      "mount-kosciuszko",
    );
    expect(SEVEN_SUMMITS_BASS_PEAKS.map((peak) => peak.slug)).not.toContain(
      "puncak-jaya",
    );
    expect(SEVEN_SUMMITS_MESSNER_PEAKS.map((peak) => peak.slug)).toContain(
      "puncak-jaya",
    );
    expect(SEVEN_SUMMITS_MESSNER_PEAKS.map((peak) => peak.slug)).not.toContain(
      "mount-kosciuszko",
    );
    expect(
      SEVEN_SUMMITS_BASS_PEAKS.filter((peak) =>
        SEVEN_SUMMITS_MESSNER_PEAKS.some((other) => other.slug === peak.slug),
      ),
    ).toHaveLength(6);
    expect(getPeak("mount-everest")?.listIds).toEqual([
      "seven-summits-bass",
      "seven-summits-messner",
      "eight-thousanders",
    ]);
  });

  it("collapses every Seven Summits continent peak onto one existing record", () => {
    const bassIds = new Set(SEVEN_SUMMITS_BASS_PEAKS.map((peak) => peak.slug));
    const messnerIds = new Set(
      SEVEN_SUMMITS_MESSNER_PEAKS.map((peak) => peak.slug),
    );
    const union = [...new Set([...bassIds, ...messnerIds])];
    const shared = [...bassIds].filter((slug) => messnerIds.has(slug));

    expect(union).toHaveLength(8);
    expect(shared).toHaveLength(6);
    expect(bassIds.has("mount-kosciuszko")).toBe(true);
    expect(bassIds.has("puncak-jaya")).toBe(false);
    expect(messnerIds.has("puncak-jaya")).toBe(true);
    expect(messnerIds.has("mount-kosciuszko")).toBe(false);
    expect(getPeak("mount-everest")?.listIds).toEqual(
      expect.arrayContaining([
        "seven-summits-bass",
        "seven-summits-messner",
        "eight-thousanders",
      ]),
    );
    expect(getPeak("denali")?.listIds).toEqual(
      expect.arrayContaining([
        "seven-summits-bass",
        "seven-summits-messner",
        "state-highpoints",
      ]),
    );

    for (const slug of union) {
      const peak = getPeak(slug);
      expect(peak, `expected a single catalogue record for ${slug}`).toBeDefined();
      expect(peak?.lat).toBeTypeOf("number");
      expect(peak?.lon).toBeTypeOf("number");
      expect(peak?.sourceUrl).toBeTruthy();

      const expectedLists = [
        ...(bassIds.has(slug) ? ["seven-summits-bass"] : []),
        ...(messnerIds.has(slug) ? ["seven-summits-messner"] : []),
      ];
      for (const listId of expectedLists) {
        expect(peak?.listIds).toContain(listId);
        const rank = peak?.listRanks?.[listId];
        expect(rank).toBeGreaterThanOrEqual(1);
        expect(rank).toBeLessThanOrEqual(7);
      }
    }
  });

  it("keeps the California and state-highpoint membership sourced and shared", () => {
    expect(CALIFORNIA_14ERS_PEAKS).toHaveLength(12);
    expect(CALIFORNIA_14ERS_PEAKS[0]).toMatchObject({
      slug: "mount-whitney",
      name: "Mount Whitney",
      rank: 1,
    });
    expect(
      CALIFORNIA_14ERS_PEAKS.every(
        (peak) =>
          peak.elevationM >= 4267.2 &&
          (peak.prominenceM ?? 0) >= 91.44 &&
          Boolean(peak.sourceUrl),
      ),
    ).toBe(true);
    expect(STATE_HIGHPOINTS_PEAKS).toHaveLength(50);
    expect(STATE_HIGHPOINTS_PEAKS.map((peak) => peak.slug)).toEqual(
      expect.arrayContaining([
        "denali",
        "mount-whitney",
        "mount-rainier",
        "ebright-azimuth",
        "panorama-point",
        "mount-marcy",
        "mount-washington",
        "katahdin-baxter",
        "mount-mansfield",
        "brasstown-bald",
      ]),
    );
    expect(
      STATE_HIGHPOINTS_PEAKS.every(
        (peak) => peak.lat !== undefined && peak.lon !== undefined,
      ),
    ).toBe(true);

    const whitney = getPeak("mount-whitney");
    expect(whitney?.listIds).toEqual(["california14ers", "state-highpoints"]);
    expect(whitney?.listRanks).toEqual({
      california14ers: 1,
      "state-highpoints": 2,
    });
    expect(getPeak("mount-elbert")?.listIds).toContain("state-highpoints");
    expect(getPeak("mount-washington")?.listIds).toContain("state-highpoints");
  });

  it("keeps the UIAA 82 and both Seven Second Summits definitions", () => {
    expect(UIAA_4000_PEAKS).toHaveLength(82);
    expect(new Set(UIAA_4000_PEAKS.map((peak) => peak.slug)).size).toBe(82);
    expect(UIAA_4000_PEAKS[0]).toMatchObject({
      slug: "mont-blanc",
      rank: 1,
    });
    expect(
      UIAA_4000_PEAKS.every(
        (peak) =>
          peak.elevationM >= 4000 &&
          peak.prominenceM !== undefined &&
          peak.sourceUrl &&
          peak.range,
      ),
    ).toBe(true);

    expect(SEVEN_SECOND_SUMMITS_BASS_PEAKS).toHaveLength(7);
    expect(SEVEN_SECOND_SUMMITS_MESSNER_PEAKS).toHaveLength(7);
    expect(SEVEN_SECOND_SUMMITS_BASS_PEAKS.map((peak) => peak.slug)).toContain(
      "mount-townsend",
    );
    expect(
      SEVEN_SECOND_SUMMITS_MESSNER_PEAKS.map((peak) => peak.slug),
    ).toContain("sumantri");
    expect(
      SEVEN_SECOND_SUMMITS_BASS_PEAKS.filter((peak) =>
        SEVEN_SECOND_SUMMITS_MESSNER_PEAKS.some(
          (other) => other.slug === peak.slug,
        ),
      ),
    ).toHaveLength(6);
    expect(
      SEVEN_SECOND_SUMMITS_BASS_PEAKS.every(
        (peak) => peak.lat !== undefined && peak.lon !== undefined,
      ),
    ).toBe(true);
  });

  it("keeps the fourteen eight-thousanders complete and shared", () => {
    expect(EIGHT_THOUSANDERS_PEAKS).toHaveLength(14);
    expect(EIGHT_THOUSANDERS_PEAKS[0]).toMatchObject({
      slug: "mount-everest",
      elevationM: 8849,
      rank: 1,
    });
    expect(
      EIGHT_THOUSANDERS_PEAKS.every(
        (peak) =>
          peak.elevationM >= 8000 &&
          peak.prominenceM !== undefined &&
          peak.lat !== undefined &&
          peak.lon !== undefined &&
          Boolean(peak.sourceUrl),
      ),
    ).toBe(true);
    expect(getPeak("k2")?.listIds).toContain("eight-thousanders");
    expect(getPeak("mount-everest")?.listIds).toContain("eight-thousanders");
  });

  it("keeps Corbetts and Donalds complete and merges their seven shared hills", () => {
    expect(CORBETTS_PEAKS).toHaveLength(222);
    expect(DONALDS_PEAKS).toHaveLength(89);
    expect(new Set(CORBETTS_PEAKS.map((peak) => peak.slug)).size).toBe(222);
    expect(new Set(DONALDS_PEAKS.map((peak) => peak.slug)).size).toBe(89);

    const shared = CORBETTS_PEAKS.filter((peak) =>
      DONALDS_PEAKS.some((other) => other.slug === peak.slug),
    );
    expect(shared.map((peak) => peak.slug).sort()).toEqual([
      "broad-law",
      "cairnsmore-of-carsphairn",
      "corserine",
      "hart-fell",
      "merrick",
      "shalloch-on-minnoch",
      "white-coomb",
    ]);

    for (const peak of shared) {
      const record = getPeak(peak.slug);
      expect(record, `expected one record for ${peak.slug}`).toBeDefined();
      expect(record?.listIds).toEqual(
        expect.arrayContaining(["corbetts", "donalds"]),
      );
      expect(record?.listRanks?.corbetts).toBeGreaterThanOrEqual(1);
      expect(record?.listRanks?.donalds).toBeGreaterThanOrEqual(1);
    }

    for (const peak of [...CORBETTS_PEAKS, ...DONALDS_PEAKS]) {
      expect(peak.lat).toBeTypeOf("number");
      expect(peak.lon).toBeTypeOf("number");
      expect(peak.sourceUrl).toContain("hill-bagging.co.uk");
      expect(peak.elevationSourceUrl).toContain("dobih/downloads");
      expect(peak.rank).toBeGreaterThanOrEqual(1);
    }
    expect(CORBETTS_PEAKS[0]).toMatchObject({
      slug: "beinn-a-chlaidheimh",
      rank: 1,
    });
    expect(DONALDS_PEAKS[0]).toMatchObject({ slug: "merrick", rank: 1 });

    // Same-name different hills must not collapse into one record.
    expect(getPeak("carn-dearg")?.listIds).toEqual(["munros"]);
    expect(getPeak("carn-dearg-09b-637")?.listIds).toEqual(["corbetts"]);
    expect(getPeak("carn-dearg-09c")?.listIds).toEqual(["corbetts"]);

    // Existing records keep their identities, memberships and ranks.
    expect(getPeak("ben-nevis-beinn-nibheis")?.listIds).toEqual(["munros"]);
    expect(getPeak("ben-nevis-beinn-nibheis")?.listRanks?.munros).toBe(1);
    expect(getPeak("mont-blanc")?.listIds).toEqual(["uiaa4000"]);
    expect(getPeak("mont-blanc")?.listRanks?.uiaa4000).toBe(1);
    expect(getPeak("scafell-pike")?.listRanks?.wainwrights).toBe(1);
  });

  it("keeps the 214 Wainwrights complete, sourced and mapped", () => {
    expect(WAINWRIGHTS_PEAKS).toHaveLength(214);
    expect(new Set(WAINWRIGHTS_PEAKS.map((peak) => peak.slug)).size).toBe(214);
    expect(
      WAINWRIGHTS_PEAKS.every(
        (peak) =>
          peak.lat !== undefined &&
          peak.lon !== undefined &&
          peak.elevationM >= 290 &&
          Boolean(peak.range) &&
          Boolean(peak.sourceUrl) &&
          Boolean(peak.elevationSourceUrl),
      ),
    ).toBe(true);
    expect(WAINWRIGHTS_PEAKS[0]).toMatchObject({
      slug: "scafell-pike",
      name: "Scafell Pike",
      elevationM: 978.07,
      rank: 1,
    });
    expect(getPeak("scafell-pike")?.listIds).toEqual([
      "wainwrights",
      "furths",
    ]);
    expect(getPeak("scafell-pike")?.listRanks?.wainwrights).toBe(1);
  });

  it("keeps the Volcanic Seven complete and shares its existing summits", () => {
    expect(VOLCANIC_SEVEN_PEAKS.map((peak) => peak.slug)).toEqual([
      "ojos-del-salado",
      "kilimanjaro",
      "mount-elbrus",
      "pico-de-orizaba",
      "damavand",
      "mount-giluwe",
      "mount-sidley",
    ]);
    expect(VOLCANIC_SEVEN_PEAKS.map((peak) => peak.rank)).toEqual([
      1, 2, 3, 4, 5, 6, 7,
    ]);
    expect(VOLCANIC_SEVEN_PEAKS.every((peak) => peak.sourceUrl)).toBe(true);
    expect(VOLCANIC_SEVEN_PEAKS.every((peak) => peak.lat !== undefined)).toBe(
      true,
    );
    expect(VOLCANIC_SEVEN_PEAKS.every((peak) => peak.lon !== undefined)).toBe(
      true,
    );
    expect(VOLCANIC_SEVEN_LIST.sourceUrl).toBe(
      "https://en.wikipedia.org/wiki/Volcanic_Seven_Summits",
    );

    expect(getPeak("kilimanjaro")?.listIds).toEqual([
      "seven-summits-bass",
      "seven-summits-messner",
      "volcanic-seven",
    ]);
    expect(getPeak("mount-elbrus")?.listIds).toEqual([
      "seven-summits-bass",
      "seven-summits-messner",
      "volcanic-seven",
    ]);
    expect(getPeak("ojos-del-salado")?.listIds).toEqual([
      "seven-second-summits-bass",
      "seven-second-summits-messner",
      "volcanic-seven",
    ]);
    for (const slug of [
      "pico-de-orizaba",
      "damavand",
      "mount-giluwe",
      "mount-sidley",
    ]) {
      expect(getPeak(slug)?.listIds).toEqual(["volcanic-seven"]);
      expect(getPeak(slug)?.listRanks?.["volcanic-seven"]).toBeGreaterThan(0);
    }
  });

  it("keeps the 34 Furths and 231 Grahams complete and shared", () => {
    expect(FURTHS_LIST.sourceUrl).toContain("dobih/downloads");
    expect(GRAHAMS_LIST.sourceUrl).toContain("dobih/downloads");
    expect(FURTHS_PEAKS).toHaveLength(34);
    expect(GRAHAMS_PEAKS).toHaveLength(231);
    expect(FURTHS_PEAKS[0]).toMatchObject({
      slug: "snowdon-yr-wyddfa",
      name: "Snowdon - Yr Wyddfa",
      elevationM: 1085,
      rank: 1,
    });
    expect(GRAHAMS_PEAKS[0]).toMatchObject({
      slug: "beinn-talaidh",
      elevationM: 761.6,
      rank: 1,
    });

    const sharedFurths = FURTHS_PEAKS.filter((peak) =>
      WAINWRIGHTS_PEAKS.some((other) => other.slug === peak.slug),
    );
    expect(sharedFurths.map((peak) => peak.name).sort()).toEqual([
      "Helvellyn",
      "Scafell",
      "Scafell Pike",
      "Skiddaw",
    ]);
    for (const peak of sharedFurths) {
      const record = getPeak(peak.slug);
      expect(record?.listIds).toEqual(
        expect.arrayContaining(["wainwrights", "furths"]),
      );
      expect(record?.listRanks?.wainwrights).toBeGreaterThanOrEqual(1);
      expect(record?.listRanks?.furths).toBeGreaterThanOrEqual(1);
    }
    expect(getPeak("snowdon-yr-wyddfa")?.listIds).toEqual(["furths"]);
    expect(getPeak("snowdon-yr-wyddfa")?.listRanks?.furths).toBe(1);

    const sharedGrahams = GRAHAMS_PEAKS.filter((peak) =>
      DONALDS_PEAKS.some((other) => other.slug === peak.slug),
    );
    expect(sharedGrahams).toHaveLength(23);
    for (const peak of sharedGrahams) {
      const record = getPeak(peak.slug);
      expect(record?.listIds).toEqual(
        expect.arrayContaining(["donalds", "grahams"]),
      );
      expect(record?.listRanks?.donalds).toBeGreaterThanOrEqual(1);
      expect(record?.listRanks?.grahams).toBeGreaterThanOrEqual(1);
    }
    expect(getPeak("ben-cleuch")?.listIds).toEqual(["donalds", "grahams"]);
    expect(getPeak("ben-cleuch")?.listRanks?.donalds).toBeGreaterThanOrEqual(1);
    expect(getPeak("ben-cleuch")?.listRanks?.grahams).toBeGreaterThanOrEqual(1);

    for (const peak of [...FURTHS_PEAKS, ...GRAHAMS_PEAKS]) {
      expect(peak.lat).toBeTypeOf("number");
      expect(peak.lon).toBeTypeOf("number");
      expect(peak.sourceUrl).toContain("hill-bagging.co.uk");
      expect(peak.elevationSourceUrl).toContain("dobih/downloads");
      expect(peak.rank).toBeGreaterThanOrEqual(1);
    }
  });

  it("exposes list membership and exact elevations", () => {
    const elbert = getPeak("mount-elbert");
    const washington = getPeak("mount-washington");
    expect(elbert?.elevationFt).toBe(14437.6);
    expect(washington?.elevationFt).toBe(6288);
    expect(elbert && getListForPeak(elbert).map((list) => list.id)).toEqual([
      "co14ers",
      "state-highpoints",
    ]);
    expect(
      washington && getListForPeak(washington).map((list) => list.id),
    ).toEqual([
      "nh48",
      "newengland67",
      "newengland100",
      "northeast115",
      "state-highpoints",
    ]);
    expect(getList("co14ers")?.title).toBe("Colorado 14ers");
    expect(getList("munros")?.title).toBe("Munros");
    expect(getList("adk46")?.title).toBe("Adirondack 46");
    expect(getList("catskills")?.title).toBe("Catskill 3500");
    expect(getList("newengland67")?.title).toBe("New England 67");
    expect(getList("newengland100")?.title).toBe("New England Hundred Highest");
    expect(getList("northeast115")?.title).toBe("Northeast 115");
    expect(getList("georgia4000")?.title).toBe("Georgia 4,000 Footers");
    expect(getList("seven-summits-bass")?.title).toBe("Seven Summits (Bass)");
    expect(getList("seven-summits-messner")?.title).toBe(
      "Seven Summits (Messner)",
    );
    expect(getList("california14ers")?.title).toBe("California 14ers");
    expect(getList("state-highpoints")?.title).toBe(
      "50 U.S. State Highpoints",
    );
    expect(getList("uiaa4000")?.title).toBe("UIAA Alpine 4000ers");
    expect(getList("seven-second-summits-bass")?.title).toBe(
      "Seven Second Summits (Bass)",
    );
    expect(getList("seven-second-summits-messner")?.title).toBe(
      "Seven Second Summits (Messner)",
    );
    expect(getList("eight-thousanders")?.title).toBe("Eight-thousanders");
    expect(getList("corbetts")?.title).toBe("Corbetts");
    expect(getList("donalds")?.title).toBe("Donalds");
    expect(getList("wainwrights")?.title).toBe("Wainwrights");
    expect(getList("furths")?.title).toBe("Furths");
    expect(getList("grahams")?.title).toBe("Grahams");
    expect(getList("volcanic-seven")?.title).toBe("Volcanic Seven Summits");
    expect(getList("corbetts")?.publisher).toBe(
      "Scottish Mountaineering Club",
    );
    expect(getList("donalds")?.publisher).toBe(
      "Scottish Mountaineering Club",
    );
    expect(getList("wainwrights")?.publisher).toContain(
      "Wainwright's Pictorial Guide",
    );
    expect(getList("furths")?.publisher).toBe("Scottish Mountaineering Club");
    expect(getList("grahams")?.publisher).toBe("Scottish Mountaineering Club");
    expect(getList("furths")?.license).toBe("DoBIH data CC BY 4.0");
    expect(getList("grahams")?.license).toBe("DoBIH data CC BY 4.0");
    expect(getList("volcanic-seven")?.license).toBe(
      "Wikipedia data CC BY-SA 4.0",
    );
    expect(getList("missing")).toBeUndefined();
  });

  it("asserts a publisher source for every complete list", () => {
    for (const list of LISTS) {
      expect(list.sourceUrl, list.id).toMatch(/^https:\/\//);
      expect(list.publisherUrl, list.id).toMatch(/^https:\/\//);
    }
  });

  it("keeps every list membership unique and resolvable in the catalogue", () => {
    expect(LISTS).toHaveLength(24);
    expect(new Set(LISTS.map((list) => list.id)).size).toBe(LISTS.length);
    expect(new Set(LISTS.map((list) => list.slug)).size).toBe(LISTS.length);

    for (const list of LISTS) {
      const slugs = list.objectives.map((objective) => objective.slug);
      expect(new Set(slugs).size, list.id).toBe(list.objectives.length);

      if (list.subject === "route") {
        expect(list.peaks).toEqual([]);
        for (const entry of list.objectives) {
          expect(getPeak(entry.slug), `${list.id}:${entry.slug}`).toBeUndefined();
        }
        continue;
      }

      for (const entry of list.peaks) {
        const record = getPeak(entry.slug);
        expect(record, `${list.id}:${entry.slug}`).toBeDefined();
        expect(record?.listIds, `${list.id}:${entry.slug}`).toContain(list.id);
        if (entry.rank !== undefined) {
          expect(record?.listRanks?.[list.id], `${list.id}:${entry.slug}`).toBe(
            entry.rank,
          );
        }
      }
    }
  });

  it("states the Colorado 58/53/54 rule rather than flattening it", () => {
    expect(CO14ERS_LIST.rules).toContain("58 named");
    expect(CO14ERS_LIST.rules).toContain("53");
    expect(CO14ERS_LIST.rules).toContain("54");
    expect(CO14ERS_LIST.publisher).toBe("14ers.com");
  });

  it("keeps the Munro membership complete and the data licence visible", () => {
    const munros = getList("munros");
    expect(munros?.publisher).toBe("Scottish Mountaineering Club");
    expect(munros?.license).toBe("DoBIH data CC BY 4.0");
    expect(
      MUNROS_PEAKS.every(
        (peak) =>
          peak.sourceUrl && peak.lat !== undefined && peak.lon !== undefined,
      ),
    ).toBe(true);
  });
});
