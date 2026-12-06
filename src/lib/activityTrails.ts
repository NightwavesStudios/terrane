import type { ActivityGroupId, RecordedActivityId } from "../types/activity";

/** The shared difficulty vocabulary used to colour every trail line. */
export type TrailDifficulty =
  | "easy"
  | "intermediate"
  | "advanced"
  | "expert"
  | "unknown";

export interface TrailGeometry {
  slug: string;
  name: string;
  group: ActivityGroupId;
  activities: RecordedActivityId[];
  osmType: "way" | "relation";
  osmId: number;
  distanceKm: number;
  difficulty: TrailDifficulty;
  bbox: [number, number, number, number];
  lines: [number, number][][];
  sourceUrl: string;
}

export interface TrailRoute {
  slug: string;
  name: string;
  kind: "route";
  group: ActivityGroupId;
  activities: RecordedActivityId[];
  country: string;
  states: string[];
  distanceKm: number;
  difficulty: TrailDifficulty;
  bbox: [number, number, number, number];
  lines: [number, number][][];
  sourceUrl: string;
  website?: string;
  wikipedia?: string;
  checkedAt: string;
}

export interface TrailCatalogue {
  version: number;
  checkedAt: string;
  attribution: { label: string; license: string; url: string };
  coverage: {
    published: number;
    points: number;
    routes: number;
    byTarget?: Record<
      string,
      { published: number; eligible: number; limit: number | "all" }
    >;
  };
  trails: TrailGeometry[];
  routes: TrailRoute[];
}

export const TRAIL_DIFFICULTY_COLORS: Record<TrailDifficulty, string> = {
  easy: "#79c68a",
  intermediate: "#63a9dd",
  advanced: "#d8b567",
  expert: "#d97272",
  unknown: "#b9a7e6",
};

export const TRAIL_DIFFICULTY_LABELS: Record<TrailDifficulty, string> = {
  easy: "Easy",
  intermediate: "Intermediate",
  advanced: "Advanced",
  expert: "Expert",
  unknown: "Difficulty not recorded",
};

let cataloguePromise: Promise<TrailCatalogue> | null = null;

function isTrailCatalogue(value: unknown): value is TrailCatalogue {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Partial<TrailCatalogue>;
  return (
    Array.isArray(candidate.trails) &&
    Array.isArray(candidate.routes) &&
    typeof candidate.checkedAt === "string"
  );
}

/**
 * One fetch for the whole trail layer. A failure is not fatal: the point
 * catalogue still works, so callers may render without lines.
 */
export function loadTrails(): Promise<TrailCatalogue> {
  if (!cataloguePromise) {
    cataloguePromise = fetch(`${import.meta.env.BASE_URL}data/activity/trails.json`)
      .then(async (response) => {
        if (!response.ok) {
          throw new Error(`The trail layer could not load (${response.status}).`);
        }
        const payload: unknown = await response.json();
        if (!isTrailCatalogue(payload)) {
          throw new Error("The trail layer is not in the expected format.");
        }
        return payload;
      })
      .catch((error: unknown) => {
        cataloguePromise = null;
        throw error;
      });
  }
  return cataloguePromise;
}

export function findTrail(
  catalogue: TrailCatalogue,
  slug: string,
): TrailGeometry | TrailRoute | undefined {
  return (
    catalogue.trails.find((trail) => trail.slug === slug) ??
    catalogue.routes.find((route) => route.slug === slug)
  );
}

export function isTrailRoute(
  trail: TrailGeometry | TrailRoute,
): trail is TrailRoute {
  return "kind" in trail && trail.kind === "route";
}
