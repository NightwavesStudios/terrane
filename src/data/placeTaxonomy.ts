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
    ["mountaineering", "hiking", "climbing"],
  ),
  type(
    "mountaineering",
    "massif",
    "Massif",
    "area",
    ["Polygon", "MultiPolygon", "Point"],
    ["name", "geometry", "country", "source"],
    "A grouped mountain mass that can contain multiple summits.",
    ["mountaineering", "hiking"],
  ),
  type(
    "mountaineering",
    "summit",
    "Summit",
    "summit",
    ["Point"],
    ["name", "geometry", "country", "source", "parent"],
    "A specific summit point; one mountain may publish several.",
    ["mountaineering", "hiking", "climbing"],
  ),
  type(
    "mountaineering",
    "scramble_route",
    "Scrambling route",
    "objective",
    ["LineString", "Point"],
    ["name", "geometry", "source"],
    "A named scrambling objective, separate from the mountain.",
    ["mountaineering", "hiking"],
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
    ["mountaineering", "hiking"],
  ),
  type(
    "mountaineering",
    "mountain_pass",
    "Mountain pass",
    "place",
    ["Point"],
    ["name", "geometry", "country", "source"],
    "A geographic pass, not automatically a hiking route.",
    ["mountaineering", "hiking"],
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
    ["mountaineering", "hiking"],
  ),
] as const;

const hikingTypes = [
  type(
    "hiking",
    "long_distance_trail",
    "Long-distance trail",
    "place",
    ["LineString", "MultiPolygon", "Polygon"],
    ["name", "geometry", "country", "source", "distance"],
    "The named trail identity, which may contain many sections.",
    ["hiking"],
  ),
  type(
    "hiking",
    "trail_system",
    "Trail system",
    "area",
    ["Polygon", "MultiPolygon", "Point"],
    ["name", "geometry", "country", "source"],
    "A managed network of trails, not one route.",
    ["hiking"],
  ),
  type(
    "hiking",
    "day_hike",
    "Day hike",
    "objective",
    ["LineString", "Point"],
    ["name", "geometry", "source", "distance"],
    "A specific day route, not the trail system it uses.",
    ["hiking"],
  ),
  type(
    "hiking",
    "multi_day_route",
    "Multi-day route",
    "objective",
    ["LineString"],
    ["name", "geometry", "source", "distance"],
    "A specific multi-day itinerary, not a long-distance trail identity.",
    ["hiking"],
  ),
  type(
    "hiking",
    "loop_or_traverse",
    "Loop or traverse",
    "objective",
    ["LineString"],
    ["name", "geometry", "source", "distance"],
    "A route shape; it remains an objective at a place.",
    ["hiking"],
  ),
  type(
    "hiking",
    "trail_section",
    "Trail section",
    "section",
    ["LineString"],
    ["name", "geometry", "source", "section_of", "distance"],
    "A named section of a longer trail or system.",
    ["hiking"],
  ),
  type(
    "hiking",
    "trailhead",
    "Trailhead",
    "access",
    ["Point"],
    ["name", "geometry", "source", "trailhead_of"],
    "An access point, not a route or a destination.",
    ["hiking"],
  ),
] as const;

const campingTypes = [
  type(
    "camping",
    "campsite",
    "Campsite",
    "place",
    ["Point", "Polygon"],
    ["name", "geometry", "country", "source"],
    "One established or backcountry site, not the whole campground.",
  ),
  type(
    "camping",
    "campground",
    "Campground",
    "area",
    ["Point", "Polygon"],
    ["name", "geometry", "country", "source"],
    "A managed collection of campsites.",
  ),
  type(
    "camping",
    "backcountry_campsite",
    "Backcountry campsite",
    "place",
    ["Point"],
    ["name", "geometry", "country", "source", "access_note"],
    "A site away from road access; access is not assumed.",
  ),
  type(
    "camping",
    "dispersed_camping_area",
    "Dispersed camping area",
    "area",
    ["Polygon", "Point"],
    ["name", "geometry", "country", "source", "access_note"],
    "An area where dispersed camping is allowed, not a single site.",
  ),
  type(
    "camping",
    "mountain_hut",
    "Mountain hut",
    "place",
    ["Point"],
    ["name", "geometry", "country", "source", "access_note"],
    "A staffed or bookable hut, distinct from a shelter.",
  ),
  type(
    "camping",
    "shelter",
    "Shelter",
    "place",
    ["Point"],
    ["name", "geometry", "country", "source"],
    "A basic shelter; capacity and services remain unknown unless sourced.",
  ),
  type(
    "camping",
    "bothy",
    "Bothy",
    "place",
    ["Point"],
    ["name", "geometry", "country", "source", "access_note"],
    "An open shelter, typically in the UK; not a campsite.",
  ),
  type(
    "camping",
    "backpacking_destination",
    "Backpacking destination",
    "place",
    ["Point", "Polygon"],
    ["name", "geometry", "country", "source"],
    "A destination for an overnight trip, not a single campsite.",
  ),
  type(
    "camping",
    "overnight_stop",
    "Overnight stop",
    "place",
    ["Point"],
    ["name", "geometry", "country", "source", "access_note"],
    "A practical stopping point on a longer route.",
  ),
] as const;

