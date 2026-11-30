import type {
  ExperienceActivity,
  ExperiencePlaceKind,
  ExperienceTypeId,
} from "../types/experience";
import type { PlaceGeometry } from "../types/place";

export interface ExperienceTypeDefinition {
  id: ExperienceTypeId;
  label: string;
  description: string;
  activities: readonly ExperienceActivity[];
  primaryPlaceKinds: readonly ExperiencePlaceKind[];
  geometry: readonly PlaceGeometry["type"][];
  requiresRoute: boolean;
  /** Inactive types are defined contracts, never public categories yet. */
  active: boolean;
}

export const EXPERIENCE_TYPE_DEFINITIONS: readonly ExperienceTypeDefinition[] = [
  {
    id: "summit_objective",
    label: "Summit objective",
    description:
      "A recognized summit with a real identity and location. The approach is not claimed unless a source documents it.",
    activities: ["hiking", "mountaineering"],
    primaryPlaceKinds: ["peak"],
    geometry: ["Point"],
    requiresRoute: false,
    active: true,
  },
  {
    id: "summit_hike",
    label: "Summit hike",
    description:
      "A summit with a documented hiking approach. Distinct from the underlying mountain identity.",
    activities: ["hiking", "mountaineering"],
    primaryPlaceKinds: ["peak", "trail"],
    geometry: ["Point", "LineString"],
    requiresRoute: false,
    active: false,
  },
  {
    id: "scramble",
    label: "Scramble",
    description:
      "A named scrambling objective with a source-supported line or endpoint.",
    activities: ["scrambling", "mountaineering", "hiking"],
    primaryPlaceKinds: ["peak", "place"],
    geometry: ["LineString"],
    requiresRoute: true,
    active: false,
  },
  {
    id: "alpine_route",
    label: "Alpine route",
    description:
      "A technical alpine objective, separate from the summit it reaches.",
    activities: ["mountaineering"],
    primaryPlaceKinds: ["peak", "place"],
    geometry: ["LineString"],
    requiresRoute: true,
    active: false,
  },
  {
    id: "climbing_area",
    label: "Climbing area",
    description:
      "A named climbing area or sector that is a destination in its own right.",
    activities: [
      "rock_climbing",
      "bouldering",
      "ice_climbing",
      "mountaineering",
    ],
    primaryPlaceKinds: ["spot"],
    geometry: ["Point", "Polygon"],
    requiresRoute: false,
    active: true,
  },
  {
    id: "crag",
    label: "Crag",
    description: "A specific wall or crag, not automatically a route inventory.",
    activities: [
      "rock_climbing",
      "bouldering",
      "ice_climbing",
      "mountaineering",
    ],
    primaryPlaceKinds: ["spot"],
    geometry: ["Point", "Polygon"],
    requiresRoute: false,
    active: true,
  },
  {
    id: "bouldering_area",
    label: "Bouldering area",
    description:
      "A boulder field or group, not an individual problem catalogue.",
    activities: ["bouldering"],
    primaryPlaceKinds: ["spot"],
    geometry: ["Point", "Polygon"],
    requiresRoute: false,
    active: true,
  },
  {
    id: "route_objective",
    label: "Route objective",
    description:
      "A named route at a published crag or wall. A point at the wall is not a route line.",
    activities: ["rock_climbing"],
    primaryPlaceKinds: ["spot", "place"],
    geometry: ["Point"],
    requiresRoute: false,
    active: true,
  },
  {
    id: "day_hike",
    label: "Day hike",
    description:
      "A named trail or route that is a worthwhile outing, not a GIS connector.",
    activities: ["hiking"],
    primaryPlaceKinds: ["trail"],
    geometry: ["LineString"],
    requiresRoute: true,
    active: false,
  },
  {
    id: "backpacking_route",
    label: "Backpacking route",
    description:
      "A multi-day route with a sourced line and, where known, overnight stops.",
    activities: ["hiking", "backpacking", "camping"],
    primaryPlaceKinds: ["trail"],
    geometry: ["LineString"],
    requiresRoute: true,
    active: false,
  },
  {
    id: "campground",
    label: "Campground",
    description:
      "A managed overnight destination. Site counts and facilities support the page.",
    activities: ["camping"],
    primaryPlaceKinds: ["campground"],
    geometry: ["Point", "Polygon"],
    requiresRoute: false,
    active: false,
  },
  {
    id: "hut",
    label: "Hut",
    description: "A staffed, bookable or open hut stay, not a generic shelter.",
    activities: ["camping", "hiking"],
    primaryPlaceKinds: ["hut"],
    geometry: ["Point"],
    requiresRoute: false,
    active: false,
  },
  {
    id: "waterfall",
    label: "Waterfall",
    description:
      "A named waterfall with a destination identity and a reason to visit.",
    activities: ["sightseeing", "hiking"],
    primaryPlaceKinds: ["place"],
    geometry: ["Point"],
    requiresRoute: false,
    active: false,
  },
  {
    id: "gorge",
    label: "Gorge",
    description:
      "A named gorge or canyon visited as a destination, not a generic polygon.",
    activities: ["hiking", "sightseeing"],
    primaryPlaceKinds: ["place", "protected_area"],
    geometry: ["Point", "Polygon"],
    requiresRoute: false,
    active: false,
  },
  {
    id: "paddle_section",
    label: "Paddle section",
    description:
      "A documented recreational river or lake section, not the whole river designation.",
    activities: ["paddling"],
    primaryPlaceKinds: ["river_section"],
    geometry: ["LineString"],
    requiresRoute: true,
    active: false,
  },
  {
    id: "cave_trip",
    label: "Cave visit",
    description:
      "A cave with destination evidence and a visitor-facing signal. A mapped entrance alone is not a trip.",
    activities: ["caving", "sightseeing"],
    primaryPlaceKinds: ["cave"],
    geometry: ["Point"],
    requiresRoute: false,
    active: true,
  },
  {
    id: "scenic_destination",
    label: "Scenic destination",
    description:
      "A named viewpoint or landmark with a destination identity and source.",
    activities: ["sightseeing", "hiking"],
    primaryPlaceKinds: ["place", "protected_area"],
    geometry: ["Point", "Polygon"],
    requiresRoute: false,
    active: false,
  },
];

export const EXPERIENCE_TYPE_BY_ID = new Map<
  ExperienceTypeId,
  ExperienceTypeDefinition
>(
  EXPERIENCE_TYPE_DEFINITIONS.map((definition) => [
    definition.id,
    definition,
  ]),
);

export const ACTIVE_EXPERIENCE_TYPES = EXPERIENCE_TYPE_DEFINITIONS.filter(
  (definition) => definition.active,
);

export const EXPERIENCE_ACTIVITY_LABELS: Record<
  ExperienceActivity,
  string
> = {
  hiking: "Hiking",
  backpacking: "Backpacking",
  scrambling: "Scrambling",
  mountaineering: "Mountaineering",
  rock_climbing: "Rock climbing",
  bouldering: "Bouldering",
  ice_climbing: "Ice climbing",
  camping: "Camping",
  paddling: "Paddling",
  caving: "Caving",
  sightseeing: "Sightseeing",
};

export function experienceTypeLabel(id: ExperienceTypeId): string {
  return EXPERIENCE_TYPE_BY_ID.get(id)?.label ?? id;
}

export function experienceActivityLabel(activity: ExperienceActivity): string {
  return EXPERIENCE_ACTIVITY_LABELS[activity] ?? activity;
}
