import alpineCatalog from "../data/alpine/catalog.json";
import alpMeta from "../data/alpine/meta.json";
import type { DataSource } from "./ferrata";
import { distanceKm } from "./geo";

/**
 * One published alpine objective: a mountain or wall with at least one
 * documented ascent. It is not a crag and it is not a route.
 */
export interface AlpineObjective {
  id: string;
  slug: string;
  qid: string | null;
  name: string;
  country: string;
  region: string;
  range: string;
  lat: number;
  lon: number;
  elevation: number | null;
  prominence: number | null;
  /** Existing catalogue place slug named by the source, when one exists. */
  place: string | null;
  score: number;
  tier: string;
  verification: string;
  firstAscent: string | null;
  routes: number;
  sources: string[];
  wikipedia: string | null;
}

/** One documented ascent line on an alpine objective. */
export interface AlpineRoute {
  id: string;
  objective: string;
  name: string;
  type: string | null;
  styles: string[];
  grade: string | null;
  gradeSystem: string | null;
  lengthM: number | null;
  firstAscent: string | null;
  lat: number | null;
  lon: number | null;
  verification: string | null;
  source: string | null;
  link: string | null;
}

interface ObjectiveShard {
  generated?: string;
  items?: Record<string, Partial<AlpineObjective> & Record<string, unknown>>;
}

interface RouteShard {
  generated?: string;
  items?: Record<string, Partial<AlpineRoute> & Record<string, unknown>>;
}

export const ALPINE_COUNT: number = alpineCatalog.count;
export const ALPINE_ROUTE_COUNT: number = alpineCatalog.routeCount;
export const ALPINE_SOURCES: readonly DataSource[] =
  alpMeta.sources as DataSource[];

const OBJECTIVE_SHARDS: Record<string, string> = alpineCatalog.shards;
const ROUTE_SHARDS: Record<string, string> = alpineCatalog.routeShards;
const OBJECTIVE_MODULES =
  import.meta.glob<ObjectiveShard>("../data/alpine/objectives/*.json");
const ROUTE_MODULES =
  import.meta.glob<RouteShard>("../data/alpine/routes/*.json");

const objectiveCache = new Map<string, Promise<AlpineObjective[]>>();
const routeCache = new Map<string, Promise<AlpineRoute[]>>();
let allObjectives: Promise<AlpineObjective[]> | null = null;

function importerFor<T>(
  modules: Record<string, () => Promise<T>>,
  shardPath: string,
): (() => Promise<T>) | undefined {
  const suffix = `/${shardPath}`;
  const key = Object.keys(modules).find((path) => path.endsWith(suffix));
  return key ? modules[key] : undefined;
}

