/**
 * Terrane's own discovery collections.
 *
 * These are editorial shortlists drawn from the open climbing and cave
 * indexes, not publisher lists: they carry no edition, no rules and no
 * progress. Peak and route bagging stays with the sourced publisher lists.
 * Every slug is checked against the generated catalogue in
 * `disciplineLists.test.ts`, so a renamed or missing record fails the suite.
 */
import type { DisciplineFamily } from "../lib/disciplines";

export interface DisciplinePlace {
  kind: "spot" | "cave";
  /** Spot slug (`name-key`) or cave system slug (`system-name-key`). */
  slug: string;
  name: string;
  country: string;
}

export interface DisciplineList {
  id: string;
  /** The discipline family this shortlist is filed under on /lists. */
  family: DisciplineFamily["id"];
  title: string;
  /** The discipline shown above the title. */
  discipline: string;
  description: string;
  entries: DisciplinePlace[];
}

export const DISCIPLINE_LISTS: DisciplineList[] = [
  {
    id: "sport-starters",
    family: "rock",
    title: "Sport crags to start with",
    discipline: "Sport climbing",
    description:
      "Six well-known sport areas with recorded routes in OpenBeta's index, from Greek limestone to Kentucky sandstone.",
    entries: [
      {
        kind: "spot",
        slug: "kalymnos-obefcc68afad61",
        name: "Kalymnos",
        country: "Greece",
      },
      {
        kind: "spot",
        slug: "chulilla-obe2f5d2c1f8c9",
        name: "Chulilla",
        country: "Spain",
      },
      {
        kind: "spot",
        slug: "rifle-obebe9235ea40c",
        name: "Rifle",
        country: "USA",
      },
      {
        kind: "spot",
        slug: "smith-rock-obf3c655b69c95",
        name: "Smith Rock",
        country: "USA",
      },
      {
        kind: "spot",
        slug: "red-river-gorge-ob78da26bccd94",
        name: "Red River Gorge",
        country: "USA",
      },
      {
        kind: "spot",
        slug: "rumney-obfdf16fa4e20a",
        name: "Rumney",
        country: "USA",
      },
    ],
  },
  {
    id: "bouldering-destinations",
    family: "bouldering",
    title: "Bouldering destinations",
    discipline: "Bouldering",
    description:
      "Six areas with the largest recorded bouldering counts in the open index, from the Cederberg to the Sierra.",
    entries: [
      {
        kind: "spot",
        slug: "rocklands-ob4ed6c976ee02",
        name: "Rocklands",
        country: "South Africa",
      },
      {
        kind: "spot",
        slug: "bishop-area-ob58a4c1defc5b",
        name: "Bishop Area",
        country: "USA",
      },
      {
        kind: "spot",
        slug: "hueco-tanks-ob457ea2240d15",
        name: "Hueco Tanks",
        country: "USA",
      },
      {
        kind: "spot",
        slug: "magic-wood-obfad8d5b4bdf8",
        name: "Magic Wood",
        country: "Switzerland",
      },
      {
        kind: "spot",
        slug: "squamish-oba354b580870b",
        name: "Squamish",
        country: "Canada",
      },
      {
        kind: "spot",
        slug: "joshua-tree-national-park-ob19a30b8055c9",
        name: "Joshua Tree National Park",
        country: "USA",
      },
    ],
  },
  {
    id: "trad-big-wall",
    family: "rock",
    title: "Trad and big-wall crags",
    discipline: "Trad & big wall",
    description:
      "Long routes, splitter cracks and granite walls on six classic trad areas.",
    entries: [
      {
        kind: "spot",
        slug: "yosemite-national-park-ob8ab53875745f",
        name: "Yosemite National Park",
        country: "USA",
      },
      {
        kind: "spot",
        slug: "indian-creek-obf166e6724a52",
        name: "Indian Creek",
        country: "USA",
      },
      {
        kind: "spot",
        slug: "squamish-oba354b580870b",
        name: "Squamish",
        country: "Canada",
      },
      {
        kind: "spot",
        slug: "vedauwoo-ob183fb1aa8d3f",
        name: "Vedauwoo",
        country: "USA",
      },
      {
        kind: "spot",
        slug: "joshua-tree-national-park-ob19a30b8055c9",
        name: "Joshua Tree National Park",
        country: "USA",
      },
      {
        kind: "spot",
        slug: "smith-rock-obf3c655b69c95",
        name: "Smith Rock",
        country: "USA",
      },
    ],
  },
  {
    id: "ice-mixed",
    family: "ice",
    title: "Ice and mixed venues",
    discipline: "Ice & mixed",
    description:
      "Waterfall ice and mixed ground in Colorado and the Canadian Rockies.",
    entries: [
      {
        kind: "spot",
        slug: "ouray-ice-mixed-obd71642e59bcd",
        name: "Ouray",
        country: "USA",
      },
      {
        kind: "spot",
        slug: "uncompahgre-gorge-aka-ouray-ice-park-obf67a6a40c188",
        name: "Ouray Ice Park",
        country: "USA",
      },
      {
        kind: "spot",
        slug: "banff-national-park-ob799c5c9a7c10",
        name: "Banff National Park",
        country: "Canada",
      },
      {
        kind: "spot",
        slug: "icefields-parkway-ob6ab9f482e47e",
        name: "Icefields Parkway",
        country: "Canada",
      },
      {
        kind: "spot",
        slug: "bow-valley-obc14bc2e9d3a8",
        name: "Bow Valley",
        country: "Canada",
      },
      {
        kind: "spot",
        slug: "squamish-ice-and-mixed-obfd81fa65951a",
        name: "Squamish ice and mixed",
        country: "Canada",
      },
    ],
  },
  {
    id: "show-caves",
    family: "caving",
    title: "Show caves to start with",
    discipline: "Caving",
    description:
      "Six mapped and visited cave systems. A mapped entrance is not permission to enter or a safety claim.",
    entries: [
      {
        kind: "cave",
        slug: "postojna-cave-n6618776334",
        name: "Postojna Cave",
        country: "Slovenia",
      },
      {
        kind: "cave",
        slug: "eisriesenwelt-h2d775143ba94",
        name: "Eisriesenwelt",
        country: "Austria",
      },
      {
        kind: "cave",
        slug: "waitomo-cave-n1123061417",
        name: "Waitomo Cave",
        country: "New Zealand",
      },
      {
        kind: "cave",
        slug: "luray-caverns-h5b9e466b2fa8",
        name: "Luray Caverns",
        country: "USA",
      },
      {
        kind: "cave",
        slug: "dan-yr-ogof-n1533280895",
        name: "Dan-yr-Ogof",
        country: "UK",
      },
      {
        kind: "cave",
        slug: "pal-volgyi-barlang-h574695e39f8f",
        name: "Pál-völgyi-barlang",
        country: "Hungary",
      },
    ],
  },
];

/** The page for one curated place. */
export function disciplinePlaceHref(place: DisciplinePlace): string {
  return place.kind === "cave"
    ? `/caves/${place.slug}`
    : `/places/${place.slug}`;
}
