import type { Objective, Place, RouteListSeed } from "../types/catalogue";

const INVENTORY_SERVICE =
  "https://services1.arcgis.com/gGHDlz6USftL5Pau/arcgis/rest/services/Bighorn_Climbing_Inventory_3_view/FeatureServer/0";
const PROJECT_AREA_SERVICE =
  "https://services1.arcgis.com/gGHDlz6USftL5Pau/arcgis/rest/services/Tensleep_Project_Area/FeatureServer/0";
const VERIFIED_AT = "2026-11-30";

function inventoryRecord(globalId: string): string {
  return `${INVENTORY_SERVICE}/query?where=globalid%3D%27${globalId}%27&outFields=*&f=json`;
}

interface TensleepRouteInput {
  slug: string;
  name: string;
  grade: string;
  routeType: "Sport" | "Trad";
  wall: string;
  area: string;
  globalId: string;
}

function route(input: TensleepRouteInput): Objective {
  return {
    slug: `tensleep-canyon--${input.slug}`,
    name: input.name,
    kind: "route",
    placeSlug: "tensleep-canyon",
    disciplines: [input.routeType === "Sport" ? "sport" : "trad"],
    grade: input.grade,
    facts: {
      wall: input.wall,
      climbingArea: input.area,
      routeType: input.routeType,
    },
    sources: [
      {
        sourceUrl: inventoryRecord(input.globalId),
        label: "USFS Bighorn climbing inventory",
        kind: "official",
        license: "U.S. federal government data",
        verifiedAt: VERIFIED_AT,
        confidence: "high",
      },
    ],
  };
}

/**
 * Tensleep Canyon, Bighorn National Forest.
 *
 * The boundary is the official USFS Tensleep Project Area polygon. The place is
 * verified; the route list below is an editorial selection, not a claim that
 * every route in the canyon is present.
 */
export const TENSLEEP_PLACE: Place = {
  slug: "tensleep-canyon",
  name: "Tensleep Canyon",
  kind: "area",
  country: "United States",
  region: "Bighorn National Forest, Wyoming",
  lat: 44.107519,
  lon: -107.241532,
  bbox: [-107.330958, 44.047783, -107.152106, 44.167255],
  disciplines: ["sport", "trad"],
  coverage: "verified",
  summary:
    "A canyon climbing area in the Bighorn National Forest, Wyoming. The USFS climbing inventory records routes and user-created trails here; this catalogue publishes a sourced editorial selection, not a complete route inventory.",
  facts: { "USFS project acres": 26394 },
  sources: [
    {
      sourceUrl: INVENTORY_SERVICE,
      label: "USFS Bighorn climbing inventory",
      kind: "official",
      license: "U.S. federal government data",
      verifiedAt: VERIFIED_AT,
      confidence: "high",
    },
    {
      sourceUrl: PROJECT_AREA_SERVICE,
      label: "Tensleep Project Area boundary",
      kind: "official",
      license: "U.S. federal government data",
      verifiedAt: VERIFIED_AT,
      confidence: "high",
    },
  ],
};

/**
 * Twelve routes across twelve normalized walls. Every field comes from the USFS
 * inventory; selection rules are recorded on the list, not inferred.
 */
