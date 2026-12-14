import cavingMeta from "../../data/caving/meta.json";

/**
 * The caving catalogue.
 *
 * One record is one cave. A cave can hold both activities, and its visitor
 * experiences live inside it: a show cave with a guided tour is one page, not
 * two places. Only a VERIFIED record is published, which the data gate
 * (`npm run validate:caving`) enforces before every build; this loader filters
 * on the same flag so a held-back record cannot reach a page or a marker.
 */

export type CaveActivity = "show-cave" | "guided-cave";
export type CaveAccess = "guided" | "self-guided";

export interface CaveExperience {
  id: string;
  name: string;
  access: CaveAccess;
  operator: string;
  url: string;
  durationMin: number | null;
  season: string | null;
  accessibility: string | null;
  restrictions: string | null;
}

export interface CaveCoordinates {
  lat: number;
  lon: number;
  /** How the point was obtained, in plain words. */
  basis: string;
  label?: string;
}

export interface Cave {
  id: string;
  slug: string;
  name: string;
  country: string;
  region: string;
  caveType: string;
  activities: CaveActivity[];
  description: string;
  website: string;
  operator: string;
  accessStatus: string;
  accessEvidence: string;
  verification: string;
  lastVerified: string;
  locationDisclosure: string;
  reviewNote?: string;
  coordinates: CaveCoordinates | null;
  experiences: CaveExperience[];
}

export const CAVING_ACTIVITIES: readonly CaveActivity[] = [
  "show-cave",
  "guided-cave",
];

/** The tab and label wording, in the site's own voice. */
export const CAVE_TAB_LABELS: Record<CaveActivity, string> = {
  "show-cave": "Show Caves",
  "guided-cave": "Guided Caves",
};

export const CAVE_ACTIVITY_LABELS: Record<CaveActivity, string> = {
  "show-cave": "Show cave",
  "guided-cave": "Guided cave",
};

/** The colour the cave marker and its map key use. */
export { CAVING_MARKER_COLOR } from "./spotMarker";

interface CaveCatalog {
  caves?: (Cave & { published?: boolean })[];
}

let catalogue: Promise<Cave[]> | null = null;

/**
 * The cave records are 1.6 MB of JSON, and every page needs the catalogue's
 * size but only the cave pages need the records. The file is therefore a
 * chunk of its own, fetched on the first cave page rather than with the first
 * JavaScript bundle. The count beside a link comes from the generated meta
 * file, which the caving gate keeps equal to the published records.
 */
function loadCatalogue(): Promise<Cave[]> {
  if (!catalogue) {
    catalogue = import("../../data/caving/caves.json")
      .then((module) => {
        const catalog = (module.default ?? module) as unknown as CaveCatalog;
        return (catalog.caves ?? [])
          .filter((cave) => cave.published === true)
          .map((cave) => cave as Cave);
      })
      .catch((error: unknown) => {
        catalogue = null;
        throw error;
      });
  }
  return catalogue;
}

/** How many caves the site publishes, from the generated catalogue meta. */
export const CAVE_COUNT: number = cavingMeta.published;

/** Every published cave, from the catalogue chunk. */
export function loadCaves(): Promise<Cave[]> {
  return loadCatalogue();
}

/** One cave by its stable slug. */
export async function loadCave(slug: string): Promise<Cave | undefined> {
  const caves = await loadCatalogue();
  return caves.find((cave) => cave.slug === slug);
}

/** Every cave that offers one activity; a cave can offer both. */
export function cavesForActivity(
  caves: readonly Cave[],
  activity: CaveActivity,
): Cave[] {
  return caves.filter((cave) => cave.activities.includes(activity));
}

export function caveActivitySummary(cave: Cave): string {
  const labels = CAVING_ACTIVITIES.filter((activity) =>
    cave.activities.includes(activity),
  ).map((activity) => CAVE_ACTIVITY_LABELS[activity]);
  return labels.join(" · ");
}

/**
 * The season line on a cave page: the distinct seasons its experiences
 * publish. Nothing is invented when no experience states one.
 */
export function caveSeason(cave: Cave): string {
  const seasons = [
    ...new Set(
      cave.experiences
        .map((experience) => experience.season)
        .filter((season): season is string => Boolean(season)),
    ),
  ];
  return seasons.length ? seasons.join(" · ") : "Not published";
}

/** The one line a visitor needs: guided, self-guided, or both. */
export function caveAccessSummary(cave: Cave): string {
  const kinds = new Set(cave.experiences.map((experience) => experience.access));
  if (kinds.has("guided") && kinds.has("self-guided")) {
    return "Guided and self-guided";
  }
  return kinds.has("guided") ? "Guided" : "Self-guided";
}

export function caveSearchText(cave: Cave): string {
  return [cave.name, cave.country, cave.region, cave.operator, cave.caveType]
    .join(" ")
    .toLowerCase();
}

/** Countries with at least one published cave, most caves first. */
export function caveCountryCounts(caves: readonly Cave[]): [string, number][] {
  const counts = new Map<string, number>();
  for (const cave of caves) {
    counts.set(cave.country, (counts.get(cave.country) ?? 0) + 1);
  }
  return [...counts.entries()].sort(
    (left, right) => right[1] - left[1] || left[0].localeCompare(right[0]),
  );
}

export function caveMapPoint(cave: Cave): { lat: number; lon: number } | null {
  return cave.coordinates
    ? { lat: cave.coordinates.lat, lon: cave.coordinates.lon }
    : null;
}
