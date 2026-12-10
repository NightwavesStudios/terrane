import { useEffect, useMemo, useRef, useState } from "react";
import {
  AttributionControl,
  LngLat,
  Map as MapLibreMap,
  NavigationControl,
  setWorkerUrl,
  type GeoJSONSource,
  type IControl,
} from "maplibre-gl";
import type { CaveSystem } from "../lib/caves";
import type { AlpineObjective } from "../lib/alpine";
import type { ClimbingSpot, SpotDiscipline } from "../lib/climbingSpots";
import type { FerrataRoute } from "../lib/ferrata";
import {
  ACTIVITY_DEFINITIONS,
  ACTIVITY_GROUPS,
  ACTIVITY_GROUP_DEFINITIONS,
  type ActivityGroupId,
  type ActivityId,
  type ActivityMapPlace,
} from "../types/activity";
import type { Peak } from "../types/geography";
import type { TrailGeometry, TrailRoute } from "../lib/activityTrails";
import type { UserLocation } from "../types/location";
import type { Units } from "../lib/format";
import maplibreWorkerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?url";
import "maplibre-gl/dist/maplibre-gl.css";
import {
  boundsCenter,
  boundsFitZoom,
  boundsOfPoints,
  clusterDiscoveryZoom,
  peakFocusPadding,
  peakFocusZoom,
  selectionZoom,
  worldZoom,
  type GeoBounds,
} from "../lib/camera";
import {
  buildActivityFeatures,
  type ActivityFeature,
} from "../map/activityFeatures";
import {
  buildOverviewFeatures,
  OVERVIEW_CATEGORIES,
  type OverviewFeature,
} from "../map/overviewFeatures";
import {
  OVERVIEW_PIE_PIXEL_RATIO,
  OVERVIEW_PIE_PREFIX,
  overviewCategoryColor,
  overviewPieIconSize,
  overviewPieImage,
} from "../map/overviewClusterIcon";
import { buildCaveFeatures } from "../map/caveFeatures";
import { buildTrailFeatures } from "../map/trailFeatures";
import { buildPeakFeatures, PEAK_MAP_TIERS } from "../map/peakFeatures";
import { buildSpotFeatures, SPOT_MAP_TIERS } from "../map/spotFeatures";
import { SPOT_MARKER_PREFIX, SPOT_MARKER_PIXEL_RATIO, spotMarkerIconSize, spotMarkerImage } from "../map/spotMarkerIcon";
import {
  CLIMBING_LAYER_COLORS,
  CLIMBING_MARKER_COLORS,
  CLIMBING_MARKER_DISCIPLINES,
  CLIMBING_MARKER_FALLBACK,
} from "../lib/spotMarker";
import { createStyle, peakLabelField } from "../map/style";
import { buildUserLocationFeatures } from "../map/userLocation";

setWorkerUrl(maplibreWorkerUrl);

const WORLD: [number, number] = [12, 22];

/**
 * The old camera's height ramp: the wider the view, the more the relief has to
 * be stretched to read as height at all.
 */
function terrainExaggeration(zoom: number): number {
  const stops: [number, number][] = [
    [0, 2.8],
    [3, 2.6],
    [6, 2.2],
    [9, 1.85],
    [12, 1.6],
    [14, 1.45],
  ];
  if (zoom <= stops[0][0]) return stops[0][1];
  for (let i = 1; i < stops.length; i += 1) {
    const [z0, v0] = stops[i - 1];
    const [z1, v1] = stops[i];
    if (zoom <= z1) return v0 + ((zoom - z0) / (z1 - z0)) * (v1 - v0);
  }
  return stops[stops.length - 1][1];
}

const PEAK_CLUSTER_LAYERS = PEAK_MAP_TIERS.map(
  (tier) => `peak-clusters-${tier.id}`,
);
const PEAK_HIT_LAYERS = PEAK_MAP_TIERS.map((tier) => `peak-hit-${tier.id}`);
const PEAK_LABEL_LAYERS = PEAK_MAP_TIERS.map(
  (tier) => `peak-labels-${tier.id}`,
);

function applyPeakLabelUnits(map: MapLibreMap, units: Units) {
  for (const layer of PEAK_LABEL_LAYERS) {
    if (!map.getLayer(layer)) continue;
    map.setLayoutProperty(layer, "text-field", peakLabelField(units));
  }
}

const PEAK_LAYERS = PEAK_MAP_TIERS.flatMap((tier) => [
  `peak-clusters-${tier.id}`,
  `peak-cluster-count-${tier.id}`,
  `peak-point-halo-${tier.id}`,
  `peak-points-${tier.id}`,
  `peak-hit-${tier.id}`,
  `peak-labels-${tier.id}`,
]);

/** Anchors the spot and cave layers below the summit layers. */
const FIRST_PEAK_LAYER = `peak-clusters-${PEAK_MAP_TIERS[0].id}`;

const SPOT_LAYERS = SPOT_MAP_TIERS.flatMap((tier) => [
  `spot-clusters-${tier.id}`,
  `spot-cluster-count-${tier.id}`,
  `spot-points-${tier.id}`,
  `spot-split-${tier.id}`,
  `spot-hit-${tier.id}`,
]);

const CAVE_LAYERS = [
  "cave-clusters",
  "cave-cluster-count",
  "cave-points",
  "cave-hit",
] as const;

const NO_TRAILS: TrailGeometry[] = [];
const NO_ROUTES: TrailRoute[] = [];

const TRAIL_SOURCE = "activity-trails";

/* Three zoom levels, from the widest camera to the closest: one combined pie
   per region, then the seven broad activity types grouped separately for two
   zoom steps, then every record drawn individually. Every record is
   represented at every level, either inside a cluster or as its own dot.

   The boundaries are anchored to the opening globe rather than to fixed zoom
   numbers: the camera's opening zoom depends on the stage. One zoom step in
   leaves the combined pies for the seven type groups; two more steps leave the
   groups for individual dots. One step back out re-forms the groups, and one
   more re-forms the pies. */
interface MapBands {
  /** Pies end here and the seven activity-type groups take over. */
  overview: number;
  /** Type groups end here and every record is drawn individually. */
  category: number;
  /** Individual records start here, on the same boundary as `category`. */
  detail: number;
  /**
   * The last source tile zoom that clusters. MapLibre rounds a GeoJSON
   * source's clusterMaxZoom to a whole zoom and superclusters per tile, so
   * this is the first type-group level's tile zoom plus one: records stay
   * clustered through both group steps and uncluster on the individual step.
   */
  clusterMaxZoom: number;
}

const MAP_BANDS = new WeakMap<MapLibreMap, MapBands>();
const DEFAULT_BANDS: MapBands = {
  overview: 3,
  category: 5,
  detail: 5,
  clusterMaxZoom: 4,
};

function bandsFor(map: MapLibreMap): MapBands {
  return MAP_BANDS.get(map) ?? DEFAULT_BANDS;
}

/* Step boundaries sit a hair below the nominal zoom. A zoom control's +1
   lands on the nominal value minus an ulp, which otherwise leaves the pie
   layer visible and the type-group layer hidden at exactly one step in. */
const BAND_EPSILON = 0.001;

/* One combined-pie step, then two grouped steps before individual records. */
const GROUP_BAND_STEPS = 2;

function bandsAtWorldZoom(world: number): MapBands {
  const groupStart = world + 1 - BAND_EPSILON;
  const individualStart = world + 1 + GROUP_BAND_STEPS - BAND_EPSILON;
  return {
    overview: groupStart,
    category: individualStart,
    detail: individualStart,
    clusterMaxZoom: Math.floor(world + GROUP_BAND_STEPS),
  };
}

/* The pie is the marker, so the radius has to clear it: points closer than
   this share a pie. The split itself is driven by the band above, not by the
   radius, so a generous world radius never delays the one-step split. */
const OVERVIEW_CLUSTER_RADIUS = 64;
const CATEGORY_CLUSTER_RADIUS = 18;
const DETAIL_CLUSTER_RADIUS = 14;

const OVERVIEW_SOURCE = "activity-overview";
const OVERVIEW_LAYERS = [
  "activity-overview-clusters",
  "activity-overview-pie",
  "activity-overview-count",
  "activity-overview-points",
] as const;

const DISCIPLINE_GROUP = Object.fromEntries(
  ACTIVITY_DEFINITIONS.map((discipline) => [discipline.id, discipline.group]),
) as Record<ActivityId, ActivityGroupId>;
const DISCIPLINE_LABELS = Object.fromEntries(
  ACTIVITY_DEFINITIONS.map((discipline) => [discipline.id, discipline.label]),
) as Record<ActivityId, string>;
const DISCIPLINE_IDS = ACTIVITY_DEFINITIONS.filter(
  (discipline) => !("hidden" in discipline && discipline.hidden),
).map((discipline) => discipline.id);

function disciplineLayerIds(discipline: ActivityId) {
  return {
    clusters: `activity-discipline-${discipline}-clusters`,
    clusterCount: `activity-discipline-${discipline}-count`,
    points: `activity-discipline-${discipline}-points`,
    labels: `activity-discipline-${discipline}-labels`,
  } as const;
}



const TRAIL_DIFFICULTY_PAINT = [
  "match",
  ["get", "difficulty"],
  "easy",
  "#79c68a",
  "intermediate",
  "#63a9dd",
  "advanced",
  "#d8b567",
  "expert",
  "#d97272",
  "#b9a7e6",
] as const;

const ACTIVITY_GROUP_IDS = ACTIVITY_GROUPS;

const ACTIVITY_COLORS = Object.fromEntries(
  ACTIVITY_GROUP_DEFINITIONS.map((group) => [group.id, group.color]),
) as Record<ActivityGroupId, string>;

/* One colour per main category. The point colour is the taxonomy's swatch;
   clusters use a darker and lighter shade of the same hue. */
const ACTIVITY_STYLES: Record<
  ActivityGroupId,
  { point: string; cluster: string; clusterLarge: string; clusterHalo: string }
