import type { Peak } from "../types/geography";

/**
 * The Seven Second Summits challenge in both continent definitions.
 *
 * The Bass edition uses Mount Townsend for the Australian continent and the
 * Messner edition uses Sumantri; the other six summits are shared. The
 * Wikipedia table is the roster and fact source, including the caveat that
 * New Guinea heights are less well established than the rest of the list.
 */
export const SEVEN_SECOND_SUMMITS_PEAKS: Peak[] = [
  {
  slug: "k2",
  name: "K2",
  elevationM: 8611,
  elevationFt: 28251.3,
  prominenceM: 4017,
  prominenceFt: 13179.1,
  location: "Pakistan / China",
  range: "Karakoram",
  lat: 35.8825,
  lon: 76.51333333,
  sourceUrl: "https://en.wikipedia.org/wiki/K2",
  elevationSourceUrl: "https://en.wikipedia.org/wiki/Seven_Second_Summits",
  },
  {
  slug: "ojos-del-salado",
  name: "Ojos del Salado",
  elevationM: 6893,
  elevationFt: 22614.8,
  prominenceM: 3688,
  prominenceFt: 12099.7,
  location: "Argentina / Chile",
  range: "Andes",
  lat: -27.10972222,
  lon: -68.54138889,
  sourceUrl: "https://en.wikipedia.org/wiki/Ojos_del_Salado",
  elevationSourceUrl: "https://en.wikipedia.org/wiki/Seven_Second_Summits",
  },
  {
  slug: "mount-logan",
  name: "Mount Logan",
  elevationM: 5959,
  elevationFt: 19550.5,
  prominenceM: 5250,
  prominenceFt: 17224.4,
  location: "Canada",
  range: "Saint Elias Mountains",
  lat: 60.56722222,
  lon: -140.40527778,
  sourceUrl: "https://en.wikipedia.org/wiki/Mount_Logan",
  elevationSourceUrl: "https://en.wikipedia.org/wiki/Seven_Second_Summits",
  },
  {
  slug: "dykh-tau",
  name: "Dykh-Tau",
  elevationM: 5205,
  elevationFt: 17076.8,
  prominenceM: 2002,
  prominenceFt: 6568.2,
  location: "Russia",
  range: "Caucasus",
  lat: 43.05,
  lon: 43.13333333,
  sourceUrl: "https://en.wikipedia.org/wiki/Dykh-Tau",
  elevationSourceUrl: "https://en.wikipedia.org/wiki/Seven_Second_Summits",
  },
  {
  slug: "mount-kenya",
  name: "Mount Kenya",
  elevationM: 5199,
  elevationFt: 17057.1,
  prominenceM: 3825,
  prominenceFt: 12549.2,
  location: "Kenya",
  range: "Mount Kenya",
  lat: -0.15083333,
  lon: 37.3075,
  sourceUrl: "https://en.wikipedia.org/wiki/Mount_Kenya",
  elevationSourceUrl: "https://en.wikipedia.org/wiki/Seven_Second_Summits",
  },
  {
  slug: "mount-tyree",
  name: "Mount Tyree",
  elevationM: 4852,
  elevationFt: 15918.6,
  prominenceM: 1152,
  prominenceFt: 3779.5,
  location: "Antarctica",
  range: "Sentinel Range",
  lat: -78.41166667,
  lon: -85.86194444,
  sourceUrl: "https://en.wikipedia.org/wiki/Mount_Tyree",
  elevationSourceUrl: "https://en.wikipedia.org/wiki/Seven_Second_Summits",
  },
  {
  slug: "sumantri",
  name: "Sumantri",
  elevationM: 4870,
  elevationFt: 15977.7,
  prominenceM: 2760,
  prominenceFt: 9055.1,
  location: "Indonesia",
  range: "Jayawijaya Mountains",
  lat: -4.06194444,
  lon: 137.185,
  sourceUrl: "https://en.wikipedia.org/wiki/Sumantri",
  elevationSourceUrl: "https://en.wikipedia.org/wiki/Seven_Second_Summits",
  },
  {
  slug: "mount-townsend",
  name: "Mount Townsend",
  elevationM: 2209,
  elevationFt: 7247.4,
  prominenceM: 189,
  prominenceFt: 620.1,
  location: "Australia",
  range: "Snowy Mountains",
  lat: -36.4225,
  lon: 148.25888889,
  sourceUrl: "https://en.wikipedia.org/wiki/Mount_Townsend_(Snowy_Mountains)",
  elevationSourceUrl: "https://en.wikipedia.org/wiki/Seven_Second_Summits",
  },
];

