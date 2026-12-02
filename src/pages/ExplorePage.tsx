import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { Link, useNavigate } from "react-router-dom";
import Discover from "../components/Discover";
import Icon from "../components/Icon";
import { PEAKS, getPeak, peakListLabel } from "../data/catalogue";
import { CAVES_META } from "../data/cavesMeta";
import { CLIMBING_SPOTS_META } from "../data/climbingSpotsMeta";
import { loadCaveSystems, type CaveSystem } from "../lib/caves";
import {
  loadClimbingSpots,
  spotDisciplineSummary,
  type ClimbingSpot,
} from "../lib/climbingSpots";
import { formatAccuracy, formatDistance, formatElevation } from "../lib/format";
import { distanceKm } from "../lib/geo";
import type { PeakArea } from "../lib/peakAreas";
import { useUserLocation } from "../state/LocationContext";
import { useRecord } from "../state/RecordContext";
import type { GeoBounds } from "../lib/camera";

const Globe = lazy(() => import("../components/MapGlobe"));

type Selection = { kind: "peak" | "spot" | "cave"; slug: string } | null;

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
  const [showPeaks, setShowPeaks] = useState(true);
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

  /* Whole-degree source points and 0,0 are not placed on the globe, so the
     layer count shows what is actually mapped rather than every record. */
  const mappedRootCount =
    spots === null
      ? null
      : spots.filter(
          (spot) =>
            spot.parentKey === null && spot.coordinateQuality === "mapped",
        ).length;
  const spotsBySlug = useMemo(
    () => new Map((spots ?? []).map((spot) => [spot.slug, spot])),
    [spots],
  );
  const cavesBySlug = useMemo(
    () => new Map((caves ?? []).map((cave) => [cave.slug, cave])),
    [caves],
  );
  const selectedPeak =
    selected?.kind === "peak" ? getPeak(selected.slug) : undefined;
  const selectedSpot =
    selected?.kind === "spot" ? spotsBySlug.get(selected.slug) : undefined;
  const selectedCave =
    selected?.kind === "cave" ? cavesBySlug.get(selected.slug) : undefined;
  const logTarget = selectedPeak ? `/log?peak=${selectedPeak.slug}` : "/log";
  const logHref = profile
    ? logTarget
    : `/signin?returnTo=${encodeURIComponent(logTarget)}`;

  function awayFrom(lat: number | null, lon: number | null): string {
    if (!location || lat === null || lon === null) return "";
    return `${formatDistance(
      distanceKm(location.lat, location.lon, lat, lon),
      units,
    )} away`;
  }

  return (
    <section
      className="home"
      aria-label="Terrane globe, summits, climbing areas and caves"
    >
      <Suspense fallback={<div className="globe" aria-hidden="true" />}>
        <Globe
          peaks={PEAKS}
          spots={spots ?? NO_SPOTS}
          caves={caves ?? NO_CAVES}
          showPeaks={showPeaks}
          showSpots={showSpots}
          showCaves={showCaves}
          focus={focus}
          location={location}
          units={units}
          onSelect={(kind, slug) => {
            setFocus(null);
            setSelected({ kind, slug });
          }}
          onOpenPeak={(slug) => navigate(`/peaks/${slug}`)}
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
          aria-pressed={showPeaks}
          onClick={() => setShowPeaks((current) => !current)}
        >
          <Icon name="peak" size={15} />
          <span className="search-open-label">
            {showPeaks ? "Summits on" : "Summits off"}
          </span>
          <span className="spot-toggle__count">
            {PEAKS.length.toLocaleString("en-US")}
          </span>
        </button>
        <button
          type="button"
          className="search-open spot-toggle"
          aria-pressed={showSpots}
          onClick={() => setShowSpots((current) => !current)}
          title="Top-level climbing areas with a usable source coordinate"
        >
          <Icon name="crag" size={15} />
          <span className="search-open-label">
            {showSpots ? "Climbing areas on" : "Climbing areas off"}
          </span>
          <span className="spot-toggle__count">
            {mappedRootCount === null
              ? "…"
              : mappedRootCount.toLocaleString("en-US")}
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
        aria-label={`${PEAKS.length.toLocaleString("en-US")} summits, ${CLIMBING_SPOTS_META.count} climbing areas and ${CAVES_META.publishedSystems} caves`}
      >
        <Link to="/peaks">
          <strong>{PEAKS.length.toLocaleString("en-US")}</strong> summits
        </Link>
        <span aria-hidden="true">/</span>
        <Link to="/places">
          <strong>{CLIMBING_SPOTS_META.count.toLocaleString("en-US")}</strong>{" "}
          climbing areas
        </Link>
        <span aria-hidden="true">/</span>
        <Link to="/caves">
          <strong>{CAVES_META.publishedSystems.toLocaleString("en-US")}</strong>{" "}
          caves
        </Link>
      </div>

      {focus ? (
        <aside
          className="globe-preview"
          aria-label={`${focus.label} mountain range`}
        >
          <button
            type="button"
            className="globe-preview__close"
            onClick={() => setFocus(null)}
            aria-label="Close range preview"
          >
            ×
          </button>
          <p className="eyebrow">Mountain range</p>
          <h2>{focus.label}</h2>
          <p className="globe-preview__meta">
            {focus.count} mapped peaks in this catalogue. This range has no
            page, so the globe is the record.
          </p>
        </aside>
      ) : null}

      {selectedSpot ? (
        <aside
          className="globe-preview"
          aria-label={`${selectedSpot.name} preview`}
        >
          <button
            type="button"
            className="globe-preview__close"
            onClick={() => setSelected(null)}
            aria-label="Close spot preview"
          >
            ×
          </button>
          <p className="eyebrow">
            {selectedSpot.kind === "boulder_area"
              ? "Bouldering area"
              : selectedSpot.kind === "crag"
                ? "Crag"
                : "Climbing area"}{" "}
            · {selectedSpot.country}
          </p>
          <h2>{selectedSpot.name}</h2>
          <p className="globe-preview__meta">
            {[
              spotDisciplineSummary(selectedSpot, 2) || "Style not recorded",
              selectedSpot.region,
              selectedSpot.coordinateQuality === "mapped"
                ? awayFrom(selectedSpot.lat, selectedSpot.lon)
                : "",
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
          <div className="globe-preview__actions">
            <Link to={`/places/${selectedSpot.slug}`} className="button">
              View place
            </Link>
          </div>
        </aside>
      ) : null}

      {selectedCave ? (
        <aside
          className="globe-preview"
          aria-label={`${selectedCave.name} preview`}
        >
          <button
            type="button"
            className="globe-preview__close"
            onClick={() => setSelected(null)}
            aria-label="Close cave preview"
          >
            ×
          </button>
          <p className="eyebrow">Cave · {selectedCave.country}</p>
          <h2>{selectedCave.name}</h2>
          <p className="globe-preview__meta">
            {[
              selectedCave.entrances.length === 1
                ? "1 mapped entrance"
                : `${selectedCave.entrances.length} mapped entrances`,
              awayFrom(selectedCave.lat, selectedCave.lon),
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
          <div className="globe-preview__actions">
            <Link to={`/caves/${selectedCave.slug}`} className="button">
              View cave
            </Link>
          </div>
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