> = {
  climbing: {
    point: ACTIVITY_COLORS.climbing,
    cluster: "#a8633f",
    clusterLarge: "#efb99b",
    clusterHalo: "rgba(227, 155, 115, 0.45)",
  },
  "mountains-trails": {
    point: ACTIVITY_COLORS["mountains-trails"],
    cluster: "#568f73",
    clusterLarge: "#a8d8b8",
    clusterHalo: "rgba(139, 201, 165, 0.45)",
  },
  caving: {
    point: ACTIVITY_COLORS.caving,
    cluster: "#7f68b8",
    clusterLarge: "#d0c3f2",
    clusterHalo: "rgba(185, 167, 230, 0.45)",
  },
  water: {
    point: ACTIVITY_COLORS.water,
    cluster: "#3d639c",
    clusterLarge: "#93b3e3",
    clusterHalo: "rgba(95, 143, 206, 0.45)",
  },
  "cycling-riding": {
    point: ACTIVITY_COLORS["cycling-riding"],
    cluster: "#9a7838",
    clusterLarge: "#e3c98e",
    clusterHalo: "rgba(216, 181, 103, 0.45)",
  },
  "snow-ice": {
    point: ACTIVITY_COLORS["snow-ice"],
    cluster: "#5d7fa6",
    clusterLarge: "#c6dcf0",
    clusterHalo: "rgba(169, 199, 230, 0.45)",
  },
  air: {
    point: ACTIVITY_COLORS.air,
    cluster: "#a5688e",
    clusterLarge: "#efc4da",
    clusterHalo: "rgba(224, 162, 196, 0.45)",
  },
};

/* Every cluster source carries its published point total. All rendered POIs
   are one catalogue tier: solid category fill, no hollow or outline state. */
const POI_CLUSTER_PROPERTIES = {
  verified: ["+", ["case", ["get", "verified"], 1, 0]],
} as Record<string, [unknown, unknown]>;

function clusterCountField(): never {
  return ["get", "point_count_abbreviated"] as unknown as never;
}

/* One published catalogue: every point uses its category fill, with no
   border or hollow treatment. */
function poiPointPaint(color: string, radius: number): never {
  return {
    "circle-color": color,
    "circle-radius": radius,
    "circle-stroke-width": 0,
    "circle-opacity": 0.94,
  } as unknown as never;
}

/* The solid marker colour of a one-discipline spot. The four colours live in
   `lib/spotMarker`, so the map, the legend, the card and the page read one
   list; a spot whose styles fold into none of the four keeps the climbing
   category colour instead of inventing a fifth discipline. */
const SPOT_LEAD_COLOR = [
  "match",
  ["get", "lead"],
  ...CLIMBING_MARKER_DISCIPLINES.flatMap((discipline) => [
    discipline,
    CLIMBING_MARKER_COLORS[discipline],
  ]),
  CLIMBING_MARKER_FALLBACK,
] as unknown as never;

function activityLayerIds(group: ActivityGroupId) {
  return {
    clusters: `activity-${group}-clusters`,
    clusterCount: `activity-${group}-cluster-count`,
    bandPoints: `activity-${group}-band-points`,
    points: `activity-${group}-points`,
    hit: `activity-${group}-hit`,
    labels: `activity-${group}-labels`,
  } as const;
}

const ACTIVITY_LAYERS = ACTIVITY_GROUP_IDS.flatMap((group) =>
  Object.values(activityLayerIds(group)),
);

const OVERVIEW_CATEGORY_COLORS = OVERVIEW_CATEGORIES.map(overviewCategoryColor);

const OVERVIEW_POINT_COLOR = [
  "match",
  ["get", "category"],
  ...OVERVIEW_CATEGORIES.flatMap((category, index) => [
    category,
    OVERVIEW_CATEGORY_COLORS[index],
  ]),
  "#cfe0e8",
] as unknown as never;

/* One bit per category, in OVERVIEW_CATEGORIES order, so the missing-image
   resolver can draw the exact pie a cluster needs. */
const OVERVIEW_PIE_ICON = [
  "concat",
  OVERVIEW_PIE_PREFIX,
  ...OVERVIEW_CATEGORIES.map((_, index) => [
    "case",
    [">", ["coalesce", ["get", `c${index}`], 0], 0],
    "1",
    "0",
  ]),
] as unknown as never;

const OVERVIEW_CLUSTER_PROPERTIES = Object.fromEntries(
  OVERVIEW_CATEGORIES.map((category, index) => [
    `c${index}`,
    ["+", ["case", ["==", ["get", "category"], category], 1, 0]],
  ]),
) as Record<string, [unknown, unknown]>;

/**
 * Hide or show the whole POI stack. A category toggle only changes a handful
 * of layers, but clearing every category changes 70+. Setting those one by one
 * made a large desktop map spend seconds rebuilding the style while the click
 * was still being handled. A single style diff keeps that operation atomic.
 */
function applyPoiLayerVisibility(
  map: MapLibreMap,
  updates: Map<string, "visible" | "none">,
) {
  const changed = [...updates].filter(([layer, desired]) => {
    if (!map.getLayer(layer)) return false;
    const current = map.getLayoutProperty(layer, "visibility") ?? "visible";
    return current !== desired;
  });
  if (!changed.length) return;

  if (changed.length < 12) {
    for (const [layer, desired] of changed) {
      map.setLayoutProperty(layer, "visibility", desired);
    }
    return;
  }

  const style = map.getStyle();
  for (const layer of style.layers) {
    const desired = updates.get(layer.id);
    if (!desired) continue;
    (layer as { layout?: Record<string, unknown> }).layout = {
      ...((layer as { layout?: Record<string, unknown> }).layout ?? {}),
      visibility: desired,
    };
  }
  map.setStyle(style, { diff: true });
}

const USER_LOCATION_LAYERS = [
  "user-location-accuracy",
  "user-location-outline",
  "user-location-halo",
  "user-location-dot",
  "user-location-label",
] as const;

/** Draw the current fix and its honest accuracy circle, or clear both. */
function ensureUserLocationLayers(
  map: MapLibreMap,
  location: UserLocation | null,
) {
  if (!location) {
    for (const layer of [...USER_LOCATION_LAYERS].reverse()) {
      if (map.getLayer(layer)) map.removeLayer(layer);
    }
    if (map.getSource("user-location")) map.removeSource("user-location");
    return;
  }

  const data = {
    type: "FeatureCollection" as const,
    features: buildUserLocationFeatures(location),
  };
  const existing = map.getSource("user-location") as GeoJSONSource | undefined;
  if (existing) {
    existing.setData(data);
    return;
  }

  map.addSource("user-location", { type: "geojson", data });

  map.addLayer({
    id: "user-location-accuracy",
    type: "fill",
    source: "user-location",
    filter: ["==", ["get", "kind"], "accuracy"],
    paint: {
      "fill-color": "#8fd7ff",
      "fill-opacity": 0.12,
    },
  });

  map.addLayer({
    id: "user-location-outline",
    type: "line",
    source: "user-location",
    filter: ["==", ["get", "kind"], "accuracy"],
    paint: {
      "line-color": "rgba(143, 215, 255, 0.55)",
      "line-width": 1,
    },
  });

  map.addLayer({
    id: "user-location-halo",
    type: "circle",
    source: "user-location",
    filter: ["==", ["get", "kind"], "point"],
    paint: {
      "circle-color": "rgba(124, 224, 192, 0.2)",
      "circle-radius": 15,
      "circle-stroke-width": 1,
      "circle-stroke-color": "rgba(124, 224, 192, 0.55)",
    },
  });

  map.addLayer({
    id: "user-location-dot",
    type: "circle",
    source: "user-location",
    filter: ["==", ["get", "kind"], "point"],
    paint: {
      "circle-color": "#bff6e6",
      "circle-radius": 5.5,
      "circle-stroke-width": 2,
      "circle-stroke-color": "#05070c",
    },
  });

  map.addLayer({
    id: "user-location-label",
    type: "symbol",
    source: "user-location",
    filter: ["==", ["get", "kind"], "point"],
    layout: {
      "text-field": "You",
      "text-font": ["Noto Sans Bold"],
      "text-size": 10,
      "text-offset": [0, 1.5],
      "text-anchor": "top",
      "text-allow-overlap": true,
    },
    paint: {
      "text-color": "#dff8f0",
      "text-halo-color": "#05070c",
      "text-halo-width": 2,
    },
  });
}

/**
 * Add the climbing spot sources in data tiers. Every tier is shown from the
 * first type-group level onward, so no record drops out between the combined
 * pie and the individual-dot level. Each tier is still a separate clustered
 * source so a cluster count only counts its own tier. All 52,485 published
 * records remain searchable; the 142 blocked source rows have no public page.
 * The tiers change clustering, not publication.
 */
function ensureSpotLayers(map: MapLibreMap, spots: ClimbingSpot[]) {
  if (!spots.length) return;
  const bands = bandsFor(map);
  const features = buildSpotFeatures(spots);
  const before = map.getLayer(FIRST_PEAK_LAYER)
    ? FIRST_PEAK_LAYER
    : undefined;

  for (const tier of SPOT_MAP_TIERS) {
    const sourceId = `spots-${tier.id}`;
    const minzoom = bands.overview;
    const pointMinzoom = minzoom;
    const data = {
      type: "FeatureCollection" as const,
      features: features.filter(
        (feature) => feature.properties.tier === tier.id,
      ),
    };
    const existing = map.getSource(sourceId) as GeoJSONSource | undefined;
    if (existing) {
      existing.setData(data);
      continue;
    }

    map.addSource(sourceId, {
      type: "geojson",
      data,
      cluster: true,
      clusterMaxZoom: bands.clusterMaxZoom,
      clusterRadius:
        tier.id === "detail"
          ? DETAIL_CLUSTER_RADIUS
          : CATEGORY_CLUSTER_RADIUS,
      clusterProperties: POI_CLUSTER_PROPERTIES,
    });

    const clusterLayer = `spot-clusters-${tier.id}`;
    const countLayer = `spot-cluster-count-${tier.id}`;
    const pointLayer = `spot-points-${tier.id}`;
    const splitLayer = `spot-split-${tier.id}`;
    const hitLayer = `spot-hit-${tier.id}`;

    map.addLayer(
      {
        id: clusterLayer,
        type: "circle",
        source: sourceId,
        minzoom,
        filter: ["has", "point_count"],
        paint: {
          "circle-color": [
            "step",
            ["get", "point_count"],
            "#b0714e",
            50,
            "#c98a63",
            200,
            "#efb99b",
          ],
          "circle-radius": [
            "step",
            ["get", "point_count"],
            10,
            50,
            13,
            200,
            17,
          ],
          "circle-stroke-width": 0,
          "circle-opacity": 0.9,
        },
      },
      before,
    );

    map.addLayer(
      {
        id: countLayer,
        type: "symbol",
        source: sourceId,
        minzoom,
        filter: ["has", "point_count"],
        layout: {
          "text-field": clusterCountField(),
          "text-font": ["Noto Sans Bold"],
          "text-size": 9,
          "text-allow-overlap": true,
        },
        paint: { "text-color": "#05070c" },
      },
      before,
    );

    /* One discipline is one solid circle in that discipline's colour. This is
       the whole marker for most places, and a circle is the cheapest thing a
       GPU can draw, so the bulk of the layer stays as it was. */
    map.addLayer(
      {
        id: pointLayer,
        type: "circle",
        source: sourceId,
        minzoom: pointMinzoom,
        filter: [
          "all",
          ["!", ["has", "point_count"]],
          ["==", ["get", "split"], 0],
        ],
        paint: {
          "circle-color": SPOT_LEAD_COLOR,
          "circle-radius": tier.id === "detail" ? 2.6 : 3.6,
          "circle-stroke-width": 0.6,
          "circle-stroke-color": "rgba(5, 7, 12, 0.85)",
          "circle-opacity": 0.94,
        },
      },
      before,
    );

    /* More than one discipline is one generated pie image per share split,
       asked for by name the first time it is drawn. The icon is generated at
       the zoom levels where points are visible at all — from the first
       unclustered zoom, not at the world view where points are inside a
       cluster. */
    map.addLayer(
      {
        id: splitLayer,
        type: "symbol",
        source: sourceId,
        minzoom: pointMinzoom,
        filter: [
          "all",
          ["!", ["has", "point_count"]],
          ["==", ["get", "split"], 1],
        ],
        layout: {
          "icon-image": ["get", "marker"],
          "icon-size": [
            "interpolate",
            ["linear"],
            ["zoom"],
            4,
            spotMarkerIconSize(9),
            9,
            spotMarkerIconSize(11),
            13,
            spotMarkerIconSize(13),
          ],
          "icon-allow-overlap": true,
          "icon-ignore-placement": true,
          "icon-padding": 0,
        },
      },
      before,
    );

    map.addLayer(
      {
        id: hitLayer,
        type: "circle",
        source: sourceId,
        minzoom: pointMinzoom,
        filter: ["!", ["has", "point_count"]],
        paint: {
          "circle-color": "rgba(5, 7, 12, 0.01)",
          "circle-radius": 10,
        },
      },
      before,
    );

            for (const layer of [clusterLayer, splitLayer, hitLayer]) {
      map.on("mouseenter", layer, () => {
        map.getCanvas().style.cursor = "pointer";
      });
      map.on("mouseleave", layer, () => {
        map.getCanvas().style.cursor = "";
      });
    }
  }
}