const BY_SLUG = new Map(SEVEN_SECOND_SUMMITS_PEAKS.map((peak) => [peak.slug, peak]));

function secondList(id: string, slugs: string[]): Peak[] {
  return slugs
    .map((slug) => BY_SLUG.get(slug))
    .filter((peak): peak is Peak => Boolean(peak))
    .map((peak, index) => ({
      ...peak,
      rank: index + 1,
      listIds: [id],
      listRanks: { [id]: index + 1 },
    }));
}

export const SEVEN_SECOND_SUMMITS_BASS_ID = "seven-second-summits-bass";
export const SEVEN_SECOND_SUMMITS_MESSNER_ID = "seven-second-summits-messner";

export const SEVEN_SECOND_SUMMITS_BASS_PEAKS = secondList(SEVEN_SECOND_SUMMITS_BASS_ID, [
  "k2",
  "ojos-del-salado",
  "mount-logan",
  "dykh-tau",
  "mount-kenya",
  "mount-tyree",
  "mount-townsend",
]);

export const SEVEN_SECOND_SUMMITS_MESSNER_PEAKS = secondList(SEVEN_SECOND_SUMMITS_MESSNER_ID, [
  "k2",
  "ojos-del-salado",
  "mount-logan",
  "dykh-tau",
  "mount-kenya",
  "mount-tyree",
  "sumantri",
]);

export const SEVEN_SECOND_SUMMITS_BASS_LIST = {
  id: "seven-second-summits-bass",
  slug: "seven-second-summits-bass",
  title: "Seven Second Summits (Bass)",
  publisher: "Seven Second Summits challenge",
  publisherUrl: "https://en.wikipedia.org/wiki/Seven_Second_Summits",
  edition: "Bass continent definition",
  version: "seven-second-2026-11",
  sourceUrl: "https://en.wikipedia.org/wiki/Seven_Second_Summits",
  elevationSourceUrl: "https://en.wikipedia.org/wiki/Seven_Second_Summits",
  license: "Membership, elevations, prominence and coordinates: Wikipedia Seven Second Summits table (CC BY-SA 4.0).",
  description: "The second-highest summit on each of the seven continents, published under both the Bass and Messner continent definitions.",
  rules: "Climb the second-highest summit on every continent. The Bass edition uses Mount Townsend for the Australian continent; the Messner edition uses Sumantri. The other six summits are shared, and the difference is stated rather than flattened.",
  shortName: "7 Second (Bass)",
  region: "Seven continents",
  searchTerms: [
    "seven second summits",
    "second seven summits",
    "continents",
  ],
  peaks: SEVEN_SECOND_SUMMITS_BASS_PEAKS,
};

export const SEVEN_SECOND_SUMMITS_MESSNER_LIST = {
  id: "seven-second-summits-messner",
  slug: "seven-second-summits-messner",
  title: "Seven Second Summits (Messner)",
  publisher: "Seven Second Summits challenge",
  publisherUrl: "https://en.wikipedia.org/wiki/Seven_Second_Summits",
  edition: "Messner continent definition",
  version: "seven-second-2026-11",
  sourceUrl: "https://en.wikipedia.org/wiki/Seven_Second_Summits",
  elevationSourceUrl: "https://en.wikipedia.org/wiki/Seven_Second_Summits",
  license: "Membership, elevations, prominence and coordinates: Wikipedia Seven Second Summits table (CC BY-SA 4.0).",
  description: "The second-highest summit on each of the seven continents, published under both the Bass and Messner continent definitions.",
  rules: "Climb the second-highest summit on every continent. The Bass edition uses Mount Townsend for the Australian continent; the Messner edition uses Sumantri. The other six summits are shared, and the difference is stated rather than flattened.",
  shortName: "7 Second (Messner)",
  region: "Seven continents",
  searchTerms: [
    "seven second summits",
    "second seven summits",
    "continents",
  ],
  peaks: SEVEN_SECOND_SUMMITS_MESSNER_PEAKS,
};
