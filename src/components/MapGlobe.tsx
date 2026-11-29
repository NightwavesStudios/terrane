import { useEffect, useRef, useState } from "react";
import {
  AttributionControl,
  LngLat,
  Map as MapLibreMap,
  NavigationControl,
  setWorkerUrl,
  type ExpressionSpecification,
  type GeoJSONSource,
  type IControl,
} from "maplibre-gl";
import type { Peak } from "../types/geography";
import type { DiscoveryBounds, DiscoveryPlace } from "../types/discovery";
import type { Units } from "../lib/format";
import maplibreWorkerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?url";
import "maplibre-gl/dist/maplibre-gl.css";
import {
  areaFocusZoom,
  boundsCenter,
  boundsFitZoom,
  boundsOfPoints,
  clusterDiscoveryZoom,
  peakFocusPadding,
  peakFocusZoom,
  placeFocusZoom,
  worldZoom,
} from "../lib/camera";
import { buildPeakFeatures } from "../map/peakFeatures";
import { buildPlaceFeatures } from "../map/placeFeatures";
import { createStyle, peakLabelField } from "../map/style";

setWorkerUrl(maplibreWorkerUrl);

const WORLD: [number, number] = [12, 22];

const PEAK_LAYER_IDS = [
  "peak-clusters",
  "peak-cluster-count",
  "peak-point-halo",
  "peak-points",
  "peak-hit",
  "peak-labels",
];

const PLACE_LAYER_IDS = [
  "place-clusters",
  "place-cluster-count",
  "place-halo",
  "place-points",
  "place-hit",
  "place-labels",
];

/** Warm cream for a cluster, then a discovery colour per category. */
const PLACE_POINT_COLOR = [
  "match",
  ["get", "category"],
  "range",
  "#8dd6bf",
  "wilderness",
  "#6fc9a8",
  "park",
  "#a7d9b8",
  "notch",
  "#9fb3c8",
  "lake",
  "#5ad2de",
  "waterfall",
  "#8fe6ee",
  "ravine",
  "#b9c7ff",
  "hut",
  "#f7eeda",
  "drive",
  "#d8a06a",
  "heritage",
  "#e2b98c",
  "#f7eeda",
] as unknown as ExpressionSpecification;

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

function applyPeakLabelUnits(map: MapLibreMap, units: Units) {
  if (!map.getLayer("peak-labels")) return;
  map.setLayoutProperty("peak-labels", "text-field", peakLabelField(units));
}

function applyLayerVisibility(
  map: MapLibreMap,
  showPeaks: boolean,
  showPlaces: boolean,
) {
  for (const id of PEAK_LAYER_IDS) {
    if (map.getLayer(id)) {
      map.setLayoutProperty(id, "visibility", showPeaks ? "visible" : "none");
    }
  }
  for (const id of PLACE_LAYER_IDS) {
    if (map.getLayer(id)) {
      map.setLayoutProperty(id, "visibility", showPlaces ? "visible" : "none");
    }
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
  bounds: DiscoveryBounds,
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

/** Frame the whole discovery region below the map chrome. */
function applyAreaFocus(
  liveMap: MapLibreMap,
  bounds: DiscoveryBounds,
  memberCount = 0,
) {
  const canvas = liveMap.getCanvas();
  if (!canvas.clientWidth || !canvas.clientHeight) return;
  const fitted = fitCameraForBounds(
    liveMap,
    bounds,
    collectionPadding(canvas.clientWidth),
  );
  const fallbackZoom = boundsFitZoom(
    bounds,
    canvas.clientWidth,
    canvas.clientHeight,
    64,
  );
  const center = fitted?.center ?? boundsCenter(bounds);
  const zoom = Math.max(
    liveMap.getMinZoom(),
    areaFocusZoom(fitted?.zoom ?? fallbackZoom, memberCount),
  );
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
    duration: 1300,
    curve: 1.2,
    essential: true,
  });
}

/**
 * A place deep link lands where clicking its map point would: the point under
 * the camera at the same neighbourhood zoom, with room above the preview card
 * on a narrow screen.
 */
