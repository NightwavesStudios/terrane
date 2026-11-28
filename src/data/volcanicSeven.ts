import type { Peak } from "../types/geography";
import { SEVEN_SUMMITS_PEAKS } from "./sevenSummits";
import { SEVEN_SECOND_SUMMITS_PEAKS } from "./sevenSecondSummits";

/**
 * The Volcanic Seven Summits: the highest volcano on each of the seven
 * continents. This is a recognised challenge rather than a club award, so the
 * roster and facts follow the Wikipedia Volcanic Seven Summits table. The
 * three members that already exist in Terrane — Kilimanjaro, Mount Elbrus and
 * Ojos del Salado — keep their existing slugs and records; this list adds
 * four new volcano records and never duplicates an existing summit.
 */
const NEW_PEAKS: Peak[] = [
  {
    slug: "pico-de-orizaba",
    name: "Pico de Orizaba",
    elevationM: 5636,
    elevationFt: 18491,
    prominenceM: 4922,
    prominenceFt: 16148,
    location: "Mexico",
    range: "Trans-Mexican Volcanic Belt",
    lat: 19.03,
    lon: -97.27,
    sourceUrl: "https://en.wikipedia.org/wiki/Pico_de_Orizaba",
    elevationSourceUrl: "https://en.wikipedia.org/wiki/Volcanic_Seven_Summits",
  },
  {
    slug: "damavand",
    name: "Damavand",
    elevationM: 5610,
    elevationFt: 18410,
    prominenceM: 4667,
    prominenceFt: 15312,
    location: "Iran",
    range: "Alborz",
    lat: 35.951,
    lon: 52.109,
    sourceUrl: "https://en.wikipedia.org/wiki/Mount_Damavand",
    elevationSourceUrl: "https://en.wikipedia.org/wiki/Volcanic_Seven_Summits",
  },
  {
    slug: "mount-giluwe",
    name: "Mount Giluwe",
    elevationM: 4367,
    elevationFt: 14327,
    prominenceM: 2507,
    prominenceFt: 8225,
    location: "Papua New Guinea",
    range: "Southern Highlands",
    lat: -6.04333,
    lon: 143.88667,
    sourceUrl: "https://en.wikipedia.org/wiki/Mount_Giluwe",
    elevationSourceUrl: "https://en.wikipedia.org/wiki/Volcanic_Seven_Summits",
  },
  {
    slug: "mount-sidley",
    name: "Mount Sidley",
    elevationM: 4285,
    elevationFt: 14058,
    prominenceM: 2517,
    prominenceFt: 8258,
    location: "Antarctica",
    range: "Executive Committee Range",
    lat: -77.04,
    lon: -126.1,
    sourceUrl: "https://en.wikipedia.org/wiki/Mount_Sidley",
    elevationSourceUrl: "https://en.wikipedia.org/wiki/Volcanic_Seven_Summits",
  },
];

const EXISTING_BY_SLUG = new Map(
  [...SEVEN_SUMMITS_PEAKS, ...SEVEN_SECOND_SUMMITS_PEAKS].map((peak) => [
    peak.slug,
    peak,
  ]),
);

const NEW_BY_SLUG = new Map(NEW_PEAKS.map((peak) => [peak.slug, peak]));

const MEMBER_SLUGS = [
  "ojos-del-salado",
  "kilimanjaro",
  "mount-elbrus",
  "pico-de-orizaba",
  "damavand",
  "mount-giluwe",
  "mount-sidley",
];

export const VOLCANIC_SEVEN_PEAKS: Peak[] = MEMBER_SLUGS.map((slug) => {
  const peak = EXISTING_BY_SLUG.get(slug) ?? NEW_BY_SLUG.get(slug);
  if (!peak) throw new Error(`Missing Volcanic Seven member: ${slug}`);
  return {
    ...peak,
    listIds: ["volcanic-seven"],
    elevationSourceUrl: "https://en.wikipedia.org/wiki/Volcanic_Seven_Summits",
  };
})
  .sort((a, b) => b.elevationM - a.elevationM)
  .map((peak, index) => ({
    ...peak,
    rank: index + 1,
    listRanks: { "volcanic-seven": index + 1 },
  }));

export const VOLCANIC_SEVEN_LIST = {
  id: "volcanic-seven",
  slug: "volcanic-seven",
  title: "Volcanic Seven Summits",
  publisher: "Volcanic Seven Summits",
  publisherUrl: "https://en.wikipedia.org/wiki/Volcanic_Seven_Summits",
  edition: "Seven continents · highest volcano",
  version: "volcanic-seven-2026",
  sourceUrl: "https://en.wikipedia.org/wiki/Volcanic_Seven_Summits",
  elevationSourceUrl: "https://en.wikipedia.org/wiki/Volcanic_Seven_Summits",
  license: "Wikipedia data CC BY-SA 4.0",
  description:
    "The highest volcano on each of the seven continents, from Ojos del Salado to Mount Sidley. The Volcanic Seven is a recognised challenge; Terrane uses the published table and reuses Kilimanjaro, Mount Elbrus and Ojos del Salado where they already exist.",
  rules:
    "Climb the highest volcano on each of the seven continents. The roster follows the Volcanic Seven Summits table: Ojos del Salado, Kilimanjaro, Mount Elbrus, Pico de Orizaba, Damavand, Mount Giluwe and Mount Sidley. Terrane is not the official record.",
  shortName: "Volcanic Seven",
  region: "Seven continents",
  searchTerms: [
    "volcanic seven",
    "volcanoes",
    "seven continents",
    "continental volcanoes",
  ],
  peaks: VOLCANIC_SEVEN_PEAKS,
};