function finite(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function text(value: unknown): string | null {
  return typeof value === "string" && value ? value : null;
}

function toObjective(
  slug: string,
  raw: Partial<AlpineObjective> & Record<string, unknown>,
): AlpineObjective | undefined {
  if (
    typeof raw.id !== "string" ||
    typeof raw.name !== "string" ||
    !finite(raw.lat) ||
    !finite(raw.lon)
  ) {
    return undefined;
  }
  return {
    id: raw.id,
    slug: typeof raw.slug === "string" && raw.slug ? raw.slug : slug,
    qid: text(raw.qid),
    name: raw.name,
    country: typeof raw.country === "string" ? raw.country : "",
    region: typeof raw.region === "string" ? raw.region : "",
    range: typeof raw.range === "string" ? raw.range : "",
    lat: raw.lat,
    lon: raw.lon,
    elevation: finite(raw.elevation) ? raw.elevation : null,
    prominence: finite(raw.prominence) ? raw.prominence : null,
    place: text(raw.place),
    score: finite(raw.score) ? raw.score : 0,
    tier: typeof raw.tier === "string" ? raw.tier : "",
    verification: typeof raw.verification === "string" ? raw.verification : "",
    firstAscent: text(raw.firstAscent),
    routes: finite(raw.routes) ? raw.routes : 0,
    sources: Array.isArray(raw.sources)
      ? raw.sources.filter((entry): entry is string => typeof entry === "string")
      : [],
    wikipedia: text(raw.wikipedia),
  };
}

function toRoute(
  id: string,
  raw: Partial<AlpineRoute> & Record<string, unknown>,
): AlpineRoute | undefined {
  if (
    typeof raw.objective !== "string" ||
    typeof raw.name !== "string"
  ) {
    return undefined;
  }
  return {
    id: typeof raw.id === "string" && raw.id ? raw.id : id,
    objective: raw.objective,
    name: raw.name,
    type: text(raw.type),
    styles: Array.isArray(raw.styles)
      ? raw.styles.filter((entry): entry is string => typeof entry === "string")
      : [],
    grade: text(raw.grade),
    gradeSystem: text(raw.gradeSystem),
    lengthM: finite(raw.lengthM) && raw.lengthM >= 0 ? raw.lengthM : null,
    firstAscent: text(raw.firstAscent),
    lat: finite(raw.lat) ? raw.lat : null,
    lon: finite(raw.lon) ? raw.lon : null,
    verification: text(raw.verification),
    source: text(raw.source),
    link: text(raw.link),
  };
}

function loadObjectiveShard(shardPath: string): Promise<AlpineObjective[]> {
  const cached = objectiveCache.get(shardPath);
  if (cached) return cached;
  const pending = (async () => {
    const importer = importerFor(OBJECTIVE_MODULES, shardPath);
    if (!importer) return [];
    try {
      const shard = await importer();
      return Object.entries(shard.items ?? {}).flatMap(([slug, raw]) => {
        const objective = toObjective(slug, raw);
        return objective ? [objective] : [];
      });
    } catch {
      return [];
    }
  })();
  objectiveCache.set(shardPath, pending);
  return pending;
}

function loadRouteShard(shardPath: string): Promise<AlpineRoute[]> {
  const cached = routeCache.get(shardPath);
  if (cached) return cached;
  const pending = (async () => {
    const importer = importerFor(ROUTE_MODULES, shardPath);
    if (!importer) return [];
    try {
      const shard = await importer();
      return Object.entries(shard.items ?? {}).flatMap(([id, raw]) => {
        const route = toRoute(id, raw);
        return route ? [route] : [];
      });
    } catch {
      return [];
    }
  })();
  routeCache.set(shardPath, pending);
  return pending;
}

/** Every published objective, loaded once from the objective shards. */
export function loadAlpineObjectives(): Promise<AlpineObjective[]> {
  if (allObjectives) return allObjectives;
  allObjectives = Promise.all(
    Object.values(OBJECTIVE_SHARDS).map((shardPath) =>
      loadObjectiveShard(shardPath),
    ),
  )
    .then((shards) => shards.flat())
    .catch(() => {
      allObjectives = null;
      return [];
    });
  return allObjectives;
}

/** One objective by its stable slug; reads only that slug's shard. */
export async function loadAlpineObjective(
  slug: string,
): Promise<AlpineObjective | undefined> {
  const shardPath = OBJECTIVE_SHARDS[slug.slice(0, 1).toLowerCase()];
  if (!shardPath) return undefined;
  const rows = await loadObjectiveShard(shardPath);
  return rows.find((objective) => objective.slug === slug);
}

/** The documented ascent routes of one objective, from its route shard. */
export async function loadAlpineRoutes(
  objectiveSlug: string,
): Promise<AlpineRoute[]> {
  const shardPath = ROUTE_SHARDS[objectiveSlug.slice(0, 1).toLowerCase()];
  if (!shardPath) return [];
  const rows = await loadRouteShard(shardPath);
  return rows.filter((route) => route.objective === objectiveSlug);
}

function normalizeName(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/**
 * The existing summit record for an alpine objective, when the two describe
 * the same mountain.
 *
 * The match needs the normalised names to be equal and the source points to
 * sit within 2 km. A shared name alone is not enough: many ranges repeat a
 * name, and a wrong link is worse than no link. The 2 km allowance covers the
 * two sources rounding a summit position differently.
 */
export function alpinePeakMatch(
  objective: AlpineObjective,
  peaks: readonly {
    slug: string;
    name: string;
    lat?: number | null;
    lon?: number | null;
  }[],
): { slug: string; name: string } | undefined {
  const name = normalizeName(objective.name);
  if (!name) return undefined;
  let best: { slug: string; name: string; distance: number } | undefined;
  for (const peak of peaks) {
    if (
      typeof peak.lat !== "number" ||
      typeof peak.lon !== "number" ||
      normalizeName(peak.name) !== name
    ) {
      continue;
    }
    const distance = distanceKm(
      objective.lat,
      objective.lon,
      peak.lat,
      peak.lon,
    );
    if (distance > 2) continue;
    if (!best || distance < best.distance) {
      best = { slug: peak.slug, name: peak.name, distance };
    }
  }
  return best ? { slug: best.slug, name: best.name } : undefined;
}
