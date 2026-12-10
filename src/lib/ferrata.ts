import ferrataCatalog from "../data/ferrata/catalog.json";
import ferrataMeta from "../data/ferrata/meta.json";

/**
 * One published via ferrata route.
 *
 * The source is OpenStreetMap plus the SAT Trentino register. A route is a
 * protected climbing line with fixed cables, ladders or rungs, not a crag and
 * not a route inventory under a climbing area. It keeps its own point.
 */
export interface FerrataRoute {
  id: string;
  slug: string;
  name: string;
  country: string;
  region: string;
  lat: number;
  lon: number;
  verification: "verified" | "corroborated";
  evidence: string[];
  sources: string[];
  lengthM: number | null;
  grade: { raw: string; system: string } | null;
  description: string | null;
  access: string | null;
  features: string[];
  operator: string | null;
  osm: { type: string; id: number } | null;
  geometry: { type: string; coordinates: unknown } | null;
}

export interface DataSource {
  id: string;
  name: string;
  licence: string;
  licence_url: string;
  attribution: string;
  terms?: string;
  endpoint?: string;
  cadence?: string;
  version?: string;
  fetched_at?: string;
}

interface RouteShard {
  generated?: string;
  items?: Record<string, Partial<FerrataRoute> & Record<string, unknown>>;
}

export const FERRATA_COUNT: number = ferrataCatalog.count;
export const FERRATA_SOURCES: readonly DataSource[] =
  ferrataMeta.sources as DataSource[];

const SHARDS: Record<string, string> = ferrataCatalog.shards;
const MODULES = import.meta.glob<RouteShard>("../data/ferrata/routes/*.json");

const shardCache = new Map<string, Promise<FerrataRoute[]>>();
let allPromise: Promise<FerrataRoute[]> | null = null;

function moduleFor(shardPath: string): (() => Promise<RouteShard>) | undefined {
  const suffix = `/${shardPath}`;
  const key = Object.keys(MODULES).find((path) => path.endsWith(suffix));
  return key ? MODULES[key] : undefined;
}

function finiteCoordinate(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function gradeOf(value: unknown): { raw: string; system: string } | null {
  if (!value || typeof value !== "object") return null;
  const grade = value as { raw?: unknown; system?: unknown };
  if (typeof grade.raw !== "string" || !grade.raw) return null;
  return {
    raw: grade.raw,
    system: typeof grade.system === "string" ? grade.system : "",
  };
}

function osmOf(value: unknown): { type: string; id: number } | null {
  if (!value || typeof value !== "object") return null;
  const osm = value as { type?: unknown; id?: unknown };
  if (typeof osm.type !== "string" || typeof osm.id !== "number") return null;
  return { type: osm.type, id: osm.id };
}

function geometryOf(
  value: unknown,
): { type: string; coordinates: unknown } | null {
  if (!value || typeof value !== "object") return null;
  const geometry = value as { type?: unknown; coordinates?: unknown };
  if (typeof geometry.type !== "string" || !geometry.coordinates) return null;
  return { type: geometry.type, coordinates: geometry.coordinates };
}

function toRoute(
  slug: string,
  raw: Partial<FerrataRoute> & Record<string, unknown>,
): FerrataRoute | undefined {
  if (
    typeof raw.id !== "string" ||
    typeof raw.name !== "string" ||
    !finiteCoordinate(raw.lat) ||
    !finiteCoordinate(raw.lon)
  ) {
    return undefined;
  }
  if (raw.verification !== "verified" && raw.verification !== "corroborated") {
    return undefined;
  }
  /** Keep the source's own precision: a coordinate is a number or absent. */
  return {
    id: raw.id,
    slug: typeof raw.slug === "string" && raw.slug ? raw.slug : slug,
    name: raw.name,
    country: typeof raw.country === "string" ? raw.country : "",
    region: typeof raw.region === "string" ? raw.region : "",
    lat: raw.lat,
    lon: raw.lon,
    verification: raw.verification,
    evidence: Array.isArray(raw.evidence)
      ? raw.evidence.filter((entry): entry is string => typeof entry === "string")
      : [],
    sources: Array.isArray(raw.sources)
      ? raw.sources.filter((entry): entry is string => typeof entry === "string")
      : [],
    lengthM: finiteCoordinate(raw.lengthM) ? raw.lengthM : null,
    grade: gradeOf(raw.grade),
    description:
      typeof raw.description === "string" ? raw.description : null,
    access: typeof raw.access === "string" ? raw.access : null,
    features: Array.isArray(raw.features)
      ? raw.features.filter((entry): entry is string => typeof entry === "string")
      : [],
    operator: typeof raw.operator === "string" ? raw.operator : null,
    osm: osmOf(raw.osm),
    geometry: geometryOf(raw.geometry),
  };
}

function loadShard(shardPath: string): Promise<FerrataRoute[]> {
  const cached = shardCache.get(shardPath);
  if (cached) return cached;
  const load = async (): Promise<FerrataRoute[]> => {
    const importer = moduleFor(shardPath);
    if (!importer) return [];
    try {
      const shard = await importer();
      return Object.entries(shard.items ?? {}).flatMap(([slug, raw]) => {
        const route = toRoute(slug, raw);
        return route ? [route] : [];
      });
    } catch {
      /* A missing or broken shard is an empty shard, not a page crash. */
      return [];
    }
  };
  const pending = load();
  shardCache.set(shardPath, pending);
  return pending;
}

/** Every published route, from all shards, loaded once. */
export function loadFerrataRoutes(): Promise<FerrataRoute[]> {
  if (allPromise) return allPromise;
  allPromise = Promise.all(
    Object.values(SHARDS).map((shardPath) => loadShard(shardPath)),
  )
    .then((shards) => shards.flat())
    .catch(() => {
      allPromise = null;
      return [];
    });
  return allPromise;
}

/** One route by its stable slug; reads only that slug's shard. */
export async function loadFerrataRoute(
  slug: string,
): Promise<FerrataRoute | undefined> {
  const shardPath = SHARDS[slug.slice(0, 1).toLowerCase()];
  if (!shardPath) return undefined;
  const rows = await loadShard(shardPath);
  return rows.find((route) => route.slug === slug);
}