const naturalLandmarkTypes = [
  type(
    "natural_landmark",
    "waterfall",
    "Waterfall",
    "place",
    ["Point", "LineString"],
    ["name", "geometry", "country", "source"],
    "A named waterfall or cascade.",
  ),
  type(
    "natural_landmark",
    "lake",
    "Lake",
    "place",
    ["Polygon", "MultiPolygon", "Point"],
    ["name", "geometry", "country", "source"],
    "A named lake or loch, not every minor pond.",
  ),
  type(
    "natural_landmark",
    "canyon",
    "Canyon",
    "place",
    ["Polygon", "MultiPolygon", "Point"],
    ["name", "geometry", "country", "source"],
    "A named canyon or gorge system.",
  ),
  type(
    "natural_landmark",
    "gorge",
    "Gorge",
    "place",
    ["Polygon", "MultiPolygon", "Point"],
    ["name", "geometry", "country", "source"],
    "A named gorge, distinct from a river section.",
  ),
  type(
    "natural_landmark",
    "natural_arch",
    "Natural arch",
    "place",
    ["Point", "Polygon"],
    ["name", "geometry", "country", "source"],
    "A named natural arch or bridge.",
  ),
  type(
    "natural_landmark",
    "geological_formation",
    "Geological formation",
    "place",
    ["Point", "Polygon"],
    ["name", "geometry", "country", "source"],
    "A distinctive formation, not a generic rock.",
  ),
  type(
    "natural_landmark",
    "scenic_overlook",
    "Scenic overlook",
    "place",
    ["Point"],
    ["name", "geometry", "country", "source"],
    "A viewpoint with a named destination identity.",
  ),
] as const;

const waterTypes = [
  type(
    "water",
    "whitewater_run",
    "Whitewater run",
    "objective",
    ["LineString"],
    ["name", "geometry", "source", "distance", "grade"],
    "A navigable run; the river and access points remain separate.",
  ),
  type(
    "water",
    "kayaking_destination",
    "Kayaking destination",
    "area",
    ["Point", "Polygon", "LineString"],
    ["name", "geometry", "country", "source"],
    "A destination area, not a route or an access point.",
  ),
  type(
    "water",
    "canoe_route",
    "Canoe route",
    "objective",
    ["LineString"],
    ["name", "geometry", "source", "distance"],
    "A canoe itinerary, distinct from the river section.",
  ),
  type(
    "water",
    "paddling_route",
    "Paddling route",
    "objective",
    ["LineString"],
    ["name", "geometry", "source", "distance"],
    "A paddling itinerary; craft and difficulty remain unknown unless sourced.",
  ),
  type(
    "water",
    "swimming_hole",
    "Swimming hole",
    "place",
    ["Point"],
    ["name", "geometry", "country", "source", "access_note"],
    "A named swimming place; no safety or water-quality claim.",
  ),
  type(
    "water",
    "water_recreation_area",
    "Water recreation area",
    "area",
    ["Polygon", "Point"],
    ["name", "geometry", "country", "source"],
    "A managed area, not a specific route or access point.",
  ),
  type(
    "water",
    "river_section",
    "River section",
    "section",
    ["LineString"],
    ["name", "geometry", "country", "source", "section_of"],
    "A river segment; put-ins and take-outs are separate access records.",
  ),
  type(
    "water",
    "water_access_point",
    "Water access point",
    "access",
    ["Point"],
    ["name", "geometry", "country", "source", "access_note"],
    "A put-in, take-out or entry point, not a route.",
  ),
] as const;

const cavingTypes = [
  type(
    "caving",
    "cave",
    "Cave",
    "place",
    ["Point", "Polygon"],
    ["name", "geometry", "country", "source"],
    "A named cave identity, distinct from each entrance.",
  ),
  type(
    "caving",
    "cave_system",
    "Cave system",
    "area",
    ["Point", "Polygon", "MultiPolygon"],
    ["name", "geometry", "country", "source"],
    "A grouped system; grouping is evidence-based, not a survey claim.",
  ),
  type(
    "caving",
    "cave_entrance",
    "Cave entrance",
    "entrance",
    ["Point"],
    ["name", "geometry", "country", "source", "entrance_of"],
    "A mapped entrance, not the cave or a recreational destination.",
  ),
  type(
    "caving",
    "cave_region",
    "Cave region",
    "area",
    ["Polygon", "Point"],
    ["name", "geometry", "country", "source"],
    "A geographic grouping of caves, not a cave system.",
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
  {
    id: "hiking",
    label: "Trails & hiking",
    summary: "Trail identities, routes, sections and access points.",
    types: hikingTypes,
  },
  {
    id: "camping",
    label: "Camping & backpacking",
    summary: "Sites, campgrounds, backcountry areas, huts and shelters.",
    types: campingTypes,
  },
  {
    id: "natural_landmark",
    label: "Natural landmarks",
    summary: "Selective waterfalls, lakes, canyons, arches and overlooks.",
    types: naturalLandmarkTypes,
  },
  {
    id: "water",
    label: "Water-based recreation",
    summary: "Runs, routes, river sections and separate access points.",
    types: waterTypes,
  },
  {
    id: "caving",
    label: "Caving",
    summary: "Caves, systems, entrances and cave regions.",
    types: cavingTypes,
  },
];

export const PLACE_TYPES: readonly PlaceTypeDefinition[] =
  DISCIPLINE_TAXONOMY.flatMap((discipline) => discipline.types);

export const PLACE_TYPE_BY_ID = new Map(
  PLACE_TYPES.map((definition) => [definition.id, definition]),
);
