import type { Peak } from "../types/geography";

/**
 * The Seven Summits, in both definitions that matter.
 *
 * The Bass edition uses Kosciuszko for the Australian continent; the Messner
 * edition uses Puncak Jaya (Carstensz Pyramid). Six summits are shared. Terrane
 * publishes both lists rather than silently choosing one definition.
 * Coordinates, heights and the island-continent distinction follow the
 * Wikipedia Seven Summits table; the publisher is the challenge, not a club.
 */
export const SEVEN_SUMMITS_PEAKS: Peak[] = [
  {
    slug: "mount-everest",
    name: "Mount Everest",
    elevationM: 8849,
    elevationFt: 29032,
    prominenceM: 8849,
    prominenceFt: 29032,
    location: "Nepal / China",
    range: "Himalayas",
    lat: 27.9881,
    lon: 86.925,
    isHighpoint: true,
    sourceUrl: "https://en.wikipedia.org/wiki/Mount_Everest",
    elevationSourceUrl: "https://en.wikipedia.org/wiki/Seven_Summits",
  },
  {
    slug: "aconcagua",
    name: "Aconcagua",
    elevationM: 6961,
    elevationFt: 22838,
    prominenceM: 6961,
    prominenceFt: 22838,
    location: "Argentina",
    range: "Andes",
    lat: -32.6531,
    lon: -70.0117,
    isHighpoint: true,
    sourceUrl: "https://en.wikipedia.org/wiki/Aconcagua",
    elevationSourceUrl: "https://en.wikipedia.org/wiki/Seven_Summits",
  },
  {
    slug: "denali",
    name: "Denali",
    elevationM: 6194,
    elevationFt: 20322,
    prominenceM: 6144,
    prominenceFt: 20156,
    location: "Alaska, United States",
    range: "Alaska Range",
    lat: 63.0692,
    lon: -151.0064,
    isHighpoint: true,
    sourceUrl: "https://en.wikipedia.org/wiki/Denali",
    elevationSourceUrl: "https://en.wikipedia.org/wiki/Seven_Summits",
  },
  {
    slug: "kilimanjaro",
    name: "Kilimanjaro",
    elevationM: 5895,
    elevationFt: 19341,
    prominenceM: 5885,
    prominenceFt: 19308,
    location: "Tanzania",
    range: "Kilimanjaro",
    lat: -3.0667,
    lon: 37.3592,
    isHighpoint: true,
    sourceUrl: "https://en.wikipedia.org/wiki/Mount_Kilimanjaro",
    elevationSourceUrl: "https://en.wikipedia.org/wiki/Seven_Summits",
  },
  {
    slug: "mount-elbrus",
    name: "Mount Elbrus",
    elevationM: 5642,
    elevationFt: 18510,
    prominenceM: 4741,
    prominenceFt: 15554,
    location: "Russia",
    range: "Caucasus",
    lat: 43.35254,
    lon: 42.437875,
    isHighpoint: true,
    sourceUrl: "https://en.wikipedia.org/wiki/Mount_Elbrus",
    elevationSourceUrl: "https://en.wikipedia.org/wiki/Seven_Summits",
  },
  {
    slug: "vinson-massif",
    name: "Vinson Massif",
    elevationM: 4892,
    elevationFt: 16050,
    prominenceM: 4892,
    prominenceFt: 16050,
    location: "Antarctica",
    range: "Sentinel Range",
    lat: -78.5256,
    lon: -85.6172,
    isHighpoint: true,
    sourceUrl: "https://en.wikipedia.org/wiki/Vinson_Massif",
    elevationSourceUrl: "https://en.wikipedia.org/wiki/Seven_Summits",
  },
  {
    slug: "puncak-jaya",
    name: "Puncak Jaya",
    elevationM: 4884,
    elevationFt: 16024,
    prominenceM: 4884,
    prominenceFt: 16024,
    location: "Indonesia",
    range: "Sudirman Range",
    lat: -4.08,
    lon: 137.18,
    isHighpoint: true,
    sourceUrl: "https://en.wikipedia.org/wiki/Puncak_Jaya",
    elevationSourceUrl: "https://en.wikipedia.org/wiki/Seven_Summits",
  },
  {
    slug: "mount-kosciuszko",
    name: "Mount Kosciuszko",
    elevationM: 2228,
    elevationFt: 7310,
    prominenceM: 2228,
    prominenceFt: 7310,
    location: "Australia",
    range: "Snowy Mountains",
    lat: -36.4558,
    lon: 148.2635,
    isHighpoint: true,
    sourceUrl: "https://en.wikipedia.org/wiki/Mount_Kosciuszko",
    elevationSourceUrl: "https://en.wikipedia.org/wiki/Seven_Summits",
  },
];

