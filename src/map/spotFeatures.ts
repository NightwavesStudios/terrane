import {
  buildSpotHierarchyStats,
  coordinateQualityOf,
  mapPointSpots,
  spotRoleLabel,
  type ClimbingSpot,
} from "../lib/climbingSpots";
import {
  spotMarkerIconKey,
  spotMarkerLead,
  spotMarkerSegments,
} from "../lib/spotMarker";

/**
 * A catalogue tier describes where a row sits in the climbing hierarchy.
 *
 * A root carries a region, a sub-area sits under it and a leaf crag or boulder
 * sits under that. The tier stays on the feature as a description of the row;
 * it no longer decides when the map draws it. The map puts every tier into one
 * clustered source from the first zoom, so a group count includes the crags and
 * leaves inside its radius. No total is written here: the counts come from the
 * generated counts module, so a comment can never quote a stale figure.
 */
export type SpotMapTier =
  | "major"
  | "regional"
  | "local"
  | "subarea"
  | "detail";

export interface SpotMapTierConfig {
  id: SpotMapTier;
  minZoom: number;
  clusterMaxZoom: number;
}

export const SPOT_MAP_TIERS = [
  { id: "major", minZoom: 0, clusterMaxZoom: 8 },
  { id: "regional", minZoom: 4, clusterMaxZoom: 8 },
  { id: "local", minZoom: 6, clusterMaxZoom: 8 },
  { id: "subarea", minZoom: 8, clusterMaxZoom: 10 },
  { id: "detail", minZoom: 10, clusterMaxZoom: 12 },
] as const satisfies readonly SpotMapTierConfig[];

export interface SpotFeature {
  type: "Feature";
  properties: {
    slug: string;
    name: string;
    kind: ClimbingSpot["kind"];
    country: string;
    tier: SpotMapTier;
    /** The tier's nominal zoom. Descriptive: the map draws every tier. */
    minZoom: number;
    isRoot: boolean;
    children: number;
    descendants: number;
    role: string;
    /** Passed the live exact doability check, not merely source-admitted. */
    verified: boolean;
    /** Heaviest discipline: the solid colour of a one-discipline marker. */
    lead: string;
    /** 1 when the marker needs more than one colour, 0 otherwise. */
    split: 0 | 1;
    /** Icon id for a split marker; empty for a solid one. */
    marker: string;
  };
  geometry: {
    type: "Point";
    coordinates: [number, number];
  };
}

function tierConfig(tier: SpotMapTier): SpotMapTierConfig {
  return SPOT_MAP_TIERS.find((entry) => entry.id === tier) as SpotMapTierConfig;
}

/**
 * One globe feature per published spot, tagged with its catalogue tier.
 *
 * Roots are ranked by how many descendants they contain. When two roots publish
 * the exact same coordinate, the less significant one is tagged with the
 * close-zoom tier so the two markers can be told apart; both records are drawn
 * and both keep their own pages. The map clusters all tiers together, so a
 * tier never keeps a place off the map.
 */
export function buildSpotFeatures(spots: ClimbingSpot[]): SpotFeature[] {
  /* The map draws a marker only for a row that owns a map point. A section of
     a crag keeps its page and its parent link, but not a point of its own. */
  const points = mapPointSpots(spots);
  const stats = buildSpotHierarchyStats(points);
  const duplicateRoots = new Set<string>();

  const roots = points
    .filter((spot) => spot.parentKey === null)
    .sort((left, right) => {
      const a = stats.get(left.key);
      const b = stats.get(right.key);
      return (
        (b?.descendants ?? 0) - (a?.descendants ?? 0) ||
        (b?.children ?? 0) - (a?.children ?? 0) ||
        left.name.localeCompare(right.name) ||
        left.key.localeCompare(right.key)
      );
    });

  const seenCoordinates = new Set<string>();
  for (const root of roots) {
    if (coordinateQualityOf(root.lat, root.lon) !== "mapped") continue;
    const coordinate = `${root.lat},${root.lon}`;
    if (seenCoordinates.has(coordinate)) duplicateRoots.add(root.key);
    else seenCoordinates.add(coordinate);
  }

  /* A whole-degree point is a regional default and 0,0 is a missing value;
     neither is precise enough to place on the globe. The records stay in the
     catalogue and in search. */
  return points
    .filter((spot) => coordinateQualityOf(spot.lat, spot.lon) === "mapped")
    .map((spot) => {
      const hierarchy = stats.get(spot.key);
      const descendants = hierarchy?.descendants ?? 0;
      const children = hierarchy?.children ?? 0;
      let tier: SpotMapTier;

      if (duplicateRoots.has(spot.key)) {
        tier = "detail";
      } else if (spot.parentKey === null) {
        tier =
          descendants >= 20
            ? "major"
            : descendants >= 5
              ? "regional"
              : "local";
      } else if (children > 0) {
        tier = "subarea";
      } else {
        tier = "detail";
      }

      /* The marker's segments are the spot's own pie, from the same function
         the place page draws, so the map and the card cannot disagree. */
      const segments = spotMarkerSegments(spot.disciplines);

      return {
        type: "Feature" as const,
        properties: {
          slug: spot.slug,
          name: spot.name,
          kind: spot.kind,
          country: spot.country,
          tier,
          minZoom: tierConfig(tier).minZoom,
          isRoot: spot.parentKey === null,
          children,
          descendants,
          role: spotRoleLabel(spot, hierarchy),
          verified: spot.doabilityVerified,
          lead: spotMarkerLead(segments),
          split: segments.length > 1 ? 1 : 0,
          marker: segments.length > 1 ? spotMarkerIconKey(segments) : "",
        },
        geometry: {
          type: "Point" as const,
          coordinates: [spot.lon as number, spot.lat as number],
        },
      };
    });
}
