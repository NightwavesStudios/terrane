import ferrataCatalog from "../data/ferrata/catalog.json";
import ferrataFolded from "../data/ferrata/folded.json";
import ferrataMeta from "../data/ferrata/meta.json";
import {
  ferrataRoutesFromItems,
  type FerrataRoute,
} from "./catalogueRows";

/**
 * The ferrata loader. Row rules live in `catalogueRows.ts` so the POI gate
 * checks the same rows this loader serves.
 */
export type { FerrataRoute };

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

/**
 * A route whose point is the stated entrance ranks below one whose point is
 * the route itself, the same way an OSM-only climbing row ranks below a
 * verified one. The sort is stable, so each group keeps the shard order.
 */
function pointRank(route: FerrataRoute): number {
  return route.pointBasis === "entrance" ? 1 : 0;
}

function moduleFor(shardPath: string): (() => Promise<RouteShard>) | undefined {
  const suffix = `/${shardPath}`;
  const key = Object.keys(MODULES).find((path) => path.endsWith(suffix));
  return key ? MODULES[key] : undefined;
}

function loadShard(shardPath: string): Promise<FerrataRoute[]> {
  const cached = shardCache.get(shardPath);
  if (cached) return cached;
  const load = async (): Promise<FerrataRoute[]> => {
    const importer = moduleFor(shardPath);
    if (!importer) return [];
    try {
      const shard = await importer();
      return ferrataRoutesFromItems(shard.items);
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
    .then((shards) =>
      shards.flat().sort((left, right) => pointRank(left) - pointRank(right)),
    )
    .catch(() => {
      allPromise = null;
      return [];
    });
  return allPromise;
}

/**
 * Addresses that were shared with a typo still land on the route they name.
 * The right side is the published slug.
 */
const SLUG_ALIASES: Record<string, string> = {
  "1-jagaseerunde": "1-jagerseerunde",
};

/**
 * A folded row no longer has a page of its own, but its address stays live: the
 * fold pass writes every folded slug here with the parent route it became.
 */
const FOLDED_ALIASES: Record<string, string> = (
  ferrataFolded as { aliases?: Record<string, string> }
).aliases ?? {};

/** One route by its stable slug; reads only that slug's shard. */
export async function loadFerrataRoute(
  slug: string,
): Promise<FerrataRoute | undefined> {
  const target = SLUG_ALIASES[slug] ?? FOLDED_ALIASES[slug] ?? slug;
  const shardPath = SHARDS[target.slice(0, 1).toLowerCase()];
  if (!shardPath) return undefined;
  const rows = await loadShard(shardPath);
  return rows.find((route) => route.slug === target);
}
