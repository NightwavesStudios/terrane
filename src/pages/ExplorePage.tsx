import { lazy, Suspense, useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import Discover from "../components/Discover";
import Icon from "../components/Icon";
import { LISTS, PEAKS, getPeak, peakListLabel } from "../data/catalogue";
import { CAVES_META } from "../data/cavesMeta";
import { CLIMBING_SPOTS_META } from "../data/climbingSpotsMeta";
import { loadCaveSystems, type CaveSystem } from "../lib/caves";
import { loadClimbingSpots, type ClimbingSpot } from "../lib/climbingSpots";
import { formatAccuracy, formatElevation } from "../lib/format";
import type { PeakArea } from "../lib/peakAreas";
import { useUserLocation } from "../state/LocationContext";
import { useRecord } from "../state/RecordContext";
import type { GeoBounds } from "../lib/camera";

const Globe = lazy(() => import("../components/MapGlobe"));

type Selection = string | null;

interface AreaFocus {
  bounds: GeoBounds;
  label: string;
  count: number;
  token: number;
}

const NO_SPOTS: ClimbingSpot[] = [];
const NO_CAVES: CaveSystem[] = [];

export default function ExplorePage() {
  const [selected, setSelected] = useState<Selection>(null);
  const [spots, setSpots] = useState<ClimbingSpot[] | null>(null);
  const [caves, setCaves] = useState<CaveSystem[] | null>(null);
  const [showSpots, setShowSpots] = useState(true);
  const [showCaves, setShowCaves] = useState(false);
  const [focus, setFocus] = useState<AreaFocus | null>(null);
  const cavesRequested = useRef(false);
  const navigate = useNavigate();
  const { profile, units } = useRecord();
  const { location, status, error, locate } = useUserLocation();

  useEffect(() => {
    let cancelled = false;
    loadClimbingSpots()
      .then((loaded) => {
        if (!cancelled) setSpots(loaded);
      })
      .catch(() => {
        if (!cancelled) setSpots(NO_SPOTS);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const requestCaves = useCallback(() => {
    if (cavesRequested.current) return;
    cavesRequested.current = true;
    loadCaveSystems()
      .then(setCaves)
      .catch(() => setCaves(NO_CAVES));
  }, []);

  function toggleCaves() {
    setShowCaves((current) => !current);
    requestCaves();
  }

  function locateArea(area: PeakArea) {
    setSelected(null);
    setFocus({
      bounds: area.bounds,
      label: area.name,
      count: area.count,
      token: Date.now(),
    });
  }

  const rootSpotCount =
    spots === null
      ? null
      : spots.filter((spot) => spot.parentKey === null).length;
  const selectedPeak = selected ? getPeak(selected) : undefined;
  const logTarget = selectedPeak ? `/log?peak=${selectedPeak.slug}` : "/log";
  const logHref = profile
    ? logTarget
    : `/signin?returnTo=${encodeURIComponent(logTarget)}`;

  return (
    <section
      className="home"
      aria-label="Terrane globe, top-level climbing areas, caves and peaks"
    >
      <Suspense fallback={<div className="globe" aria-hidden="true" />}>
        <Globe
          peaks={PEAKS}
          spots={spots ?? NO_SPOTS}
          caves={caves ?? NO_CAVES}
          showSpots={showSpots}
          showCaves={showCaves}
          focus={focus}
          location={location}
          units={units}
          onSelect={(slug) => {
            setFocus(null);
            setSelected(slug);
          }}
          onOpenPeak={(slug) => navigate(`/peaks/${slug}`)}
          onOpenSpot={(slug) => navigate(`/places/${slug}`)}
          onOpenCave={(slug) => navigate(`/caves/${slug}`)}
        />
      </Suspense>
      <div className="globe-veil" aria-hidden="true" />
      <div className="vignette" aria-hidden="true" />
      <div className="map-tools">
        <button
          type="button"
          className="search-open location-toggle"
          onClick={locate}
          disabled={status === "locating"}
          aria-label={
            location ? "Update my current location" : "Show my current location"
          }
          title="Use this browser's location for this session only"
        >
          <Icon name="compass" size={15} />
          <span className="search-open-label">
            {status === "locating"
              ? "Locating…"
              : location
                ? "You are here"
                : "Locate me"}
          </span>
          {location ? (
            <span className="spot-toggle__count">
              {formatAccuracy(location.accuracyM, units) || "GPS"}
            </span>
          ) : null}
        </button>
        {error ? (
          <p className="location-note" role="alert">
            {error}{" "}
            <button
              type="button"
              className="location-note__retry"
              onClick={locate}
            >
              Try again
            </button>
          </p>
        ) : null}
        <Discover
          spots={spots}
          caves={caves}
          onRequestCaves={requestCaves}
          onLocate={locateArea}
        />
        <button
          type="button"
          className="search-open spot-toggle"
          aria-pressed={showSpots}
          onClick={() => setShowSpots((current) => !current)}
        >
          <Icon name="pin" size={15} />
          <span className="search-open-label">
            {showSpots ? "Areas on" : "Areas off"}
          </span>
          <span className="spot-toggle__count">
            {rootSpotCount === null
              ? "…"
              : rootSpotCount.toLocaleString("en-US")}
          </span>
        </button>
        <button
          type="button"
          className="search-open spot-toggle cave-toggle"
          aria-pressed={showCaves}
          onClick={toggleCaves}
        >
          <Icon name="pin" size={15} />
          <span className="search-open-label">
            {showCaves ? "Caves on" : "Caves off"}
          </span>
          <span className="spot-toggle__count">
            {caves === null
              ? "…"
              : caves.length.toLocaleString("en-US")}
          </span>
        </button>
      </div>

      <div
        className="explore-meta"
        aria-label={`${LISTS.filter((list) => list.subject === "peak").length} peak lists, ${PEAKS.length} peaks, ${CLIMBING_SPOTS_META.count} climbing spots and ${CAVES_META.systems} caves`}
      >
        <Link to="/lists">
          <strong>{LISTS.filter((list) => list.subject === "peak").length}</strong>{" "}
          peak lists
        </Link>
        <span aria-hidden="true">/</span>
        <Link to="/places?tab=summits">
          <strong>{PEAKS.length}</strong> peaks
        </Link>
        <span aria-hidden="true">/</span>
        <Link to="/places">
          <strong>{CLIMBING_SPOTS_META.count.toLocaleString("en-US")}</strong>{" "}
          climbing spots
        </Link>
        <span aria-hidden="true">/</span>
        <Link to="/caves">
          <strong>{CAVES_META.systems.toLocaleString("en-US")}</strong> caves
        </Link>
      </div>

      {focus ? (
        <aside
          className="globe-preview"
          aria-label={`${focus.label} mountain area`}
        >
          <button
            type="button"
            className="globe-preview__close"
            onClick={() => setFocus(null)}
            aria-label="Close area preview"
          >
            ×
          </button>
          <p className="eyebrow">Mountain area</p>
          <h2>{focus.label}</h2>
          <p className="globe-preview__meta">
            {focus.count} mapped peaks in this catalogue. This area has no page,
            so the globe is the record.
          </p>
        </aside>
      ) : null}

      {selectedPeak ? (
        <aside
          className="globe-preview"
          aria-label={`${selectedPeak.name} preview`}
        >
          <button
            type="button"
            className="globe-preview__close"
            onClick={() => setSelected(null)}
            aria-label="Close peak preview"
          >
            ×
          </button>
          <p className="eyebrow">
            {peakListLabel(selectedPeak)} · #{selectedPeak.rank}
          </p>
          <h2>{selectedPeak.name}</h2>
          <p className="globe-preview__meta">
            {formatElevation(
              selectedPeak.elevationM,
              units,
              selectedPeak.elevationFt,
            )}{" "}
            · {selectedPeak.range}
          </p>
          <div className="globe-preview__actions">
            <Link to={`/peaks/${selectedPeak.slug}`} className="button">
              View peak
            </Link>
            <Link to={logHref} className="button button--bright">
              <Icon name="plus" size={15} /> Log climb
            </Link>
          </div>
        </aside>
      ) : null}
    </section>
  );
}