export const TENSLEEP_ROUTES: Objective[] = [
  route({
    slug: "rage-rocks-testify",
    name: "Testify",
    grade: "5.10c",
    routeType: "Sport",
    wall: "Rage Rocks",
    area: "Lower Canyon",
    globalId: "9da6f10c-acfd-4af9-a35b-252620ef37ee",
  }),
  route({
    slug: "circus-wall-i-love-the-big-top",
    name: "I love the big top",
    grade: "5.9",
    routeType: "Sport",
    wall: "Circus Wall",
    area: "Lower Canyon",
    globalId: "abef1c0e-612b-4104-8692-90ef5c6eb51c",
  }),
  route({
    slug: "dry-wall-the-long-con",
    name: "The long Con",
    grade: "5.12b",
    routeType: "Sport",
    wall: "Dry Wall",
    area: "Lower Canyon",
    globalId: "4232ecbb-7d38-41ee-abd7-d04508a3855a",
  }),
  route({
    slug: "hitch-hikers-guide-black-dog",
    name: "Black Dog",
    grade: "5.10c",
    routeType: "Sport",
    wall: "Hitch Hikers Guide",
    area: "Lower Canyon",
    globalId: "248bb77f-f1e1-4237-a0c6-3ba26bae6459",
  }),
  route({
    slug: "les-rocks-les-rocks",
    name: "Les Rocks",
    grade: "5.12c",
    routeType: "Sport",
    wall: "Les Rocks",
    area: "Lower Canyon",
    globalId: "dec5aa5f-7075-44d4-961d-74418173cc91",
  }),
  route({
    slug: "oblivion-flight-of-the-valkyrie",
    name: "Flight of the Valkyrie",
    grade: "5.11d",
    routeType: "Sport",
    wall: "Oblivion",
    area: "Valhalla",
    globalId: "772a7d2b-9709-4149-a045-7e6f4deffb76",
  }),
  route({
    slug: "blood-block-first-blood",
    name: "First Blood",
    grade: "5.10a",
    routeType: "Sport",
    wall: "Blood Block",
    area: "Lake Point",
    globalId: "45c055c8-ee48-4713-99eb-69c8ee075c1b",
  }),
  route({
    slug: "chemtrails-wall-conspiracy",
    name: "Conspiracy",
    grade: "5.7",
    routeType: "Sport",
    wall: "Chemtrails Wall",
    area: "Leigh Creek",
    globalId: "08028651-7c74-4375-8279-1259e53f6aa5",
  }),
  route({
    slug: "grasshopper-wall-hop-step",
    name: "Hop Step",
    grade: "5.9",
    routeType: "Sport",
    wall: "Grasshopper Wall",
    area: "French Cattle Ranch",
    globalId: "5e22d9c5-7232-48f4-be42-51eb08a14672",
  }),
  route({
    slug: "mushroom-tip-ten-finger-tent",
    name: "Ten Finger Tent",
    grade: "5.11b",
    routeType: "Sport",
    wall: "Mushroom Tip",
    area: "High Park Crag",
    globalId: "0b404acd-7e76-482f-b429-938d87fc4378",
  }),
  route({
    slug: "north-buttress-the-scent-of-protein",
    name: "The scent of protein",
    grade: "5.10b",
    routeType: "Sport",
    wall: "North buttress",
    area: "The Great Beyond",
    globalId: "d0c8c717-a45d-4f0f-ae61-d2d9310d92ff",
  }),
  route({
    slug: "edge-of-starbucks-elbsandsteins-corner",
    name: "Elbsandsteins corner",
    grade: "5.5",
    routeType: "Trad",
    wall: "Edge of Starbucks",
    area: "Moby Dick",
    globalId: "5d359491-654d-4342-be72-e6c312191242",
  }),
];

export const TENSLEEP_LIST: RouteListSeed = {
  id: "tensleep-editorial",
  slug: "tensleep-editorial",
  title: "Tensleep Canyon: Editor's Selection",
  publisher: "Terrane",
  publisherUrl: "https://terrane-r2d2.vercel.app/about/data",
  edition: "2026",
  version: "2026.1",
  sourceUrl: INVENTORY_SERVICE,
  license: "U.S. federal government data; selection by Terrane",
  description:
    "Twelve routes across twelve walls, selected for canyon spread and a 5.5–5.12c range. An editorial list, not a complete inventory.",
  rules:
    "One route per normalized wall. Sport or trad only. No route with a recorded raptor or sensitive-plant note. Names and grades exactly as recorded in the USFS Bighorn climbing inventory. This is an editorial selection, not a claim that every Tensleep route is present.",
  shortName: "Tensleep Select",
  region: "Wyoming, United States",
  searchTerms: ["tensleep", "bighorn", "wyoming"],
  subject: "route",
  objectiveSlugs: TENSLEEP_ROUTES.map((objective) => objective.slug),
};