/**
 * Add the cave record source once, below the climbing spots and summits. Caves
 * are off by default and only load when the layer, the cave catalogue or
 * Discover asks for them, so the opening globe is not paying for 71k extra
 * points. The cluster count keeps the layer readable at world zooms; an
 * unclustered cave opens its page with the entrance list.
 */
function ensureCaveLayers(map: MapLibreMap, caves: CaveSystem[]) {
  if (!caves.length) return;
  const bands = bandsFor(map);
  const data = {
    type: "FeatureCollection" as const,
    features: buildCaveFeatures(caves),
  };
  const existing = map.getSource("caves") as GeoJSONSource | undefined;
  if (existing) {
    existing.setData(data);
    return;
  }

  map.addSource("caves", {
    type: "geojson",
    data,
    cluster: true,
    clusterMaxZoom: bands.clusterMaxZoom,
    clusterRadius: DETAIL_CLUSTER_RADIUS,
    clusterProperties: POI_CLUSTER_PROPERTIES,
  });

  const before = map.getLayer("spot-clusters")
    ? "spot-clusters"
    : map.getLayer(FIRST_PEAK_LAYER)
      ? FIRST_PEAK_LAYER
      : undefined;

  map.addLayer(
    {
      id: "cave-clusters",
      type: "circle",
      source: "caves",
      minzoom: bands.overview,
      filter: ["has", "point_count"],
      paint: {
        "circle-color": [
          "step",
          ["get", "point_count"],
          "#8f7fc4",
          50,
          "#b3a2e0",
          200,
          "#d8cdf6",
        ],
        "circle-radius": [
          "step",
          ["get", "point_count"],
          8,
          50,
          11,
          200,
          14,
        ],
        "circle-stroke-width": 0,
        "circle-opacity": 0.9,
      },
    },
    before,
  );

  map.addLayer(
    {
      id: "cave-cluster-count",
      type: "symbol",
      source: "caves",
      minzoom: bands.overview,
      filter: ["has", "point_count"],
      layout: {
        "text-field": clusterCountField(),
        "text-font": ["Noto Sans Bold"],
        "text-size": 8,
        "text-allow-overlap": true,
      },
      paint: { "text-color": "#0a0710" },
    },
    before,
  );

  map.addLayer(
    {
      id: "cave-points",
      type: "circle",
      source: "caves",
      minzoom: bands.overview,
      filter: ["!", ["has", "point_count"]],
      paint: poiPointPaint("#b9a7e6", 3),
    },
    before,
  );

  map.addLayer(
    {
      id: "cave-hit",
      type: "circle",
      source: "caves",
      minzoom: bands.overview,
      filter: ["!", ["has", "point_count"]],
      paint: {
        "circle-color": "rgba(5, 7, 12, 0.01)",
        "circle-radius": 10,
      },
    },
    before,
  );

  for (const layer of ["cave-clusters", "cave-hit"] as const) {
    map.on("mouseenter", layer, () => {
      map.getCanvas().style.cursor = "pointer";
    });
    map.on("mouseleave", layer, () => {
      map.getCanvas().style.cursor = "";
    });
  }
}

/**
 * One map source for water sports, trails, wheels and via ferratas. Every point
 * is a sourced place record; the category colour makes the split readable and
 * a cluster expands rather than hiding a dense region behind one dot.
 */
function ensureTrailLayers(
  map: MapLibreMap,
  trails: readonly TrailGeometry[],
  routes: readonly TrailRoute[],
) {
  const data = {
    type: "FeatureCollection" as const,
    features: buildTrailFeatures(trails, routes),
  };
  const existing = map.getSource(TRAIL_SOURCE) as GeoJSONSource | undefined;
  if (existing) {
    existing.setData(data);
    return;
  }
  if (!data.features.length) return;

  map.addSource(TRAIL_SOURCE, { type: "geojson", data });
  const before = map.getLayer(FIRST_PEAK_LAYER) ? FIRST_PEAK_LAYER : undefined;

  map.addLayer(
    {
      id: "activity-trail-casing",
      type: "line",
      source: TRAIL_SOURCE,
      layout: { "line-cap": "round", "line-join": "round" },
      paint: {
        "line-color": "rgba(4, 8, 13, 0.8)",
        "line-width": [
          "interpolate",
          ["linear"],
          ["zoom"],
          2,
          2.5,
          6,
          4,
          10,
          5.5,
          14,
          7,
        ],
        "line-opacity": 0.9,
      },
    },
    before,
  );

  map.addLayer(
    {
      id: "activity-trail-line",
      type: "line",
      source: TRAIL_SOURCE,
      layout: { "line-cap": "round", "line-join": "round" },
      paint: {
        "line-color": TRAIL_DIFFICULTY_PAINT as unknown as never,
        "line-width": [
          "interpolate",
          ["linear"],
          ["zoom"],
          2,
          1.4,
          6,
          2.2,
          10,
          3.2,
          14,
          4.2,
        ],
        "line-opacity": 0.96,
      },
    },
    before,
  );

  map.addLayer(
    {
      id: "activity-trail-hit",
      type: "line",
      source: TRAIL_SOURCE,
      layout: { "line-cap": "round", "line-join": "round" },
      paint: {
        "line-color": "rgba(5, 7, 12, 0.01)",
        "line-width": 16,
      },
    },
    before,
  );

  map.on("mouseenter", "activity-trail-hit", () => {
    map.getCanvas().style.cursor = "pointer";
  });
  map.on("mouseleave", "activity-trail-hit", () => {
    map.getCanvas().style.cursor = "";
  });
}

/**
 * The world view: one cluster source over every visible record type. The
 * separate category layers wait until the camera passes the overview band, so
 * the first thing a reader sees is one combined activity world. A cluster is
 * drawn as a pie of the categories inside it, rather than a single grey count
 * that hides which activities are there.
 */
function ensureOverviewLayers(
  map: MapLibreMap,
  features: readonly OverviewFeature[],
) {
  const bands = bandsFor(map);
  const data = {
    type: "FeatureCollection" as const,
    features,
  };
  const existing = map.getSource(OVERVIEW_SOURCE) as GeoJSONSource | undefined;
  if (existing) {
    existing.setData(data);
    return;
  }
  if (!features.length) return;

  map.addSource(OVERVIEW_SOURCE, {
    type: "geojson",
    data,
    cluster: true,
    clusterMaxZoom: bands.clusterMaxZoom,
    clusterRadius: OVERVIEW_CLUSTER_RADIUS,
    clusterProperties: {
      ...OVERVIEW_CLUSTER_PROPERTIES,
      ...POI_CLUSTER_PROPERTIES,
    },
  });

  /* The base is only a hit target under the pie. It stays inside the pie's
     edge so it cannot read as a dark rim around the category colours. */
  map.addLayer({
    id: "activity-overview-clusters",
    type: "circle",
    source: OVERVIEW_SOURCE,
    maxzoom: bands.overview,
    filter: ["has", "point_count"],
    paint: {
      "circle-color": "#101820",
      "circle-radius": [
        "step",
        ["get", "point_count"],
        8,
        50,
        11,
        200,
        14,
      ],
      "circle-opacity": 0.95,
    },
  });

  map.addLayer({
    id: "activity-overview-pie",
    type: "symbol",
    source: OVERVIEW_SOURCE,
    maxzoom: bands.overview,
    filter: ["has", "point_count"],
    layout: {
      "icon-image": OVERVIEW_PIE_ICON,
      /* A 1.5x version of the original 18/24/30 px pie. */
      "icon-size": [
        "step",
        ["get", "point_count"],
        overviewPieIconSize(27),
        50,
        overviewPieIconSize(36),
        200,
        overviewPieIconSize(45),
      ],
      "icon-allow-overlap": true,
      "icon-ignore-placement": true,
    },
  });

  map.addLayer({
    id: "activity-overview-count",
    type: "symbol",
    source: OVERVIEW_SOURCE,
    maxzoom: bands.overview,
    filter: ["has", "point_count"],
    layout: {
      "text-field": clusterCountField(),
      "text-font": ["Noto Sans Bold"],
      "text-size": [
        "step",
        ["get", "point_count"],
        7.5,
        50,
        8.5,
        200,
        9.5,
      ],
      "text-allow-overlap": true,
    },
    paint: {
      "text-color": "#05070c",
    },
  });

  map.addLayer({
    id: "activity-overview-points",
    type: "circle",
    source: OVERVIEW_SOURCE,
    maxzoom: bands.overview,
    filter: ["!", ["has", "point_count"]],
    paint: {
      "circle-color": OVERVIEW_POINT_COLOR,
      "circle-radius": 3.2,
      "circle-stroke-width": 0,
      "circle-opacity": 0.92,
    },
  });

  for (const layer of [
    "activity-overview-clusters",
    "activity-overview-pie",
    "activity-overview-points",
  ] as const) {
    map.on("mouseenter", layer, () => {
      map.getCanvas().style.cursor = "pointer";
    });
    map.on("mouseleave", layer, () => {
      map.getCanvas().style.cursor = "";
    });
  }
}