function applyPlaceFocus(
  liveMap: MapLibreMap,
  place: { lat: number; lon: number },
) {
  const canvas = liveMap.getCanvas();
  if (!canvas.clientWidth || !canvas.clientHeight) return;
  const center: [number, number] = [place.lon, place.lat];
  const zoom = placeFocusZoom(liveMap.getZoom());
  const padding = peakFocusPadding(window.innerWidth);
  const reducedMotion = window.matchMedia(
    "(prefers-reduced-motion: reduce)",
  ).matches;
  liveMap.stop();
  if (reducedMotion) {
    liveMap.jumpTo({ center, zoom });
    return;
  }
  liveMap.flyTo({
    center,
    zoom,
    pitch: 12,
    bearing: liveMap.getBearing(),
    padding,
    curve: 1.2,
    duration: 1200,
    essential: true,
  });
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

/** A deep link's camera request: an area fit or one place. */
export type MapFocusRequest =
  | { id: number; bounds: DiscoveryBounds; memberCount?: number }
  | { id: number; place: { lat: number; lon: number } };

interface Props {
  peaks?: Peak[];
  places?: DiscoveryPlace[];
  units?: Units;
  showPeaks?: boolean;
  showPlaces?: boolean;
  focusRequest?: MapFocusRequest | null;
  onSelect?: (slug: string) => void;
  onSelectPlace?: (slug: string) => void;
  onOpenPeak?: (slug: string) => void;
  onOpenPlace?: (slug: string) => void;
}

export default function MapGlobe({
  peaks = [],
  places = [],
  units = "imperial",
  showPeaks = true,
  showPlaces = true,
  focusRequest = null,
  onSelect,
  onSelectPlace,
  onOpenPeak,
  onOpenPlace,
}: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const onSelectRef = useRef(onSelect);
  const onSelectPlaceRef = useRef(onSelectPlace);
  const onOpenPeakRef = useRef(onOpenPeak);
  const onOpenPlaceRef = useRef(onOpenPlace);
  const unitsRef = useRef(units);
  unitsRef.current = units;
  const showPeaksRef = useRef(showPeaks);
  showPeaksRef.current = showPeaks;
  const showPlacesRef = useRef(showPlaces);
  showPlacesRef.current = showPlaces;
  const focusRequestRef = useRef(focusRequest);
  focusRequestRef.current = focusRequest;
  const appliedFocusIdRef = useRef<number | null>(null);
  const focusTimerRef = useRef<number | undefined>(undefined);
  const [failed, setFailed] = useState(false);
  const [retryKey, setRetryKey] = useState(0);

  useEffect(() => {
    onSelectRef.current = onSelect;
  }, [onSelect]);

  useEffect(() => {
    onSelectPlaceRef.current = onSelectPlace;
  }, [onSelectPlace]);

  useEffect(() => {
    onOpenPeakRef.current = onOpenPeak;
  }, [onOpenPeak]);

  useEffect(() => {
    onOpenPlaceRef.current = onOpenPlace;
  }, [onOpenPlace]);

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
    if (!liveMap) return;
    try {
      applyLayerVisibility(liveMap, showPeaks, showPlaces);
    } catch {
      // The load handler applies the current mode once the style is ready.
    }
  }, [showPeaks, showPlaces]);

  /**
   * A deep-linked focus can arrive before the lazy map has a canvas. Retry
   * briefly until the map and its dimensions exist, then apply the request
   * once. The load handler also calls this so a request that arrives during
   * mounting is not lost.
   */
  function applyPendingFocus(attempt = 0) {
    const request = focusRequestRef.current;
    if (!request) return;
    if (appliedFocusIdRef.current === request.id) return;
    const liveMap = mapRef.current;
    const canvas = liveMap?.getCanvas();
    if (!liveMap || !canvas?.clientWidth || !canvas.clientHeight) {
      if (attempt < 60 && focusTimerRef.current === undefined) {
        focusTimerRef.current = window.setTimeout(() => {
          focusTimerRef.current = undefined;
          applyPendingFocus(attempt + 1);
        }, 100);
      }
      return;
    }
    if ("place" in request) {
      applyPlaceFocus(liveMap, request.place);
    } else {
      applyAreaFocus(liveMap, request.bounds, request.memberCount ?? 0);
    }
    appliedFocusIdRef.current = request.id;
  }

  /* Area focus: fit the whole region, not a fixed zoom. */
  useEffect(() => {
    if (!focusRequest) return;
    appliedFocusIdRef.current = null;
    if (focusTimerRef.current !== undefined) {
      window.clearTimeout(focusTimerRef.current);
      focusTimerRef.current = undefined;
    }
    applyPendingFocus(0);
    return () => {
      if (focusTimerRef.current !== undefined) {
        window.clearTimeout(focusTimerRef.current);
        focusTimerRef.current = undefined;
      }
    };
    // applyPendingFocus reads the current refs; the request id is the trigger.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusRequest]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const stage = container.closest(".home");
    stage?.removeAttribute("data-map");
    appliedFocusIdRef.current = null;
    setFailed(false);

    let disposed = false;
    let map: MapLibreMap | null = null;
    let ready = false;
    let revealTimer: number | undefined;
    let failTimer: number | undefined;

    function addPeakLayers(liveMap: MapLibreMap) {
      const features = buildPeakFeatures(peaks);

      liveMap.addSource("peaks", {
        type: "geojson",
        data: { type: "FeatureCollection", features },
        cluster: true,
        /* Summit-group fits land near 8.5 at narrow width and 9.1 at desktop.
           Keep the cutoff below both so a fitted dive reveals the summits
           themselves rather than another cluster ring. */
        clusterMaxZoom: 7,
        clusterRadius: 34,
      });

      liveMap.addLayer({
        id: "peak-clusters",
        type: "circle",
        source: "peaks",
        filter: ["has", "point_count"],
        paint: {
          "circle-color": [
            "step",
            ["get", "point_count"],
            "#d9c9a7",
            10,
            "#efdcb8",
            40,
            "#f7eeda",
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
          "circle-stroke-width": 1,
          "circle-stroke-color": "rgba(247, 238, 218, 0.5)",
          "circle-opacity": 0.94,
        },
      });

      liveMap.addLayer({
        id: "peak-cluster-count",
        type: "symbol",
        source: "peaks",
        filter: ["has", "point_count"],
        layout: {
          "text-field": ["get", "point_count_abbreviated"],
          "text-font": ["Noto Sans Bold"],
          "text-size": 10,
          "text-allow-overlap": true,
        },
        paint: { "text-color": "#05070c" },
      });

      liveMap.addLayer({
        id: "peak-point-halo",
        type: "circle",
        source: "peaks",
        filter: ["!", ["has", "point_count"]],
        paint: {
          "circle-color": "rgba(141, 214, 191, 0.16)",
          "circle-radius": 10,
          "circle-blur": 0.4,
        },
      });

      liveMap.addLayer({
        id: "peak-points",
        type: "circle",
        source: "peaks",
        filter: ["!", ["has", "point_count"]],
        paint: {
          "circle-color": "#f7eeda",
          "circle-radius": 3.5,
          "circle-stroke-width": 1,
          "circle-stroke-color": "#05070c",
        },
      });

      /* A summit marker is deliberately small, but the discovery target should
         not be. This nearly transparent circle sits below the labels and gives
         the pointer a 16 px hit radius around every unclustered peak. */
      liveMap.addLayer({
        id: "peak-hit",
        type: "circle",
        source: "peaks",
        filter: ["!", ["has", "point_count"]],
        paint: {
          "circle-color": "rgba(5, 7, 12, 0.01)",
          "circle-radius": 16,
        },
      });

      liveMap.addLayer({
        id: "peak-labels",
        type: "symbol",
        source: "peaks",
        filter: ["!", ["has", "point_count"]],
        minzoom: 9.5,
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

    function addPlaceLayers(liveMap: MapLibreMap) {
      const features = buildPlaceFeatures(places);

      liveMap.addSource("places", {
        type: "geojson",
        data: { type: "FeatureCollection", features },
        cluster: true,
                /* The pilot is small enough to show every place once the area focus
           lands on the region; only the world and multi-state views need a
           cluster. MapLibre clusters at the tile zoom, so the cutoff sits one
           level below the area-focus fit. */
        clusterMaxZoom: 6,
        clusterRadius: 28,
      });

      liveMap.addLayer({
        id: "place-clusters",
        type: "circle",
        source: "places",
        filter: ["has", "point_count"],
        paint: {
          "circle-color": [
            "step",
            ["get", "point_count"],
            "#d8a06a",
            10,
            "#e7bd8c",
            40,
            "#f3d8b4",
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
          "circle-stroke-width": 1,
          "circle-stroke-color": "rgba(247, 238, 218, 0.55)",
          "circle-opacity": 0.94,
        },
      });

      liveMap.addLayer({
        id: "place-cluster-count",
        type: "symbol",
        source: "places",
        filter: ["has", "point_count"],
        layout: {
          "text-field": ["get", "point_count_abbreviated"],
          "text-font": ["Noto Sans Bold"],
          "text-size": 10,
          "text-allow-overlap": true,
        },
        paint: { "text-color": "#0b0d0f" },
      });

      liveMap.addLayer({
        id: "place-halo",
        type: "circle",
        source: "places",
        filter: ["!", ["has", "point_count"]],
        paint: {
          "circle-color": "rgba(216, 160, 106, 0.17)",
          "circle-radius": 12,
          "circle-blur": 0.45,
        },
      });

      liveMap.addLayer({
        id: "place-points",
        type: "circle",
        source: "places",
        filter: ["!", ["has", "point_count"]],
        paint: {
          "circle-color": PLACE_POINT_COLOR,
          "circle-radius": [
            "interpolate",
            ["linear"],
            ["zoom"],
            6,
            3.2,
            11,
            4.6,
            14,
            5.2,
          ],
          "circle-stroke-width": 1,
          "circle-stroke-color": "rgba(5, 7, 12, 0.72)",
        },
      });

      liveMap.addLayer({
        id: "place-hit",
        type: "circle",
        source: "places",
        filter: ["!", ["has", "point_count"]],
        paint: {
          "circle-color": "rgba(5, 7, 12, 0.01)",
          "circle-radius": 18,
        },
      });

      liveMap.addLayer({
        id: "place-labels",
        type: "symbol",
        source: "places",
        filter: ["!", ["has", "point_count"]],
        minzoom: 9.2,
        layout: {
          "text-field": ["get", "name"],
          "text-font": ["Noto Sans Regular"],
          "text-size": ["interpolate", ["linear"], ["zoom"], 9.2, 9.5, 14, 11.5],
          "text-letter-spacing": 0.01,
          "text-anchor": "top",
          "text-offset": [0, 0.7],
          "text-max-width": 9,
          "text-padding": 6,
          "text-optional": true,
        },
        paint: {
          "text-color": "#d8eee5",
          "text-halo-color": "#04070c",
          "text-halo-width": 1.2,
          "text-halo-blur": 0.5,
          "text-opacity": ["interpolate", ["linear"], ["zoom"], 9.2, 0, 10.2, 0.88],
        },
      });
    }

    function addInteractions(liveMap: MapLibreMap) {
      function selectPeak(
        slug: string | undefined,
        coordinates: [number, number] | undefined,
      ) {
        if (coordinates) {
          const reducedMotion = window.matchMedia(
            "(prefers-reduced-motion: reduce)",
          ).matches;
          const center: [number, number] = [coordinates[0], coordinates[1]];
          const zoom = peakFocusZoom(liveMap.getZoom());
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

        if (slug) onSelectRef.current?.(slug);
      }

      function selectPlace(
        slug: string | undefined,
        coordinates: [number, number] | undefined,
      ) {
        if (coordinates) {
          const reducedMotion = window.matchMedia(
            "(prefers-reduced-motion: reduce)",
          ).matches;
          const center: [number, number] = [coordinates[0], coordinates[1]];
          const zoom = placeFocusZoom(liveMap.getZoom());
          const padding = peakFocusPadding(window.innerWidth);
          liveMap.stop();
          if (reducedMotion) {
            liveMap.jumpTo({ center, zoom });
          } else {
            liveMap.flyTo({
              center,
              zoom,
              pitch: 20,
              bearing: liveMap.getBearing(),
              padding,
              curve: 1.2,
              duration: 850,
              essential: true,
            });
          }
        }

        if (slug) onSelectPlaceRef.current?.(slug);
      }

      function moveToCluster(
        coordinates: [number, number],
        targetZoom: number,
      ) {
        const currentZoom = liveMap.getZoom();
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
            zoom: targetZoom,
            bearing: 0,
            pitch: 0,
          });
          return;
        }
        liveMap.flyTo({
          center: coordinates,
          zoom: targetZoom,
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
        /* Discoveries render above summits, so a discovery cluster wins when
           the two overlap at world scale. */
        const placeCluster = liveMap.queryRenderedFeatures(event.point, {
          layers: ["place-clusters"],
        })[0];
        const peakCluster = liveMap.queryRenderedFeatures(event.point, {
          layers: ["peak-clusters"],
        })[0];
        const cluster = placeCluster ?? peakCluster;
        if (cluster) {
          const isPlace = cluster.layer?.id === "place-clusters";
          const source = liveMap.getSource(isPlace ? "places" : "peaks") as
            | GeoJSONSource
            | undefined;
          const clusterId = cluster.properties?.cluster_id as number | undefined;
          const coordinates = (
            cluster.geometry as { coordinates: [number, number] }
          ).coordinates;
          if (clusterId === undefined || !source) return;
          void diveIntoCluster(
            source,
            clusterId,
            coordinates,
            Number(cluster.properties?.point_count ?? 0),
          );
          return;
        }

        const hits = liveMap.queryRenderedFeatures(event.point, {
          layers: ["peak-hit", "place-hit"],
        });
        let feature = hits[0];
        for (const candidate of hits.slice(1)) {
          const candidateCoordinates = (
            candidate.geometry as
              | { coordinates?: [number, number] }
              | undefined
          )?.coordinates;
          const featureCoordinates = (
            feature?.geometry as
              | { coordinates?: [number, number] }
              | undefined
          )?.coordinates;
          if (!candidateCoordinates || !featureCoordinates) continue;
          const candidatePoint = liveMap.project(candidateCoordinates);
          const featurePoint = liveMap.project(featureCoordinates);
          if (
            Math.hypot(
              candidatePoint.x - event.point.x,
              candidatePoint.y - event.point.y,
            ) <
            Math.hypot(
              featurePoint.x - event.point.x,
              featurePoint.y - event.point.y,
            )
          ) {
            feature = candidate;
          }
        }
        if (feature) {
          const coordinates = (
            feature.geometry as
              | { coordinates?: [number, number] }
              | undefined
          )?.coordinates;
          const slug = feature.properties?.slug as string | undefined;
          if (feature.layer?.id === "place-hit") {
            selectPlace(slug, coordinates);
          } else {
            selectPeak(slug, coordinates);
          }
          return;
        }

        /* A marker wins over its own label inside the forgiving hit area;
           labels still open the full page when clicked away from a marker. */
        const label =
          liveMap.queryRenderedFeatures(event.point, {
            layers: ["place-labels"],
          })[0] ??
          liveMap.queryRenderedFeatures(event.point, {
            layers: ["peak-labels"],
          })[0];
        if (!label) return;
        const labelSlug = label.properties?.slug as string | undefined;
        const labelCoordinates = (
          label.geometry as
            | { coordinates?: [number, number] }
            | undefined
        )?.coordinates;
        if (label.layer?.id === "place-labels") {
          if (labelSlug && onOpenPlaceRef.current) {
            onOpenPlaceRef.current(labelSlug);
            return;
          }
          selectPlace(labelSlug, labelCoordinates);
          return;
        }
        if (labelSlug && onOpenPeakRef.current) {
          onOpenPeakRef.current(labelSlug);
          return;
        }
        selectPeak(labelSlug, labelCoordinates);
      });

      for (const layer of [
        "peak-clusters",
        "place-clusters",
        "peak-hit",
        "place-hit",
        "peak-labels",
        "place-labels",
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
      map = new MapLibreMap({
        container,
        style: createStyle({ globe: true }),
        center: WORLD,
        zoom: worldZoom(container.clientWidth, container.clientHeight),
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
        try {
          addPeakLayers(liveMap);
          addPlaceLayers(liveMap);
          applyLayerVisibility(
            liveMap,
            showPeaksRef.current,
            showPlacesRef.current,
          );
          addInteractions(liveMap);
        } catch (error) {
          console.error("Terrane discovery layers", error);
        }
        /* A deep link can request the region before this map has finished
           mounting, so apply the pending focus once the camera is usable. */
        if (focusRequestRef.current) {
          try {
            applyPendingFocus(0);
          } catch {
            // The map still opens; the area button remains available.
          }
        }
        try {
          applyPeakLabelUnits(liveMap, unitsRef.current);
        } catch {
          // Summit labels are optional; the map remains usable without them.
        }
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
        if (focusTimerRef.current !== undefined) {
          window.clearTimeout(focusTimerRef.current);
          focusTimerRef.current = undefined;
        }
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
  }, [retryKey, peaks, places]);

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
