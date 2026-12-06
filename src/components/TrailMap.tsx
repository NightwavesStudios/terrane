import { useEffect, useRef, useState } from "react";
import {
  AttributionControl,
  Map as MapLibreMap,
  NavigationControl,
  setWorkerUrl,
} from "maplibre-gl";
import maplibreWorkerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?url";
import "maplibre-gl/dist/maplibre-gl.css";
import { createStyle } from "../map/style";
import {
  TRAIL_DIFFICULTY_COLORS,
  type TrailDifficulty,
} from "../lib/activityTrails";

setWorkerUrl(maplibreWorkerUrl);

/**
 * The trail itself, not a pin near it. The same geometry that is clickable on
 * the globe is shown here at a readable scale; every point comes from the OSM
 * way or relation named in the page footer.
 */
export default function TrailMap({
  lines,
  bbox,
  name,
  difficulty = "unknown",
  className = "",
}: {
  lines: [number, number][][];
  bbox: [number, number, number, number];
  name: string;
  difficulty?: TrailDifficulty;
  className?: string;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    let map: MapLibreMap | null = null;
    try {
      map = new MapLibreMap({
        container,
        style: createStyle(),
        bounds: bbox,
        fitBoundsOptions: { padding: 30, duration: 0 },
        maxZoom: 15,
        minZoom: 1,
        attributionControl: false,
        dragRotate: false,
        pitchWithRotate: false,
        touchPitch: false,
        scrollZoom: false,
        cooperativeGestures: false,
        renderWorldCopies: false,
      });
      map.addControl(
        new AttributionControl({ compact: true, customAttribution: "© OpenStreetMap" }),
      );
      map.addControl(new NavigationControl({ showCompass: false }), "top-right");
      map.on("load", () => {
        if (!map) return;
        map.addSource("trail", {
          type: "geojson",
          data: {
            type: "FeatureCollection",
            features: lines.map((line) => ({
              type: "Feature" as const,
              properties: {},
              geometry: {
                type: "LineString" as const,
                coordinates: line,
              },
            })),
          },
        });
        map.addLayer({
          id: "trail-casing",
          type: "line",
          source: "trail",
          layout: { "line-cap": "round", "line-join": "round" },
          paint: {
            "line-color": "rgba(4, 8, 13, 0.78)",
            "line-width": 7,
            "line-opacity": 0.9,
          },
        });
        map.addLayer({
          id: "trail-line",
          type: "line",
          source: "trail",
          layout: { "line-cap": "round", "line-join": "round" },
          paint: {
            "line-color": TRAIL_DIFFICULTY_COLORS[difficulty],
            "line-width": 3.6,
            "line-opacity": 0.98,
          },
        });
        map.fitBounds(bbox, { padding: 30, duration: 0 });
      });
      map.on("error", () => {
        /* A missing basemap tile must not replace a real geometry with an
           error panel; the line is still meaningful against the backdrop. */
      });
    } catch {
      setFailed(true);
    }

    return () => {
      map?.remove();
    };
  }, [bbox, difficulty, lines]);

  return (
    <figure className={`trail-map ${className}`.trim()}>
      {failed ? (
        <div className="trail-map__fallback">
          The trail map could not start. The geometry is still in the source
          record.
        </div>
      ) : (
        <div
          ref={containerRef}
          className="trail-map__canvas"
          role="img"
          aria-label={`Map of ${name}`}
        />
      )}
      <figcaption>
        <span>
          <strong>{name}</strong>
          <small>Trail line from OpenStreetMap · ODbL 1.0</small>
        </span>
      </figcaption>
    </figure>
  );
}