/**
 * Disciplines are intentionally not a visible map level: the second level is
 * the seven broad activity types. Their sources and layers stay in place for
 * click/visibility compatibility, but every discipline layer is created and
 * kept hidden so it cannot add a fourth abstraction between types and dots.
 */
function ensureDisciplineLayers(
  map: MapLibreMap,
  activities: Partial<Record<ActivityGroupId, readonly ActivityMapPlace[]>>,
) {
  const bands = bandsFor(map);
  const buckets = new Map<ActivityId, ActivityFeature[]>();
  for (const places of Object.values(activities)) {
    for (const feature of buildActivityFeatures(places ?? [])) {
      const discipline = feature.properties.discipline;
      const bucket = buckets.get(discipline) ?? [];
      bucket.push(feature);
      buckets.set(discipline, bucket);
    }
  }

  const before = map.getLayer(FIRST_PEAK_LAYER)
    ? FIRST_PEAK_LAYER
    : undefined;

  for (const discipline of DISCIPLINE_IDS) {
    const features = buckets.get(discipline) ?? [];
    const sourceId = `activity-discipline-${discipline}`;
    const data = {
      type: "FeatureCollection" as const,
      features,
    };
    const existing = map.getSource(sourceId) as GeoJSONSource | undefined;
    if (existing) {
      existing.setData(data);
      continue;
    }
    if (!features.length) continue;

    const style = ACTIVITY_STYLES[DISCIPLINE_GROUP[discipline]];
    const ids = disciplineLayerIds(discipline);

    map.addSource(sourceId, {
      type: "geojson",
      data,
      cluster: true,
      clusterMaxZoom: bands.clusterMaxZoom,
      clusterRadius: DETAIL_CLUSTER_RADIUS,
    });

    map.addLayer(
      {
        id: ids.clusters,
        type: "circle",
        source: sourceId,
        minzoom: bands.category,
        maxzoom: bands.detail,
        filter: ["has", "point_count"],
        layout: { visibility: "none" },
        paint: {
          "circle-color": [
            "step",
            ["get", "point_count"],
            style.cluster,
            25,
            style.clusterLarge,
          ],
          "circle-radius": [
            "step",
            ["get", "point_count"],
            8,
            25,
            11,
            100,
            14,
          ],
          "circle-stroke-width": 0,
          "circle-opacity": 0.92,
        },
      },
      before,
    );

    map.addLayer(
      {
        id: ids.clusterCount,
        type: "symbol",
        source: sourceId,
        minzoom: bands.category,
        maxzoom: bands.detail,
        filter: ["has", "point_count"],
        layout: {
          visibility: "none",
          "text-field": ["get", "point_count_abbreviated"],
          "text-font": ["Noto Sans Bold"],
          "text-size": 8,
          "text-allow-overlap": true,
        },
        paint: { "text-color": "#05070c" },
      },
      before,
    );

    map.addLayer(
      {
        id: ids.points,
        type: "circle",
        source: sourceId,
        minzoom: bands.category,
        maxzoom: bands.detail,
        filter: ["!", ["has", "point_count"]],
        layout: { visibility: "none" },
        paint: {
          "circle-color": style.point,
          "circle-radius": 3.2,
          "circle-stroke-width": 0,
          "circle-opacity": 0.94,
        },
      },
      before,
    );

    map.addLayer(
      {
        id: ids.labels,
        type: "symbol",
        source: sourceId,
        minzoom: bands.category,
        maxzoom: bands.detail,
        filter: ["!", ["has", "point_count"]],
        layout: {
          visibility: "none",
          "text-field": DISCIPLINE_LABELS[discipline],
          "text-font": ["Noto Sans Regular"],
          "text-size": 9,
          "text-anchor": "top",
          "text-offset": [0, 0.45],
          "text-max-width": 8,
          "text-padding": 4,
          "text-optional": true,
        },
        paint: {
          "text-color": "#e6f0f4",
          "text-halo-color": "#04070c",
          "text-halo-width": 1.1,
        },
      },
      before,
    );

    for (const layer of [ids.clusters, ids.points]) {
      map.on("mouseenter", layer, () => {
        map.getCanvas().style.cursor = "pointer";
      });
      map.on("mouseleave", layer, () => {
        map.getCanvas().style.cursor = "";
      });
    }
  }
}

const CLIMBING_CATALOGUE_LAYERS = {
  ferrata: {
    source: "ferrata-routes",
    points: "ferrata-routes-points",
    hit: "ferrata-routes-hit",
    color: CLIMBING_LAYER_COLORS.ferrata,
  },
  alpine: {
    source: "alpine-objectives",
    points: "alpine-objectives-points",
    hit: "alpine-objectives-hit",
    color: CLIMBING_LAYER_COLORS.alpine,
  },
} as const;

interface ClimbingPointRow {
  slug: string;
  name: string;
  lat: number;
  lon: number;
}

function climbingPointCollection(rows: readonly ClimbingPointRow[]) {
  return {
    type: "FeatureCollection" as const,
    features: rows.map((row) => ({
      type: "Feature" as const,
      geometry: { type: "Point" as const, coordinates: [row.lon, row.lat] },
      properties: { slug: row.slug, name: row.name },
    })),
  };
}

/**
 * Ferrata routes and alpine objectives sit beside the crag points, never
 * inside them. Neither source clusters: each row is one circle at every zoom,
 * so a ferrata beside a crag stays visible and cannot hide in a crag count.
 */
function ensureClimbingCatalogueLayers(
  map: MapLibreMap,
  ferrata: readonly FerrataRoute[],
  alpine: readonly AlpineObjective[],
  showFerrata: boolean,
  showAlpine: boolean,
) {
  const layers = [
    { ...CLIMBING_CATALOGUE_LAYERS.ferrata, rows: ferrata, visible: showFerrata },
    { ...CLIMBING_CATALOGUE_LAYERS.alpine, rows: alpine, visible: showAlpine },
  ];
  const before = map.getLayer(FIRST_PEAK_LAYER) ? FIRST_PEAK_LAYER : undefined;
  for (const layer of layers) {
    if (!layer.rows.length) {
      for (const id of [layer.points, layer.hit]) {
        if (map.getLayer(id)) {
          map.setLayoutProperty(id, "visibility", "none");
        }
      }
      continue;
    }
    const data = climbingPointCollection(layer.rows);
    const existing = map.getSource(layer.source) as GeoJSONSource | undefined;
    if (existing) {
      existing.setData(data);
      for (const id of [layer.points, layer.hit]) {
        if (map.getLayer(id)) {
          map.setLayoutProperty(
            id,
            "visibility",
            layer.visible ? "visible" : "none",
          );
        }
      }
      continue;
    }
    map.addSource(layer.source, { type: "geojson", data });
    map.addLayer(
      {
        id: layer.points,
        type: "circle",
        source: layer.source,
        layout: { visibility: layer.visible ? "visible" : "none" },
        paint: {
          "circle-color": layer.color,
          "circle-radius": 3.4,
          "circle-stroke-width": 1,
          "circle-stroke-color": "#04070c",
          "circle-opacity": 0.96,
        },
      },
      before,
    );
    map.addLayer(
      {
        id: layer.hit,
        type: "circle",
        source: layer.source,
        layout: { visibility: layer.visible ? "visible" : "none" },
        paint: {
          "circle-color": "rgba(5, 7, 12, 0.01)",
          "circle-radius": 12,
        },
      },
      before,
    );
    for (const id of [layer.points, layer.hit]) {
      map.on("mouseenter", id, () => {
        map.getCanvas().style.cursor = "pointer";
      });
      map.on("mouseleave", id, () => {
        map.getCanvas().style.cursor = "";
      });
    }
  }
}

function ensureActivityLayers(
  map: MapLibreMap,
  group: ActivityGroupId,
  activities: readonly ActivityMapPlace[],
) {
  const bands = bandsFor(map);
  const ids = activityLayerIds(group);
  const sourceId = `activity-${group}`;
  const style = ACTIVITY_STYLES[group];
  const data = {
    type: "FeatureCollection" as const,
    features: buildActivityFeatures(activities),
  };
  const existing = map.getSource(sourceId) as GeoJSONSource | undefined;
  if (existing) {
    existing.setData(data);
    return;
  }
  if (!activities.length) return;

  map.addSource(sourceId, {
    type: "geojson",
    data,
    cluster: true,
    clusterMaxZoom: bands.clusterMaxZoom,
    clusterRadius: CATEGORY_CLUSTER_RADIUS,
    clusterProperties: POI_CLUSTER_PROPERTIES,
  });

  /* Activity clusters sit above the summit clusters at low zoom. The summit
     clusters are deliberately larger, and otherwise swallow the category
     colours before a category filter is applied. */
  const before = undefined;

  map.addLayer(
    {
      id: ids.clusters,
      type: "circle",
      source: sourceId,
      minzoom: bands.overview,
      maxzoom: bands.category,
      filter: ["has", "point_count"],
      paint: {
        "circle-color": [
          "step",
          ["get", "point_count"],
          style.cluster,
          50,
          style.clusterLarge,
        ],
        "circle-radius": [
          "step",
          ["get", "point_count"],
          9,
          50,
          12,
          200,
          15,
        ],
        "circle-stroke-width": 0,
        "circle-opacity": 0.9,
      },
    },
    before,
  );

  map.addLayer(
    {
      id: ids.clusterCount,
      type: "symbol",
      source: sourceId,
      minzoom: bands.overview,
      maxzoom: bands.category,
      filter: ["has", "point_count"],
      layout: {
        "text-field": clusterCountField(),
        "text-font": ["Noto Sans Bold"],
        "text-size": 8,
        "text-allow-overlap": true,
      },
      paint: { "text-color": "#05070c" },
    },
    before,
  );

  /* A place that no longer overlaps another is drawn here even while the
     broad category band is active, rather than waiting for the detail band. */
  map.addLayer(
    {
      id: ids.bandPoints,
      type: "circle",
      source: sourceId,
      minzoom: bands.overview,
      maxzoom: bands.category,
      filter: ["!", ["has", "point_count"]],
      paint: poiPointPaint(style.point, 3.2),
    },
    before,
  );

  map.addLayer(
    {
      id: ids.points,
      type: "circle",
      source: sourceId,
      minzoom: bands.detail,
      filter: ["!", ["has", "point_count"]],
      paint: poiPointPaint(style.point, 3.4),
    },
    before,
  );

  map.addLayer(
    {
      id: ids.hit,
      type: "circle",
      source: sourceId,
      minzoom: bands.detail,
      filter: ["!", ["has", "point_count"]],
      paint: {
        "circle-color": "rgba(5, 7, 12, 0.01)",
        "circle-radius": 11,
      },
    },
    before,
  );

  map.addLayer(
    {
      id: ids.labels,
      type: "symbol",
      source: sourceId,
      minzoom: Math.max(bands.detail, 8),
      filter: ["!", ["has", "point_count"]],
      layout: {
        "text-field": ["get", "name"],
        "text-font": ["Noto Sans Regular"],
        "text-size": ["interpolate", ["linear"], ["zoom"], 8, 9, 13, 11],
        "text-anchor": "top",
        "text-offset": [0, 0.45],
        "text-max-width": 9,
        "text-padding": 5,
        "text-optional": true,
      },
      paint: {
        "text-color": "#d9e7ee",
        "text-halo-color": "#04070c",
        "text-halo-width": 1.1,
      },
    },
    before,
  );

  for (const layer of [ids.clusters, ids.bandPoints, ids.hit]) {
    map.on("mouseenter", layer, () => {
      map.getCanvas().style.cursor = "pointer";
    });
    map.on("mouseleave", layer, () => {
      map.getCanvas().style.cursor = "";
    });
  }
}