const BY_SLUG = new Map(SEVEN_SUMMITS_PEAKS.map((peak) => [peak.slug, peak]));

function sevenList(id: string, slugs: string[]): Peak[] {
  return slugs
    .map((slug) => BY_SLUG.get(slug))
    .filter((peak): peak is Peak => Boolean(peak))
    .sort((a, b) => b.elevationM - a.elevationM)
    .map((peak, index) => ({
      ...peak,
      rank: index + 1,
      listIds: [id],
      listRanks: { [id]: index + 1 },
    }));
}

export const SEVEN_SUMMITS_BASS_ID = "seven-summits-bass";
export const SEVEN_SUMMITS_MESSNER_ID = "seven-summits-messner";

export const SEVEN_SUMMITS_BASS_PEAKS = sevenList(SEVEN_SUMMITS_BASS_ID, [
  "mount-everest",
  "aconcagua",
  "denali",
  "kilimanjaro",
  "mount-elbrus",
  "vinson-massif",
  "mount-kosciuszko",
]);

export const SEVEN_SUMMITS_MESSNER_PEAKS = sevenList(SEVEN_SUMMITS_MESSNER_ID, [
  "mount-everest",
  "aconcagua",
  "denali",
  "kilimanjaro",
  "mount-elbrus",
  "vinson-massif",
  "puncak-jaya",
]);

const COMMON = {
  publisher: "Seven Summits",
  publisherUrl: "https://en.wikipedia.org/wiki/Seven_Summits",
  sourceUrl: "https://en.wikipedia.org/wiki/Seven_Summits",
  elevationSourceUrl: "https://en.wikipedia.org/wiki/Seven_Summits",
  license: "Wikipedia data CC BY-SA 4.0",
  region: "Seven continents",
  searchTerms: [
    "seven summits",
    "seven continents",
    "continental highpoints",
    "world",
  ],
};

export const SEVEN_SUMMITS_BASS_LIST = {
  ...COMMON,
  id: SEVEN_SUMMITS_BASS_ID,
  slug: "seven-summits-bass",
  title: "Seven Summits (Bass)",
  edition: "Bass edition · Kosciuszko",
  version: "seven-summits-bass-2026",
  description:
    "The seven continental highpoints using the Bass definition, with Kosciuszko as the Australian summit.",
  rules:
    "Summit the highest point on each of the seven continents using the Bass definition: Kosciuszko for Australia. The Messner definition substitutes Puncak Jaya; Terrane publishes both lists rather than hiding the difference.",
  shortName: "7 Summits (Bass)",
  peaks: SEVEN_SUMMITS_BASS_PEAKS,
};

export const SEVEN_SUMMITS_MESSNER_LIST = {
  ...COMMON,
  id: SEVEN_SUMMITS_MESSNER_ID,
  slug: "seven-summits-messner",
  title: "Seven Summits (Messner)",
  edition: "Messner edition · Puncak Jaya",
  version: "seven-summits-messner-2026",
  description:
    "The seven continental highpoints using the Messner definition, with Puncak Jaya (Carstensz Pyramid) as the Australian summit.",
  rules:
    "Summit the highest point on each of the seven continents using the Messner definition: Puncak Jaya for Australia. The Bass definition substitutes Kosciuszko; Terrane publishes both lists rather than hiding the difference.",
  shortName: "7 Summits (Messner)",
  peaks: SEVEN_SUMMITS_MESSNER_PEAKS,
};
