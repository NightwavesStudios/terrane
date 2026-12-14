/**
 * Row shaping shared by the via ferrata and alpine loaders and the gate.
 *
 * The app reads the compiled shards in the browser through
 * `import.meta.glob`, which a Node script cannot run. The acceptance rules
 * therefore live here, free of Vite and of data imports: the client loader and
 * `scripts/verify-poi-catalogue.mjs` call the same functions, so the gate
 * checks exactly the rows the map draws.
 */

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
  /** A length the source states in words, kept as written. */
  lengthText: string | null;
  elevationGainM: number | null;
  /** A duration range the source states in words, kept as written. */
  durationText: string | null;
  grade: { raw: string; system: string } | null;
  description: string | null;
  access: string | null;
  /** `entrance` means the point is the stated start, not the route itself. */
  pointBasis: "route" | "entrance" | null;
  pointNote: string | null;
  season: string | null;
  status: string | null;
  fee: string | null;
  minimumAge: number | null;
  guided: boolean | null;
  features: string[];
  operator: string | null;
  links: { provider: string; url: string }[];
  osm: { type: string; id: number } | null;
  geometry: { type: string; coordinates: unknown } | null;
}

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

type Row = Record<string, unknown>;

function finiteCoordinate(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function text(value: unknown): string | null {
  return typeof value === "string" && value ? value : null;
}

function strings(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((entry): entry is string => typeof entry === "string")
    : [];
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

function linksOf(value: unknown): { provider: string; url: string }[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((entry) => {
    if (!entry || typeof entry !== "object") return [];
    const link = entry as { provider?: unknown; url?: unknown };
    if (typeof link.provider !== "string" || typeof link.url !== "string") {
      return [];
    }
    return [{ provider: link.provider, url: link.url }];
  });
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

/** A ferrata row is published only with an identity, a point and evidence. */
export function ferrataRouteFromItem(
  slug: string,
  raw: Row,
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
    evidence: strings(raw.evidence),
    sources: strings(raw.sources),
    lengthM: finiteCoordinate(raw.lengthM) ? raw.lengthM : null,
    lengthText: text(raw.lengthText),
    elevationGainM: finiteCoordinate(raw.elevationGainM)
      ? raw.elevationGainM
      : null,
    durationText: text(raw.durationText),
    grade: gradeOf(raw.grade),
    description: typeof raw.description === "string" ? raw.description : null,
    access: typeof raw.access === "string" ? raw.access : null,
    pointBasis:
      raw.pointBasis === "entrance" || raw.pointBasis === "route"
        ? raw.pointBasis
        : null,
    pointNote: text(raw.pointNote),
    season: text(raw.season),
    status: text(raw.status),
    fee: text(raw.fee),
    minimumAge: finiteCoordinate(raw.minimumAge) ? raw.minimumAge : null,
    guided: typeof raw.guided === "boolean" ? raw.guided : null,
    features: strings(raw.features),
    operator: typeof raw.operator === "string" ? raw.operator : null,
    links: linksOf(raw.links),
    osm: osmOf(raw.osm),
    geometry: geometryOf(raw.geometry),
  };
}

/** Every published route in one shard's `items` map. */
export function ferrataRoutesFromItems(
  items: Record<string, Row> | undefined,
): FerrataRoute[] {
  return Object.entries(items ?? {}).flatMap(([slug, raw]) => {
    const route = ferrataRouteFromItem(slug, raw);
    return route ? [route] : [];
  });
}

/** An alpine objective is published only with an identity and a point. */
export function alpineObjectiveFromItem(
  slug: string,
  raw: Row,
): AlpineObjective | undefined {
  if (
    typeof raw.id !== "string" ||
    typeof raw.name !== "string" ||
    !finiteCoordinate(raw.lat) ||
    !finiteCoordinate(raw.lon)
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
    elevation: finiteCoordinate(raw.elevation) ? raw.elevation : null,
    prominence: finiteCoordinate(raw.prominence) ? raw.prominence : null,
    place: text(raw.place),
    score: finiteCoordinate(raw.score) ? raw.score : 0,
    tier: typeof raw.tier === "string" ? raw.tier : "",
    verification: typeof raw.verification === "string" ? raw.verification : "",
    firstAscent: text(raw.firstAscent),
    routes: finiteCoordinate(raw.routes) ? raw.routes : 0,
    sources: strings(raw.sources),
    wikipedia: text(raw.wikipedia),
  };
}

/** Every published objective in one shard's `items` map. */
export function alpineObjectivesFromItems(
  items: Record<string, Row> | undefined,
): AlpineObjective[] {
  return Object.entries(items ?? {}).flatMap(([slug, raw]) => {
    const objective = alpineObjectiveFromItem(slug, raw);
    return objective ? [objective] : [];
  });
}