interface FitPadding {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

/**
 * Keep a fitted collection clear of the nav, the map-tools stack and the
 * bottom bar, with equal insets on each axis.
 *
 * `cameraForBounds` centres the bounds inside its padded box, but a zoom step
 * pivots on the canvas centre. An asymmetric box therefore leaves the fitted
 * centre offset, and the first zoom step slides the wide-side members off the
 * frame. Equal insets keep the collection centred, so the headroom is real;
 * the larger side of the chrome sets the inset.
 */
function collectionPadding(width: number): FitPadding {
  if (width <= 900) {
    return { top: 250, right: 64, bottom: 250, left: 64 };
  }
  return { top: 120, right: 300, bottom: 120, left: 300 };
}

function normalizeLongitude(lon: number): number {
  return ((((lon + 180) % 360) + 360) % 360) - 180;
}

/**
 * Fit a geographic box with MapLibre's own camera maths. Longitudes are
 * shifted around the box centre first, so a date-line box stays its real
 * width instead of being read by LngLatBounds as a world-spanning box.
 */
function fitCameraForBounds(
  map: MapLibreMap,
  bounds: GeoBounds,
  padding: FitPadding,
): { center: [number, number]; zoom: number } | null {
  const centerLon = (bounds.west + bounds.east) / 2;
  const west = bounds.west - centerLon;
  const east = bounds.east - centerLon;
  const camera = map.cameraForBounds(
    [
      [west, bounds.south],
      [east, bounds.north],
    ],
    { padding, bearing: 0, pitch: 0 },
  );
  if (!camera?.center || typeof camera.zoom !== "number") return null;
  const cameraCenter = LngLat.convert(camera.center);
  return {
    center: [
      normalizeLongitude(cameraCenter.lng + centerLon),
      cameraCenter.lat,
    ],
    zoom: camera.zoom,
  };
}

/**
 * Read every member of a cluster, not a sample. The current catalogue is
 * small, but the loop is paged so a larger source cannot silently bring back
 * the old "too big to fit, dive anyway" behaviour.
 */
async function collectClusterLeaves(
  source: GeoJSONSource,
  clusterId: number,
  pointCount: number,
): Promise<[number, number][]> {
  const total = Math.max(0, Math.floor(pointCount));
  if (!total) return [];
  const pageSize = Math.min(5000, total);
  const points: [number, number][] = [];
  let offset = 0;

  while (offset < total) {
    const batch = await source.getClusterLeaves(
      clusterId,
      Math.min(pageSize, total - offset),
      offset,
    );
    if (!batch.length) break;
    offset += batch.length;
    for (const leaf of batch) {
      const coordinates = (
        leaf.geometry as { coordinates?: [number, number] } | undefined
      )?.coordinates;
      if (coordinates) points.push(coordinates);
    }
  }

  return points;
}

/** The old way back to the opening camera. */
class ResetControl implements IControl {
  private map: MapLibreMap | null = null;

  private onClick = () => {
    const map = this.map;
    if (!map) return;
    map.easeTo({
      center: WORLD,
      zoom: worldZoom(window.innerWidth, window.innerHeight),
      bearing: 0,
      pitch: 0,
      duration: 900,
      essential: true,
      padding: { left: 0, top: 0, right: 0, bottom: 0 },
    });
  };

  onAdd(map: MapLibreMap) {
    this.map = map;
    const group = document.createElement("div");
    group.className = "maplibregl-ctrl maplibregl-ctrl-group map-reset-group";
    const button = document.createElement("button");
    button.type = "button";
    button.className = "map-reset";
    button.title = "Reset the view";
    button.setAttribute("aria-label", "Reset the view");
    button.textContent = "↺";
    button.addEventListener("click", this.onClick);
    group.appendChild(button);
    return group;
  }

