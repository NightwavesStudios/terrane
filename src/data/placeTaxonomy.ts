import type {
  GeometryType,
  PlaceDiscipline,
  PlaceIdentityKind,
  PlaceRequirement,
} from "../types/place";

/**
 * The proposed taxonomy. It is deliberately separate from the production
 * catalogue: no type becomes a public tab or map layer until sourced records
 * exist and pass review.
 */
export interface PlaceTypeDefinition {
  id: string;
  label: string;
  family: PlaceDiscipline;
  /** A record can belong to more than one family. */
  disciplines: readonly PlaceDiscipline[];
  identityKind: PlaceIdentityKind;
  geometry: readonly GeometryType[];
  requires: readonly PlaceRequirement[];
  description: string;
}

export interface DisciplineDefinition {
  id: PlaceDiscipline;
  label: string;
  summary: string;
  types: readonly PlaceTypeDefinition[];
}

function type(
  family: PlaceDiscipline,
  id: string,
  label: string,
  identityKind: PlaceIdentityKind,
  geometry: readonly GeometryType[],
  requires: readonly PlaceRequirement[],
  description: string,
  disciplines: readonly PlaceDiscipline[] = [family],
): PlaceTypeDefinition {
  return {
    id,
    label,
    family,
    disciplines,
    identityKind,
    geometry,
    requires,
    description,
  };
}

const climbingTypes = [
  type(
    "climbing",
    "climbing_area",
    "Climbing area",
    "area",
    ["Point", "Polygon"],
    ["name", "geometry", "country", "source"],
    "A published climbing area with child crags or sub-areas.",
  ),
  type(
    "climbing",
    "climbing_sub_area",
    "Climbing sub-area",
    "area",
    ["Point", "Polygon"],
    ["name", "geometry", "country", "source", "parent"],
    "A source-published sector, wall group or boulder area below an area.",
  ),
  type(
    "climbing",
    "crag",
    "Crag",
    "place",
    ["Point", "Polygon"],
    ["name", "geometry", "country", "source"],
    "A climbing destination or wall, not automatically a route.",
  ),
  type(
    "climbing",
    "boulder_area",
    "Bouldering area",
    "area",
    ["Point", "Polygon"],
    ["name", "geometry", "country", "source"],
    "A boulder field or group, distinct from an individual problem.",
  ),
  type(
    "climbing",
    "climbing_route",
    "Climbing route",
    "objective",
    ["LineString", "Point"],
    ["name", "geometry", "source", "grade"],
    "An activity objective at a crag; never the crag's identity.",
  ),
] as const;

const mountaineeringTypes = [
  type(
    "mountaineering",
    "mountain",
    "Mountain",
    "place",
    ["Point", "Polygon"],
    ["name", "geometry", "country", "source"],
    "The geographic mountain identity; it can hold several summits.",
    ["mountaineering", "climbing"],
  ),
  type(
    "mountaineering",
    "massif",
    "Massif",
    "area",
    ["Polygon", "MultiPolygon", "Point"],
    ["name", "geometry", "country", "source"],
    "A grouped mountain mass that can contain multiple summits.",
    ["mountaineering"],
  ),
  type(
    "mountaineering",
    "summit",
    "Summit",
    "summit",
    ["Point"],
    ["name", "geometry", "country", "source", "parent"],
    "A specific summit point; one mountain may publish several.",
    ["mountaineering", "climbing"],
  ),
  type(
    "mountaineering",
    "scramble_route",
    "Scrambling route",
    "objective",
    ["LineString", "Point"],
    ["name", "geometry", "source"],
    "A named scrambling objective, separate from the mountain.",
    ["mountaineering"],
  ),
  type(
    "mountaineering",
    "alpine_route",
    "Alpine route",
    "objective",
    ["LineString", "Point"],
    ["name", "geometry", "source", "grade"],
    "A technical alpine objective, separate from the summit.",
    ["mountaineering", "climbing"],
  ),
  type(
    "mountaineering",
    "ridge_traverse",
    "Ridge traverse",
    "objective",
    ["LineString"],
    ["name", "geometry", "source", "distance"],
    "A traversing objective along a ridge, not a single summit.",
    ["mountaineering"],
  ),
  type(
    "mountaineering",
    "mountain_pass",
    "Mountain pass",
    "place",
    ["Point"],
    ["name", "geometry", "country", "source"],
    "A geographic pass, not automatically an ascent route.",
    ["mountaineering"],
  ),
  type(
    "mountaineering",
    "mountaineering_objective",
    "Mountaineering objective",
    "objective",
    ["Point", "LineString"],
    ["name", "geometry", "source"],
    "An activity objective that is not identical to a mountain or summit.",
    ["mountaineering"],
  ),
  type(
    "mountaineering",
    "technical_approach",
    "Technical approach",
    "objective",
    ["LineString"],
    ["name", "geometry", "source"],
    "An approach objective, not a summit or a trail.",
    ["mountaineering"],
  ),
] as const;

export const DISCIPLINE_TAXONOMY: readonly DisciplineDefinition[] = [
  {
    id: "climbing",
    label: "Climbing",
    summary: "Areas, crags and boulder areas; routes remain objectives.",
    types: climbingTypes,
  },
  {
    id: "mountaineering",
    label: "Scrambling & mountaineering",
    summary: "Mountains, summits, passes and alpine objectives.",
    types: mountaineeringTypes,
  },
];

export const PLACE_TYPES: readonly PlaceTypeDefinition[] =
  DISCIPLINE_TAXONOMY.flatMap((discipline) => discipline.types);

export const PLACE_TYPE_BY_ID = new Map(
  PLACE_TYPES.map((definition) => [definition.id, definition]),
);
