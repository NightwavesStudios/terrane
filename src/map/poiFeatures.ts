import type { FerrataRoute, AlpineObjective } from "../lib/catalogueRows";
import type { ClimbingSpot } from "../lib/climbingSpots";
import type { Cave } from "../lib/caving";
import type { MapSurfBreak } from "../lib/mapCells";
import { buildSpotFeatures } from "./spotFeatures";

/**
 * One map source for every point record the globe draws.
 *
 * The globe used to keep a clustered source per climbing tier. Each source
 * clustered on its own, so a circle saying "4" counted four places of one tier
 * and ignored the crags standing in the same spot. This module builds one
 * feature collection instead: every climbing family and every tier goes in,
 * and the source clusters all of it together. A group number is therefore the
 * real number of places under that circle.
 */
export type PoiKind = "spot" | "ferrata" | "alpine" | "cave" | "surf";

/** Every colour a group can contain. The order is the bit order of a cluster's
 * category mask, so it must stay stable across the layer and the icon resolver
 * that draws the split marker.
 */
export type PoiCategory = "spot" | "ferrata" | "alpine" | "cave" | "surf";

export const POI_CATEGORIES = [
  "spot",
  "ferrata",
  "alpine",
  "cave",
  "surf",
] as const satisfies readonly PoiCategory[];

export interface PoiProperties {
  slug: string;
  name: string;
  kind: PoiKind;
  category: PoiCategory;
  /** Passed the live exact doability check, not merely source-admitted. */
  verified: boolean;
  [key: string]: unknown;
}

export interface PoiFeature {
  type: "Feature";
  properties: PoiProperties;
  geometry: {
    type: "Point";
    coordinates: [number, number];
  };
}

export interface PoiInput {
  spots: readonly ClimbingSpot[];
  ferrata: readonly FerrataRoute[];
  alpine: readonly AlpineObjective[];
  caves?: readonly Cave[];
  surfBreaks?: readonly MapSurfBreak[];
}

function placed(lon: number, lat: number): boolean {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lon) &&
    lat >= -90 &&
    lat <= 90 &&
    lon >= -180 &&
    lon <= 180 &&
    !(lat === 0 && lon === 0)
  );
}

interface PlacePoint {
  type?: "Feature";
  properties: Record<string, unknown> & { slug: string; name: string };
  geometry: { type: "Point"; coordinates: [number, number] };
}

/**
 * Combine every record type into the one clustered layer. A record without a
 * usable coordinate is left off the map rather than placed at zero; its page
 * and its search entry stay. Each feature keeps its own record fields (a crag
 * its discipline lead) so the point layers and the labels can style it.
 */
export function buildPoiFeatures({
  spots,
  ferrata,
  alpine,
  caves = [],
  surfBreaks = [],
}: PoiInput): PoiFeature[] {
  const features: PoiFeature[] = [];

  function push(
    feature: PlacePoint,
    kind: PoiKind,
    category: PoiCategory,
  ): void {
    const [lon, lat] = feature.geometry.coordinates;
    if (!placed(lon, lat)) return;
    features.push({
      type: "Feature",
      properties: {
        ...feature.properties,
        kind,
        category,
        verified: feature.properties.verified === true,
      },
      geometry: { type: "Point", coordinates: [lon, lat] },
    });
  }

  /* Every climbing row that owns a map point, in every tier: the crag, its
     sub-areas and the leaves are all places under the same circle. */
  for (const feature of buildSpotFeatures([...spots])) {
    push(feature, "spot", "spot");
  }

  for (const route of ferrata) {
    push(
      {
        properties: {
          slug: route.slug,
          name: route.name,
          verified: route.verification === "verified",
        },
        geometry: { type: "Point", coordinates: [route.lon, route.lat] },
      },
      "ferrata",
      "ferrata",
    );
  }

  for (const objective of alpine) {
    push(
      {
        properties: {
          slug: objective.slug,
          name: objective.name,
          verified: objective.verification === "verified",
        },
        geometry: { type: "Point", coordinates: [objective.lon, objective.lat] },
      },
      "alpine",
      "alpine",
    );
  }

  /* A cave is one point whether it offers a self-guided walk, a guided tour or
     both: the visitor experiences live inside one cave record. */
  for (const cave of caves) {
    if (!cave.coordinates) continue;
    push(
      {
        properties: {
          slug: cave.slug,
          name: cave.name,
          verified: cave.verification === "VERIFIED",
        },
        geometry: {
          type: "Point",
          coordinates: [cave.coordinates.lon, cave.coordinates.lat],
        },
      },
      "cave",
      "cave",
    );
  }

  /* A surf break is one point at its takeoff: the map places it exactly where
     the record does, and its own colour keeps it apart from a climbing pin. */
  for (const surf of surfBreaks) {
    push(
      {
        properties: { slug: surf.slug, name: surf.name, verified: false },
        geometry: { type: "Point", coordinates: [surf.lon, surf.lat] },
      },
      "surf",
      "surf",
    );
  }

  return features;
}