  onRemove() {
    this.map = null;
  }
}

interface GlobeFocus {
  bounds: GeoBounds;
  token: number;
}

interface Props {
  peaks?: Peak[];
  spots?: ClimbingSpot[];
  ferrata?: readonly FerrataRoute[];
  alpine?: readonly AlpineObjective[];
  caves?: CaveSystem[];
  activities?: Partial<Record<ActivityGroupId, readonly ActivityMapPlace[]>>;
  trails?: readonly TrailGeometry[];
  routes?: readonly TrailRoute[];
  activeActivityGroups?: readonly ActivityGroupId[];
  showPeaks?: boolean;
  showSpots?: boolean;
  showFerrata?: boolean;
  showAlpine?: boolean;
  showCaves?: boolean;
  showActivities?: boolean;
  /** When set, only climbing spots with one of these styles are drawn. */
  visibleSpotDisciplines?: readonly SpotDiscipline[] | null;
  focus?: GlobeFocus | null;
  location?: UserLocation | null;
  units?: Units;
  onSelect?: (
    kind: "peak" | "spot" | "cave" | "activity" | "route",
    slug: string,
  ) => void;
  onOpenPeak?: (slug: string) => void;
  onOpenFerrata?: (slug: string) => void;
  onOpenAlpine?: (slug: string) => void;
}

export default function MapGlobe({
  peaks = [],
  spots = [],
  ferrata = [],
  alpine = [],
  caves = [],
  activities = {},
  trails = NO_TRAILS,
  routes = NO_ROUTES,
  activeActivityGroups = ACTIVITY_GROUP_IDS,
  showPeaks = true,
  showSpots = true,
  showFerrata = false,
  showAlpine = false,
  showCaves = false,
  showActivities = true,
  visibleSpotDisciplines = null,
  focus = null,
  location = null,
  units = "imperial",
  onSelect,
  onOpenPeak,
  onOpenFerrata,
  onOpenAlpine,
}: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const onSelectRef = useRef(onSelect);
  const onOpenPeakRef = useRef(onOpenPeak);
  const onOpenFerrataRef = useRef(onOpenFerrata);
  const onOpenAlpineRef = useRef(onOpenAlpine);
  const unitsRef = useRef(units);
  unitsRef.current = units;
  const [failed, setFailed] = useState(false);
  const [mapReady, setMapReady] = useState(false);
  const [retryKey, setRetryKey] = useState(0);
  const activityDataRef = useRef<
    Partial<Record<ActivityGroupId, readonly ActivityMapPlace[]>>
  >({});
  const filteredSpots = useMemo(
    () =>
      visibleSpotDisciplines === null
        ? spots
        : spots.filter((spot) =>
            spot.disciplines.some((discipline) =>
              visibleSpotDisciplines.includes(discipline.id),
            ),
          ),
    [spots, visibleSpotDisciplines],
  );

  useEffect(() => {
    onSelectRef.current = onSelect;
  }, [onSelect]);

  useEffect(() => {
    onOpenPeakRef.current = onOpenPeak;
  }, [onOpenPeak]);

  useEffect(() => {
    onOpenFerrataRef.current = onOpenFerrata;
  }, [onOpenFerrata]);

  useEffect(() => {
    onOpenAlpineRef.current = onOpenAlpine;
  }, [onOpenAlpine]);

  useEffect(() => {
    const liveMap = mapRef.current;
    if (!liveMap) return;
    try {
      applyPeakLabelUnits(liveMap, units);
    } catch {
      // The style will apply the latest units once it has loaded.
    }
  }, [units]);

  useEffect(() => {
    const liveMap = mapRef.current;
    if (!liveMap || !mapReady) return;
    try {
      ensureSpotLayers(liveMap, filteredSpots);
    } catch (error) {
      if (import.meta.env.DEV) console.error("Terrane spot layers", error);
    }
  }, [mapReady, filteredSpots]);

  /* Summit sources are created with the style, so refresh their tier data when
     the verified-only toggle changes the peak list. */
  useEffect(() => {
    const liveMap = mapRef.current;
    if (!liveMap || !mapReady) return;
    try {
      const features = buildPeakFeatures(peaks);
      for (const tier of PEAK_MAP_TIERS) {
        const source = liveMap.getSource(`peaks-${tier.id}`) as
          | GeoJSONSource
          | undefined;
        source?.setData({
          type: "FeatureCollection",
          features: features.filter(
            (feature) => feature.properties.tier === tier.id,
          ),
        });
      }
    } catch (error) {
      if (import.meta.env.DEV) console.error("Terrane peak layers", error);
    }
  }, [mapReady, peaks]);

  useEffect(() => {
    const liveMap = mapRef.current;
    if (!liveMap || !mapReady || !caves.length) return;
    try {
      ensureCaveLayers(liveMap, caves);
    } catch (error) {
      if (import.meta.env.DEV) console.error("Terrane cave layers", error);
    }
  }, [mapReady, caves]);

  useEffect(() => {
    if (!mapReady) {
      /* A fresh map style has no layers yet; force the next data pass to add
         them back after a retry. */
      activityDataRef.current = {};
    }
  }, [mapReady, retryKey]);

  useEffect(() => {
    const liveMap = mapRef.current;
    if (!liveMap || !mapReady) return;
    try {
      ensureTrailLayers(liveMap, trails, routes);
    } catch (error) {
      if (import.meta.env.DEV) console.error("Terrane trail layers", error);
    }
  }, [mapReady, retryKey, trails, routes]);

  useEffect(() => {
    const liveMap = mapRef.current;
    if (!liveMap || !mapReady) return;
    for (const group of ACTIVITY_GROUP_IDS) {
      const data = activities[group];
      /* A hidden category is omitted from `activities`. Leave its source in
         place and just hide its layers; re-uploading every category on a
         toggle is what made the panel freeze. */
      if (!data || activityDataRef.current[group] === data) continue;
      activityDataRef.current[group] = data;
      try {
        ensureActivityLayers(liveMap, group, data);
      } catch (error) {
        if (import.meta.env.DEV) console.error(`Terrane ${group} activity layers`, error);
      }
    }
  }, [mapReady, activities]);

  useEffect(() => {
    const liveMap = mapRef.current;
    if (!liveMap || !mapReady) return;
    try {
      ensureClimbingCatalogueLayers(
        liveMap,
        ferrata,
        alpine,
        showFerrata,
        showAlpine,
      );
    } catch (error) {
      if (import.meta.env.DEV) {
        console.error("Terrane climbing catalogue layers", error);
      }
    }
  }, [mapReady, ferrata, alpine, showFerrata, showAlpine]);

  useEffect(() => {
    const liveMap = mapRef.current;
    if (!liveMap || !mapReady) return;
    try {
      ensureDisciplineLayers(liveMap, activities);
    } catch (error) {
      if (import.meta.env.DEV) {
        console.error("Terrane discipline layers", error);
      }
    }
  }, [mapReady, activities]);

  useEffect(() => {
    const liveMap = mapRef.current;
    if (!liveMap || !mapReady) return;
    try {
      ensureOverviewLayers(
        liveMap,
        buildOverviewFeatures({
          activities,
          peaks: showPeaks ? peaks : [],
          spots: showSpots ? filteredSpots : [],
          caves: showCaves ? caves : [],
        }),
      );
    } catch (error) {
      if (import.meta.env.DEV) {
        console.error("Terrane overview layer", error);
      }
    }
  }, [
    mapReady,
    activities,
    peaks,
    filteredSpots,
    caves,
    showPeaks,
    showSpots,
    showCaves,
  ]);

  useEffect(() => {
    const liveMap = mapRef.current;
    if (!liveMap || !mapReady) return;
    const updates = new Map<string, "visible" | "none">();
    const peakVisibility = showPeaks ? "visible" : "none";
    for (const layer of PEAK_LAYERS) updates.set(layer, peakVisibility);
    const spotVisibility = showSpots ? "visible" : "none";
    for (const layer of SPOT_LAYERS) updates.set(layer, spotVisibility);
    const caveVisibility = showCaves ? "visible" : "none";
    for (const layer of CAVE_LAYERS) updates.set(layer, caveVisibility);

    const visibleGroups = new Set(activeActivityGroups);
    for (const group of ACTIVITY_GROUP_IDS) {
      const desired =
        showActivities && visibleGroups.has(group) ? "visible" : "none";
      for (const layer of Object.values(activityLayerIds(group))) {
        updates.set(layer, desired);
      }
    }
    const overviewVisible =
      showActivities || showPeaks || showSpots || showCaves;
    for (const layer of OVERVIEW_LAYERS) {
      updates.set(layer, overviewVisible ? "visible" : "none");
    }
    for (const discipline of DISCIPLINE_IDS) {
      for (const layer of Object.values(disciplineLayerIds(discipline))) {
        updates.set(layer, "none");
      }
    }
    applyPoiLayerVisibility(liveMap, updates);
  }, [
    mapReady,
    showPeaks,
    showSpots,
    showCaves,
    showActivities,
    activeActivityGroups,
    filteredSpots,
    caves,
    activities,
  ]);

  useEffect(() => {
    const liveMap = mapRef.current;
    if (!liveMap || !mapReady) return;
    try {
      ensureUserLocationLayers(liveMap, location);
    } catch (error) {
      if (import.meta.env.DEV) console.error("Terrane location layer", error);
    }
  }, [mapReady, location]);

  useEffect(() => {
    const liveMap = mapRef.current;
    if (!liveMap || !mapReady || !location) return;
    const zoom = Math.max(liveMap.getZoom(), 11);
    const reducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    liveMap.stop();
    if (reducedMotion) {
      liveMap.jumpTo({
        center: [location.lon, location.lat],
        zoom,
        bearing: 0,
        pitch: 0,
      });
      return;
    }
    liveMap.flyTo({
      center: [location.lon, location.lat],
      zoom,
      bearing: 0,
      pitch: 0,
      duration: 1400,
      essential: true,
    });
  }, [mapReady, location]);

  useEffect(() => {
    const liveMap = mapRef.current;
    if (!liveMap || !mapReady || !focus) return;
    const width = liveMap.getCanvas().clientWidth;
    const fitted = fitCameraForBounds(
      liveMap,
      focus.bounds,
      collectionPadding(width),
    );
    const center = fitted?.center ?? boundsCenter(focus.bounds);
    const zoom = Math.max(0.7, Math.min(9, fitted?.zoom ?? 5));
    const reducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    liveMap.stop();
    if (reducedMotion) {
      liveMap.jumpTo({ center, zoom, bearing: 0, pitch: 0 });
      return;
    }
    liveMap.flyTo({
      center,
      zoom,
      bearing: 0,
      pitch: 0,
      curve: 1.25,
      duration: 1200,
      essential: true,
    });
  }, [mapReady, focus]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const stage = container.closest(".home");
    stage?.removeAttribute("data-map");
    setFailed(false);
    setMapReady(false);

    let disposed = false;
    let map: MapLibreMap | null = null;
    let ready = false;
    let revealTimer: number | undefined;
    let failTimer: number | undefined;

    function addPeakLayers(liveMap: MapLibreMap) {
      const bands = bandsFor(liveMap);
      const features = buildPeakFeatures(peaks);

      /* One source per tier, all shown from the first grouped level so every
         summit is represented at every level. A cluster count only counts its
         own tier. */
      for (const tier of PEAK_MAP_TIERS) {
        const sourceId = `peaks-${tier.id}`;
        const minzoom = bands.overview;
        const pointMinzoom = minzoom;
        liveMap.addSource(sourceId, {
          type: "geojson",
          data: {
            type: "FeatureCollection",
            features: features.filter(
              (feature) => feature.properties.tier === tier.id,
            ),
          },
          cluster: true,
          /* Keep summit clusters only where summits genuinely overlap; the
             singles are drawn as soon as their tier is on screen. */
          clusterMaxZoom: bands.clusterMaxZoom,
          clusterRadius: DETAIL_CLUSTER_RADIUS,
          clusterProperties: POI_CLUSTER_PROPERTIES,
        });

        const clusterLayer = `peak-clusters-${tier.id}`;
        const countLayer = `peak-cluster-count-${tier.id}`;
        const haloLayer = `peak-point-halo-${tier.id}`;
        const pointLayer = `peak-points-${tier.id}`;
        const hitLayer = `peak-hit-${tier.id}`;
        const labelLayer = `peak-labels-${tier.id}`;

        liveMap.addLayer({
          id: clusterLayer,
          type: "circle",
          source: sourceId,
          minzoom,
          filter: ["has", "point_count"],
          paint: {
            "circle-color": [
              "step",
              ["get", "point_count"],
              "#6f9f7f",
              10,
              "#9fcaae",
              40,
              "#cfe6d5",
            ],
            "circle-radius": [
              "step",
              ["get", "point_count"],
              15,
              10,
              19,
              40,
              23,
            ],
            "circle-stroke-width": 0,
            "circle-opacity": 0.94,
          },
        });

        liveMap.addLayer({
          id: countLayer,
          type: "symbol",
          source: sourceId,
          minzoom,
          filter: ["has", "point_count"],
          layout: {
            "text-field": clusterCountField(),
            "text-font": ["Noto Sans Bold"],
            "text-size": 10,
            "text-allow-overlap": true,
          },
          paint: { "text-color": "#05070c" },
        });

        liveMap.addLayer({
          id: haloLayer,
          type: "circle",
          source: sourceId,
          minzoom: pointMinzoom,
          filter: ["!", ["has", "point_count"]],
          paint: {
            "circle-color": "rgba(139, 201, 165, 0.18)",
            "circle-radius": 10,
            "circle-blur": 0.4,
          },
        });

        liveMap.addLayer({
          id: pointLayer,
          type: "circle",
          source: sourceId,
          minzoom: pointMinzoom,
          filter: ["!", ["has", "point_count"]],
          paint: poiPointPaint("#cfe6d5", 4.5),
        });

        /* A summit marker is deliberately small, but the discovery target
           should not be. This nearly transparent circle sits below the labels
           and gives the pointer a 16 px hit radius around every unclustered
           peak. */
        liveMap.addLayer({
          id: hitLayer,
          type: "circle",
          source: sourceId,
          minzoom: pointMinzoom,
          filter: ["!", ["has", "point_count"]],
          paint: {
            "circle-color": "rgba(5, 7, 12, 0.01)",
            "circle-radius": 16,
          },
        });

        liveMap.addLayer({
          id: labelLayer,
          type: "symbol",
          source: sourceId,
          filter: ["!", ["has", "point_count"]],
          minzoom: Math.max(bands.detail, 8),
          layout: {
            "text-field": peakLabelField(unitsRef.current),
            "text-font": ["Noto Sans Regular"],
            "text-size": ["interpolate", ["linear"], ["zoom"], 9.5, 9.5, 14, 11],
            "text-letter-spacing": 0.02,
            "text-anchor": "top",
            "text-offset": [0, 0.55],
            "text-max-width": 8,
            "text-padding": 5,
            "text-optional": true,
            "symbol-sort-key": ["-", ["coalesce", ["get", "prominenceM"], 0]],
          },
          paint: {
            "text-color": "#d7e5ee",
            "text-halo-color": "#04070c",
            "text-halo-width": 1.2,
            "text-halo-blur": 0.5,
            "text-opacity": ["interpolate", ["linear"], ["zoom"], 9.5, 0, 10.5, 0.85],
          },
        });
      }
    }

    function addInteractions(liveMap: MapLibreMap) {
      function selectLocation(
        kind: "peak" | "spot" | "cave" | "activity" | "route",
        slug: string | undefined,
        coordinates: [number, number] | undefined,
      ) {
        if (coordinates) {
          const reducedMotion = window.matchMedia(
            "(prefers-reduced-motion: reduce)",
          ).matches;
          const center: [number, number] = [coordinates[0], coordinates[1]];
          const currentZoom = liveMap.getZoom();
          /* A click may hold the view or move closer, never pull it out. */
          const zoom = selectionZoom(
            currentZoom,
            peakFocusZoom(currentZoom),
          );
          const padding = peakFocusPadding(window.innerWidth);
          liveMap.stop();
          if (reducedMotion) {
            liveMap.jumpTo({ center, zoom });
          } else {
            liveMap.flyTo({
              center,
              zoom,
              pitch: 30,
              bearing: liveMap.getBearing(),
              padding,
              curve: 1.25,
              duration: 900,
              essential: true,
            });
          }
        }

        if (slug) onSelectRef.current?.(kind, slug);
      }

      function moveToCluster(
        coordinates: [number, number],
        targetZoom: number,
      ) {
        const currentZoom = liveMap.getZoom();
        /* A cluster may be wider than the current view. The fit must not pull
           the camera out, so the clicked zoom never drops below the view. */
        const zoom = selectionZoom(currentZoom, targetZoom);
        const reducedMotion = window.matchMedia(
          "(prefers-reduced-motion: reduce)",
        ).matches;
        /* A world-to-region move gets a longer, more deliberate flight than a
           short hop between neighbouring clusters. Keep it bounded so the
           map never turns a dive into an instant jump. */
        const duration = Math.min(
          1500,
          Math.max(750, 650 + Math.abs(targetZoom - currentZoom) * 90),
        );
        liveMap.stop();
        if (reducedMotion) {
          liveMap.jumpTo({
            center: coordinates,
            zoom,
            bearing: 0,
            pitch: 0,
          });
          return;
        }
        liveMap.flyTo({
          center: coordinates,
          zoom,
          bearing: 0,
          pitch: 0,
          curve: 1.3,
          duration,
          essential: true,
        });
      }

      /**
       * Fit every member of the clicked group before choosing the dive. The
       * fit is the ceiling for clusters of any size; only a failed leaf read
       * falls back, and that fallback is a small move rather than the old
       * 10.5–13.5 lunge. The animation length then scales with the distance.
       */
      async function diveIntoCluster(
        source: GeoJSONSource,
        clusterId: number,
        fallbackCenter: [number, number],
        pointCount: number,
      ) {
        const currentZoom = liveMap.getZoom();
        let fitZoom: number | undefined;
        let center = fallbackCenter;
        if (pointCount > 0) {
          try {
            const points = await collectClusterLeaves(
              source,
              clusterId,
              pointCount,
            );
            const bounds = boundsOfPoints(points);
            if (bounds) {
              const canvas = liveMap.getCanvas();
              const fitted = fitCameraForBounds(
                liveMap,
                bounds,
                collectionPadding(canvas.clientWidth),
              );
              if (fitted) {
                center = fitted.center;
                fitZoom = Math.max(liveMap.getMinZoom(), fitted.zoom);
              } else {
                center = boundsCenter(bounds);
                fitZoom = boundsFitZoom(
                  bounds,
                  canvas.clientWidth,
                  canvas.clientHeight,
                  84,
                );
              }
            }
          } catch {
            // Keep the clicked centre; clusterDiscoveryZoom still avoids a lunge.
          }
        }

        moveToCluster(
          center,
          clusterDiscoveryZoom(currentZoom, fitZoom, pointCount),
        );
      }

      liveMap.on("click", (event) => {
        if (liveMap.getLayer("activity-overview-clusters")) {
          const overviewCluster = liveMap.queryRenderedFeatures(event.point, {
            layers: ["activity-overview-pie", "activity-overview-clusters"],
          })[0];
          if (overviewCluster) {
            const source = liveMap.getSource(OVERVIEW_SOURCE) as
              | GeoJSONSource
              | undefined;
            const clusterId = Number(
              overviewCluster.properties?.cluster_id,
            );
            const coordinates = (
              overviewCluster.geometry as { coordinates: [number, number] }
            ).coordinates;
            if (source && Number.isFinite(clusterId)) {
              void source
                .getClusterExpansionZoom(clusterId)
                .then((zoom) => {
                  liveMap.easeTo({
                    center: coordinates,
                    /* A world pie should land in the type-group band even when
                       its expansion zoom is still inside the pie band. */
                    zoom: selectionZoom(
                      liveMap.getZoom(),
                      Math.max(
                        bandsFor(liveMap).overview + 0.2,
                        Math.min(zoom, bandsFor(liveMap).overview + 1.2),
                      ),
                    ),
                    duration: 700,
                  });
                })
                .catch(() => {
                  // A stale cluster id only means the view moved first.
                });
            }
            return;
          }
        }

        if (liveMap.getLayer("activity-overview-points")) {
          const overviewPoint = liveMap.queryRenderedFeatures(event.point, {
            layers: ["activity-overview-points"],
          })[0];
          const slug = overviewPoint?.properties?.slug as string | undefined;
          const kind = overviewPoint?.properties?.kind as
            | "activity"
            | "peak"
            | "spot"
            | "cave"
            | undefined;
          const coordinates = (
            overviewPoint?.geometry as
              | { coordinates?: [number, number] }
              | undefined
          )?.coordinates;
          if (slug && kind) {
            selectLocation(kind, slug, coordinates);
            return;
          }
        }

        for (const tier of PEAK_MAP_TIERS) {
          const clusterLayer = `peak-clusters-${tier.id}`;
          if (!liveMap.getLayer(clusterLayer)) continue;
          const peakCluster = liveMap.queryRenderedFeatures(event.point, {
            layers: [clusterLayer],
          })[0];
          if (!peakCluster) continue;

          const source = liveMap.getSource(`peaks-${tier.id}`) as
            | GeoJSONSource
            | undefined;
          const clusterId = peakCluster.properties?.cluster_id as
            | number
            | undefined;
          const coordinates = (
            peakCluster.geometry as { coordinates: [number, number] }
          ).coordinates;
          if (clusterId === undefined || !source) return;
          void diveIntoCluster(
            source,
            clusterId,
            coordinates,
            Number(peakCluster.properties?.point_count ?? 0),
          );
          return;
        }

        for (const tier of PEAK_MAP_TIERS) {
          const hitLayer = `peak-hit-${tier.id}`;
          if (!liveMap.getLayer(hitLayer)) continue;
          const hit = liveMap.queryRenderedFeatures(event.point, {
            layers: [hitLayer],
          })[0];
          if (!hit) continue;

          const coordinates = (
            hit.geometry as { coordinates?: [number, number] } | undefined
          )?.coordinates;
          selectLocation(
            "peak",
            hit.properties?.slug as string | undefined,
            coordinates,
          );
          return;
        }

        for (const tier of PEAK_MAP_TIERS) {
          const labelLayer = `peak-labels-${tier.id}`;
          if (!liveMap.getLayer(labelLayer)) continue;
          const label = liveMap.queryRenderedFeatures(event.point, {
            layers: [labelLayer],
          })[0];
          if (!label) continue;

          const labelSlug = label.properties?.slug as string | undefined;
          const labelCoordinates = (
            label.geometry as { coordinates?: [number, number] } | undefined
          )?.coordinates;
          if (labelSlug && onOpenPeakRef.current) {
            onOpenPeakRef.current(labelSlug);
            return;
          }
          selectLocation("peak", labelSlug, labelCoordinates);
          return;
        }

        for (const tier of SPOT_MAP_TIERS) {
          const clusterLayer = `spot-clusters-${tier.id}`;
          if (!liveMap.getLayer(clusterLayer)) continue;
          const spotCluster = liveMap.queryRenderedFeatures(event.point, {
            layers: [clusterLayer],
          })[0];
          if (!spotCluster) continue;

          const source = liveMap.getSource(`spots-${tier.id}`) as
            | GeoJSONSource
            | undefined;
          const clusterId = Number(spotCluster.properties?.cluster_id);
          const clusterCoordinates = (
            spotCluster.geometry as { coordinates: [number, number] }
          ).coordinates;
          if (source && Number.isFinite(clusterId)) {
            void source
              .getClusterExpansionZoom(clusterId)
              .then((zoom) => {
                liveMap.easeTo({
                  center: clusterCoordinates,
                  zoom: selectionZoom(liveMap.getZoom(), Math.min(zoom, 15)),
                  duration: 500,
                });
              })
              .catch(() => {
                // A stale cluster id only means the view moved first.
              });
          }
          return;
        }

        for (const tier of SPOT_MAP_TIERS) {
          const hitLayer = `spot-hit-${tier.id}`;
          if (!liveMap.getLayer(hitLayer)) continue;
          const spotHit = liveMap.queryRenderedFeatures(event.point, {
            layers: [hitLayer],
          })[0];
          const spotSlug = spotHit?.properties?.slug as string | undefined;
          const spotCoordinates = (
            spotHit?.geometry as { coordinates?: [number, number] } | undefined
          )?.coordinates;
          if (spotSlug) {
            selectLocation("spot", spotSlug, spotCoordinates);
            return;
          }
        }

        for (const layer of [
          { hit: CLIMBING_CATALOGUE_LAYERS.ferrata.hit, ref: onOpenFerrataRef },
          { hit: CLIMBING_CATALOGUE_LAYERS.alpine.hit, ref: onOpenAlpineRef },
        ]) {
          if (!liveMap.getLayer(layer.hit)) continue;
          const catalogueHit = liveMap.queryRenderedFeatures(event.point, {
            layers: [layer.hit],
          })[0];
          const catalogueSlug = catalogueHit?.properties?.slug as
            | string
            | undefined;
          if (catalogueSlug) {
            layer.ref.current?.(catalogueSlug);
            return;
          }
        }

        for (const discipline of DISCIPLINE_IDS) {
          const ids = disciplineLayerIds(discipline);
          if (liveMap.getLayer(ids.clusters)) {
            const disciplineCluster = liveMap.queryRenderedFeatures(
              event.point,
              { layers: [ids.clusters] },
            )[0];
            if (disciplineCluster) {
              const source = liveMap.getSource(
                `activity-discipline-${discipline}`,
              ) as GeoJSONSource | undefined;
              const clusterId = Number(
                disciplineCluster.properties?.cluster_id,
              );
              const coordinates = (
                disciplineCluster.geometry as {
                  coordinates: [number, number];
                }
              ).coordinates;
              if (source && Number.isFinite(clusterId)) {
                void source
                  .getClusterExpansionZoom(clusterId)
                  .then((zoom) => {
                    liveMap.easeTo({
                      center: coordinates,
                      zoom: selectionZoom(
                        liveMap.getZoom(),
                        Math.min(zoom, bandsFor(liveMap).detail + 0.5),
                      ),
                      duration: 600,
                    });
                  })
                  .catch(() => {
                    // A stale cluster id only means the view moved first.
                  });
              }
              return;
            }
          }

          if (liveMap.getLayer(ids.points)) {
            const disciplinePoint = liveMap.queryRenderedFeatures(event.point, {
              layers: [ids.points],
            })[0];
            const disciplineSlug = disciplinePoint?.properties?.slug as
              | string
              | undefined;
            const disciplineCoordinates = (
              disciplinePoint?.geometry as
                | { coordinates?: [number, number] }
                | undefined
            )?.coordinates;
            if (disciplineSlug) {
              selectLocation(
                "activity",
                disciplineSlug,
                disciplineCoordinates,
              );
              return;
            }
          }
        }

        for (const group of ACTIVITY_GROUP_IDS) {
          const ids = activityLayerIds(group);
          if (liveMap.getLayer(ids.clusters)) {
            const activityCluster = liveMap.queryRenderedFeatures(event.point, {
              layers: [ids.clusters],
            })[0];
            if (activityCluster) {
              const source = liveMap.getSource(`activity-${group}`) as
                | GeoJSONSource
                | undefined;
              const clusterId = Number(activityCluster.properties?.cluster_id);
              const coordinates = (
                activityCluster.geometry as { coordinates: [number, number] }
              ).coordinates;
              if (source && Number.isFinite(clusterId)) {
                void source
                  .getClusterExpansionZoom(clusterId)
                  .then((zoom) => {
                    liveMap.easeTo({
                      center: coordinates,
                      zoom: selectionZoom(liveMap.getZoom(), Math.min(zoom, 15)),
                      duration: 500,
                    });
                  })
                  .catch(() => {
                    // A stale cluster id only means the view moved first.
                  });
              }
              return;
            }
          }

          if (liveMap.getLayer(ids.bandPoints)) {
            const bandPoint = liveMap.queryRenderedFeatures(event.point, {
              layers: [ids.bandPoints],
            })[0];
            const bandSlug = bandPoint?.properties?.slug as string | undefined;
            const bandCoordinates = (
              bandPoint?.geometry as
                | { coordinates?: [number, number] }
                | undefined
            )?.coordinates;
            if (bandSlug) {
              selectLocation("activity", bandSlug, bandCoordinates);
              return;
            }
          }

          if (liveMap.getLayer(ids.hit)) {
            const activityHit = liveMap.queryRenderedFeatures(event.point, {
              layers: [ids.hit],
            })[0];
            const activitySlug = activityHit?.properties?.slug as string | undefined;
            const activityCoordinates = (
              activityHit?.geometry as { coordinates?: [number, number] } | undefined
            )?.coordinates;
            if (activitySlug) {
              selectLocation("activity", activitySlug, activityCoordinates);
              return;
            }
          }
        }

        if (liveMap.getLayer("activity-trail-hit")) {
          const trailHit = liveMap.queryRenderedFeatures(event.point, {
            layers: ["activity-trail-hit"],
          })[0];
          const trailSlug = trailHit?.properties?.slug as string | undefined;
          if (trailSlug) {
            const trailKind = trailHit?.properties?.kind as string | undefined;
            onSelectRef.current?.(
              trailKind === "route" ? "route" : "activity",
              trailSlug,
            );
            return;
          }
        }

        if (liveMap.getLayer("cave-clusters")) {
          const caveCluster = liveMap.queryRenderedFeatures(event.point, {
            layers: ["cave-clusters"],
          })[0];
          if (caveCluster) {
            const source = liveMap.getSource("caves") as
              | GeoJSONSource
              | undefined;
            const clusterId = Number(caveCluster.properties?.cluster_id);
            const coordinates = (
              caveCluster.geometry as { coordinates: [number, number] }
            ).coordinates;
            if (source && Number.isFinite(clusterId)) {
              void source
                .getClusterExpansionZoom(clusterId)
                .then((zoom) => {
                  liveMap.easeTo({
                    center: coordinates,
                    zoom: selectionZoom(liveMap.getZoom(), Math.min(zoom, 15)),
                    duration: 500,
                  });
                })
                .catch(() => {
                  // A stale cluster id only means the view moved first.
                });
            }
            return;
          }
        }

        if (liveMap.getLayer("cave-hit")) {
          const caveHit = liveMap.queryRenderedFeatures(event.point, {
            layers: ["cave-hit"],
          })[0];
          const caveSlug = caveHit?.properties?.slug as string | undefined;
          const caveCoordinates = (
            caveHit?.geometry as { coordinates?: [number, number] } | undefined
          )?.coordinates;
          if (caveSlug) selectLocation("cave", caveSlug, caveCoordinates);
        }
      });

      for (const layer of [
        ...PEAK_CLUSTER_LAYERS,
        ...PEAK_HIT_LAYERS,
        ...PEAK_LABEL_LAYERS,
        ...ACTIVITY_LAYERS,
      ]) {
        liveMap.on("mouseenter", layer, () => {
          liveMap.getCanvas().style.cursor = "pointer";
        });
        liveMap.on("mouseleave", layer, () => {
          liveMap.getCanvas().style.cursor = "";
        });
      }
    }

    const reveal = () => {
      if (disposed || ready) return;
      ready = true;
      stage?.setAttribute("data-map", "ready");
      /* A slow basemap may pass the failure timer and then load; clear the
         cover instead of leaving a working globe behind an error message. */
      setFailed(false);
    };

    function applyTerrain(liveMap: MapLibreMap) {
      try {
        if (!liveMap.getSource("relief")) return;
        const exaggeration = terrainExaggeration(liveMap.getZoom());
        if (!liveMap.getTerrain()) {
          liveMap.setTerrain({ source: "relief", exaggeration });
        } else if (liveMap.terrain) {
          liveMap.terrain.exaggeration = exaggeration;
          liveMap.triggerRepaint();
        }
      } catch {
        // The globe still renders when relief cannot be built.
      }
    }

    try {
      const openingWorldZoom = worldZoom(
        container.clientWidth,
        container.clientHeight,
      );
      map = new MapLibreMap({
        container,
        style: createStyle({ globe: true }),
        center: location ? [location.lon, location.lat] : WORLD,
        zoom: location ? Math.max(11, openingWorldZoom) : openingWorldZoom,
        pitch: 0,
        minZoom: 0.4,
        maxZoom: 16,
        attributionControl: false,
        dragRotate: true,
        pitchWithRotate: false,
        maxPitch: 68,
        fadeDuration: 260,
        refreshExpiredTiles: false,
        maxTileCacheSize: 48,
        renderWorldCopies: false,
        cooperativeGestures: false,
        doubleClickZoom: true,
        keyboard: true,
        canvasContextAttributes: { antialias: true },
      });

      const liveMap = map;
      mapRef.current = liveMap;
      MAP_BANDS.set(liveMap, bandsAtWorldZoom(openingWorldZoom));
      if (import.meta.env.DEV) {
        (window as unknown as { __terraneMap?: MapLibreMap }).__terraneMap = liveMap;
      }
      liveMap.scrollZoom.setWheelZoomRate(1 / 450);
      liveMap.scrollZoom.setZoomRate(1 / 120);

      liveMap.addControl(
        new NavigationControl({ showCompass: true, showZoom: true, visualizePitch: false }),
        "bottom-left",
      );
      liveMap.addControl(new ResetControl(), "bottom-left");
      liveMap.addControl(new AttributionControl({ compact: true }), "bottom-right");

      const canvas = liveMap.getCanvas();
      canvas.setAttribute("tabindex", "0");
      canvas.setAttribute("aria-label", "Map — arrow keys pan, + and − zoom");

      liveMap.on("error", (event) => {
        if (import.meta.env.DEV) console.error("Terrane map error", event.error);
      });

      liveMap.on("load", () => {
        if (disposed) return;
        try {
          liveMap.setSky({
            "sky-color": "#05070d",
            "horizon-color": "#2b6c82",
            "fog-color": "#12333f",
            "sky-horizon-blend": 0.7,
            "horizon-fog-blend": 0.25,
            "fog-ground-blend": 0.06,
            "atmosphere-blend": 0.55,
          });
        } catch {
          // Sky is optional.
        }
        applyTerrain(liveMap);
        /* World clusters are pies of their categories. MapLibre asks for the
           icon by its mask name; generate it the first time it is needed. */
        /* A split that fails to draw is not asked for again: MapLibre repeats
           a missing image on every frame it is visible. */
        const attemptedMarkers = new Set<string>();
        liveMap.setMissingStyleImageResolver((id) => {
          if (id.startsWith(SPOT_MARKER_PREFIX)) {
            if (attemptedMarkers.has(id)) return;
            attemptedMarkers.add(id);
            const marker = spotMarkerImage(id);
            if (marker) {
              liveMap.addImage(id, marker, {
                pixelRatio: SPOT_MARKER_PIXEL_RATIO,
              });
            }
            return;
          }
          if (!id.startsWith(OVERVIEW_PIE_PREFIX)) return;
          const image = overviewPieImage(id.slice(OVERVIEW_PIE_PREFIX.length));
          if (image) {
            liveMap.addImage(id, image, {
              pixelRatio: OVERVIEW_PIE_PIXEL_RATIO,
            });
          }
        });
        try {
          addPeakLayers(liveMap);
          addInteractions(liveMap);
        } catch (error) {
          console.error("Terrane map layers", error);
        }
        try {
          applyPeakLabelUnits(liveMap, unitsRef.current);
        } catch {
          // Summit labels are optional; the map remains usable without them.
        }
        setMapReady(true);
      });

      liveMap.on("zoomend", () => applyTerrain(liveMap));
      liveMap.once("idle", reveal);

      revealTimer = window.setTimeout(reveal, 2500);
      failTimer = window.setTimeout(() => {
        if (!disposed && !ready) setFailed(true);
      }, 18000);

      const resizeObserver = new ResizeObserver(() => liveMap.resize());
      resizeObserver.observe(container);

      return () => {
        disposed = true;
        if (revealTimer !== undefined) window.clearTimeout(revealTimer);
        if (failTimer !== undefined) window.clearTimeout(failTimer);
        resizeObserver.disconnect();
        if (import.meta.env.DEV) {
          const debugWindow = window as unknown as { __terraneMap?: MapLibreMap };
          if (debugWindow.__terraneMap === liveMap) delete debugWindow.__terraneMap;
        }
        if (mapRef.current === liveMap) mapRef.current = null;
        liveMap.remove();
        stage?.removeAttribute("data-map");
      };
    } catch {
      setFailed(true);
      return () => {
        disposed = true;
        stage?.removeAttribute("data-map");
      };
    }
  }, [retryKey, peaks]);

  return (
    <div className="globe">
      <div
        ref={containerRef}
        className="globe__canvas"
        role="region"
        aria-label="Interactive globe. Drag to orbit and scroll or pinch to zoom."
      />

      {failed ? (
        <div className="globe__cover globe__cover--error" role="alert">
          <strong>The globe could not draw.</strong>
          <span>The basemap may be unavailable from this network.</span>
          <button
            type="button"
            className="button button--small"
            onClick={() => setRetryKey((key) => key + 1)}
          >
            Try again
          </button>
        </div>
      ) : null}
    </div>
  );
}
