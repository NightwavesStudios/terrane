import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import Discover from "../components/Discover";
import Icon from "../components/Icon";
import { PEAK_RECORDS, getPeakRecord } from "../data/catalogue";
import {
  CATALOGUE_COUNTS,
  verifiedPeakActivityCount,
} from "../lib/catalogueCounts";
import {
  areaCounts,
  SPOT_DISCIPLINE_TO_ACTIVITY,
} from "../lib/climbingActivities";
import {
  CLIMBING_LAYER_COLORS,
  CLIMBING_MARKER_COLOR,
} from "../lib/spotMarker";
import { loadAlpineObjectives, type AlpineObjective } from "../lib/alpine";
import { loadFerrataRoutes, type FerrataRoute } from "../lib/ferrata";
import {
  loadClimbingSpots,
  mapPointSpots,
  spotDisciplineSummary,
  type ClimbingSpot,
  type SpotDiscipline,
} from "../lib/climbingSpots";
import {
  PEAK_ACTIVITY_OPTIONS,
  peakActivityId,
  peakActivityLabel,
} from "../lib/peakActivity";
import { formatAccuracy, formatDistance, formatElevation } from "../lib/format";
import { distanceKm } from "../lib/geo";
import type { PeakArea } from "../lib/peakAreas";
import { useUserLocation } from "../state/LocationContext";
import { useRecord } from "../state/RecordContext";
import type { GeoBounds } from "../lib/camera";
import type { PeakActivityId } from "../types/geography";

const Globe = lazy(() => import("../components/MapGlobe"));

type Selection = {
  kind: "peak" | "spot";
  slug: string;
} | null;

interface AreaFocus {
  bounds: GeoBounds;
  label: string;
  count: number;
  token: number;
}

const NO_SPOTS: ClimbingSpot[] = [];
const NO_FERRATA: readonly FerrataRoute[] = [];
const NO_ALPINE: readonly AlpineObjective[] = [];

type LayerGroupId = "climbing" | "summits";

interface LayerGroup {
  id: LayerGroupId;
  label: string;
  summary: string;
  color: string;
}

const LAYER_GROUPS: readonly LayerGroup[] = [
  {
    id: "climbing",
    label: "Climbing",
    summary:
      "Crags, bouldering areas, single-pitch and multi-pitch climbing, ice, via ferrata and alpine objectives.",
    color: "#e39b73",
  },
  {
    id: "summits",
    label: "Summits",
    summary:
      "Peaks with a source-stated ascent route or a publisher roster objective.",
    color: "#8bc9a5",
  },
];

interface ClimbingDiscipline {
  id: string;
  label: string;
  summary: string;
}

/* The climbing disciplines the globe can hide. The spot styles fold into the
   first four through `SPOT_DISCIPLINE_TO_ACTIVITY`; via ferrata and alpine own
   their own catalogues. */
const CLIMBING_DISCIPLINES: readonly ClimbingDiscipline[] = [
  {
    id: "bouldering",
    label: "Bouldering",
    summary: "Short rock problems climbed without ropes.",
  },
  {
    id: "single-pitch-climbing",
    label: "Single-Pitched Climbing",
    summary:
      "Roped climbs that finish at one anchor, including sport, trad and top-rope records.",
  },
  {
    id: "multi-pitch-climbing",
    label: "Multi-Pitch Climbing",
    summary: "Roped climbs with more than one pitch, including big-wall and aid routes.",
  },
  {
    id: "ice-climbing",
    label: "Ice",
    summary: "Waterfall ice, frozen seepage and mixed rock-and-ice climbs.",
  },
  {
    id: "via-ferrata",
    label: "Via Ferrata",
    summary: "Protected climbing routes with fixed cables and ladders.",
  },
  {
    id: "alpine-climbing",
    label: "Alpine",
    summary: "Mountain routes on rock, snow and ice.",
  },
];

/* Climbing spots carry source styles, not discipline ids. This bridge lets a
   discipline toggle filter the spot layer. */
const ACTIVITY_TO_SPOT_DISCIPLINES: Partial<Record<string, SpotDiscipline[]>> = {};
for (const [spotDiscipline, activity] of Object.entries(
  SPOT_DISCIPLINE_TO_ACTIVITY,
) as [SpotDiscipline, string | undefined][]) {
  if (!activity) continue;
  const list = ACTIVITY_TO_SPOT_DISCIPLINES[activity] ?? [];
  list.push(spotDiscipline);
  ACTIVITY_TO_SPOT_DISCIPLINES[activity] = list;
}

const SPOT_DISCIPLINES = CLIMBING_DISCIPLINES.filter(
  (discipline) => discipline.id !== "via-ferrata" && discipline.id !== "alpine-climbing",
);

const ALL_PLACE_COUNT = CATALOGUE_COUNTS.total;

function count(value: number): string {
  return value.toLocaleString("en-US");
}

/**
 * The marker key: one climbing colour for every climbing place, plus the two
 * catalogue layers that keep a colour of their own. A place in more than one
 * discipline is one split marker of shades, so no discipline has a colour to
 * list here; the place's own page names them.
 */
function ClimbingMarkerLegend() {
  return (
    <div className="climbing-legend" role="group" aria-label="Map marker colours">
      <span className="climbing-legend__title">Map key</span>
      <ul className="climbing-legend__list">
        <li>
          <span
            className="climbing-legend__dot"
            style={{ background: CLIMBING_MARKER_COLOR }}
            aria-hidden="true"
          />
          Climbing
        </li>
        <li>
          <span
            className="climbing-legend__dot"
            style={{ background: CLIMBING_LAYER_COLORS.ferrata }}
            aria-hidden="true"
          />
          Via ferrata
        </li>
        <li>
          <span
            className="climbing-legend__dot"
            style={{ background: CLIMBING_LAYER_COLORS.alpine }}
            aria-hidden="true"
          />
          Alpine
        </li>
      </ul>
      <p className="climbing-legend__note">
        A place with more than one discipline is one marker in shades of the
        climbing colour.
      </p>
    </div>
  );
}

export default function ExplorePage() {
  const [selected, setSelected] = useState<Selection>(null);
  const [layersOpen, setLayersOpen] = useState(false);
  const [spots, setSpots] = useState<ClimbingSpot[] | null>(null);
  const [spotsLoading, setSpotsLoading] = useState(false);
  const [spotsError, setSpotsError] = useState("");
  const [visibleGroups, setVisibleGroups] = useState<Set<LayerGroupId>>(
    () => new Set<LayerGroupId>(["climbing", "summits"]),
  );
  const [expandedGroup, setExpandedGroup] = useState<LayerGroupId | null>(null);
  const [hiddenDisciplines, setHiddenDisciplines] = useState<Set<string>>(
    () => new Set(),
  );
  const [focus, setFocus] = useState<AreaFocus | null>(null);
  const [ferrata, setFerrata] = useState<FerrataRoute[] | null>(null);
  const [alpine, setAlpine] = useState<AlpineObjective[] | null>(null);
  const climbingCatalogueRequested = useRef(false);
  const spotsRequested = useRef(false);
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedCategory = searchParams.get("category");
  const searchRequested = searchParams.has("search");
  const activeCategory = LAYER_GROUPS.find(
    (category) => category.id === requestedCategory,
  );
  const { units } = useRecord();
  const { location, status, error, locate } = useUserLocation();

  /* A category link from another page is a starting filter, not permanent
     state. Once it is applied, the panel toggles are the source of truth. */
  useEffect(() => {
    if (!activeCategory) return;
    setVisibleGroups(new Set([activeCategory.id]));
    setExpandedGroup(activeCategory.id);
    setHiddenDisciplines(new Set());
    setLayersOpen(true);
  }, [activeCategory]);

  const allSelected =
    visibleGroups.size === LAYER_GROUPS.length && hiddenDisciplines.size === 0;

  const requestSpots = useCallback(() => {
    if (spotsRequested.current) return;
    spotsRequested.current = true;
    setSpotsLoading(true);
    setSpotsError("");
    loadClimbingSpots()
      .then(setSpots)
      .catch(() => {
        setSpots(NO_SPOTS);
        setSpotsError("The climbing area layer could not be loaded.");
      })
      .finally(() => setSpotsLoading(false));
  }, []);

  useEffect(() => {
    if (visibleGroups.has("climbing")) requestSpots();
  }, [requestSpots, visibleGroups]);

  /* Both catalogue layers are one download behind the Climbing group. They
     keep their own points and counts, and never merge into a crag row. */
  const requestClimbingCatalogue = useCallback(() => {
    if (climbingCatalogueRequested.current) return;
    climbingCatalogueRequested.current = true;
    Promise.all([loadFerrataRoutes(), loadAlpineObjectives()])
      .then(([routes, objectives]) => {
        setFerrata(routes);
        setAlpine(objectives);
      })
      .catch(() => {
        setFerrata([]);
        setAlpine([]);
      });
  }, []);

  useEffect(() => {
    if (visibleGroups.has("climbing")) requestClimbingCatalogue();
  }, [requestClimbingCatalogue, visibleGroups]);

  /* The map and every count beside its labels use the same list: only a place
     that owns a map point. A section keeps its page, not a marker or a count. */
  const mapSpots = useMemo(() => mapPointSpots(spots ?? NO_SPOTS), [spots]);

  /* One count per discipline, from the map's own rows and one fold rule. */
  const spotActivityCounts = useMemo(() => areaCounts(mapSpots), [mapSpots]);

  function disciplineTotal(id: string): number | null {
    if (id === "via-ferrata") {
      return ferrata === null ? null : ferrata.length;
    }
    if (id === "alpine-climbing") {
      return alpine === null ? null : alpine.length;
    }
    if (spots === null) return null;
    return spotActivityCounts.get(id as never) ?? 0;
  }

  const visibleSpotDisciplines = useMemo(() => {
    if (!visibleGroups.has("climbing")) return [] as SpotDiscipline[];
    const allVisible = SPOT_DISCIPLINES.every(
      (discipline) => !hiddenDisciplines.has(discipline.id),
    );
    if (allVisible) return null;
    return SPOT_DISCIPLINES.filter(
      (discipline) => !hiddenDisciplines.has(discipline.id),
    ).flatMap((discipline) => ACTIVITY_TO_SPOT_DISCIPLINES[discipline.id] ?? []);
  }, [hiddenDisciplines, visibleGroups]);

  const showSpots =
    visibleGroups.has("climbing") &&
    (visibleSpotDisciplines === null || visibleSpotDisciplines.length > 0);
  const showFerrata =
    visibleGroups.has("climbing") &&
    !hiddenDisciplines.has("via-ferrata") &&
    (ferrata?.length ?? 0) > 0;
  const showAlpine =
    visibleGroups.has("climbing") &&
    !hiddenDisciplines.has("alpine-climbing") &&
    (alpine?.length ?? 0) > 0;

  const mapPeaks = useMemo(
    () =>
      PEAK_RECORDS.filter((peak) => {
        const activity = peakActivityId(peak);
        /* An identity record has no discipline to hide, so only the category
           toggle controls it. A peak activity follows its own discipline. */
        if (activity === null) return true;
        return !hiddenDisciplines.has(activity);
      }),
    [hiddenDisciplines],
  );
  const showPeaks = visibleGroups.has("summits") && mapPeaks.length > 0;

  function clearCategoryParam() {
    if (!searchParams.has("category")) return;
    const next = new URLSearchParams(searchParams);
    next.delete("category");
    setSearchParams(next, { replace: true });
  }

  function toggleGroup(group: LayerGroupId) {
    clearCategoryParam();
    setVisibleGroups((current) => {
      const next = new Set(current);
      if (next.has(group)) {
        next.delete(group);
      } else {
        next.add(group);
      }
      return next;
    });
    if (!visibleGroups.has(group)) {
      setHiddenDisciplines((current) => {
        const next = new Set(current);
        for (const discipline of groupDisciplines(group)) {
          next.delete(discipline.id);
        }
        return next;
      });
    }
  }

  function toggleDiscipline(group: LayerGroupId, discipline: string) {
    clearCategoryParam();
    /* An off category shows every discipline as off. Clicking one should turn
       that discipline on and bring its category back, not hide it. */
    if (!visibleGroups.has(group)) {
      setVisibleGroups((current) => new Set(current).add(group));
      setHiddenDisciplines((current) => {
        const next = new Set(current);
        next.delete(discipline);
        return next;
      });
      return;
    }
    setHiddenDisciplines((current) => {
      const next = new Set(current);
      if (next.has(discipline)) next.delete(discipline);
      else next.add(discipline);
      return next;
    });
  }

  function selectAll() {
    clearCategoryParam();
    setVisibleGroups(new Set(LAYER_GROUPS.map((group) => group.id)));
    setHiddenDisciplines(new Set());
    setExpandedGroup(null);
  }

  function unselectAll() {
    clearCategoryParam();
    setVisibleGroups(new Set());
    setHiddenDisciplines(new Set());
    setExpandedGroup(null);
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

  const spotsBySlug = useMemo(
    () => new Map(mapSpots.map((spot) => [spot.slug, spot])),
    [mapSpots],
  );
  const selectedPeak =
    selected?.kind === "peak" ? getPeakRecord(selected.slug) : undefined;
  const selectedSpot =
    selected?.kind === "spot" ? spotsBySlug.get(selected.slug) : undefined;
  const climbingAreaCount = CATALOGUE_COUNTS.climbing;
  const peakCount = CATALOGUE_COUNTS.peak;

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
      aria-label="Terrane globe, summits and climbing places"
    >
      <Suspense fallback={<div className="globe" aria-hidden="true" />}>
        <Globe
          peaks={mapPeaks}
          spots={mapSpots}
          ferrata={ferrata ?? NO_FERRATA}
          alpine={alpine ?? NO_ALPINE}
          showFerrata={showFerrata}
          showAlpine={showAlpine}
          showPeaks={showPeaks}
          showSpots={showSpots}
          visibleSpotDisciplines={visibleSpotDisciplines}
          focus={focus}
          location={location}
          units={units}
          onSelect={(kind, slug) => {
            setFocus(null);
            setSelected({ kind, slug });
          }}
          /* Only a second click on a marker reaches here, and every kind of
             place opens its own page from its own marker the same way. */
          onOpenPlace={(kind, slug) => {
            const section =
              kind === "peak"
                ? "peaks"
                : kind === "spot"
                  ? "places"
                  : kind === "ferrata"
                    ? "ferrata"
                    : "alpine";
            navigate(`/${section}/${slug}`);
          }}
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
        <button
          type="button"
          className="search-open globe-layers-toggle"
          aria-expanded={layersOpen}
          aria-controls="globe-layers"
          onClick={() => setLayersOpen((current) => !current)}
        >
          <Icon name="layers" size={15} />
          <span className="search-open-label">Layers</span>
          <span className="spot-toggle__count">
            {visibleGroups.size}/{LAYER_GROUPS.length}
          </span>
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
          onLocate={locateArea}
          initialOpen={searchRequested}
          onClose={() => {
            if (!searchRequested) return;
            const next = new URLSearchParams(searchParams);
            next.delete("search");
            setSearchParams(next, { replace: true });
          }}
        />
        <div
          id="globe-layers"
          className={`activity-legend globe-categories${layersOpen ? " is-open" : ""}`}
          role="group"
          aria-label="Map layers"
        >
          <div className="globe-categories__head">
            <div className="globe-categories__heading">
              <span className="eyebrow">Map layers</span>
              <span className="globe-categories__summary">
                {visibleGroups.size}/{LAYER_GROUPS.length} categories
              </span>
            </div>
            <div
              className="globe-categories__actions"
              role="group"
              aria-label="Bulk layer controls"
            >
              <button
                type="button"
                className="globe-categories__action"
                onClick={selectAll}
                disabled={allSelected}
              >
                Select all
              </button>
              <button
                type="button"
                className="globe-categories__action"
                onClick={unselectAll}
                disabled={visibleGroups.size === 0}
              >
                Unselect all
              </button>
            </div>
            <div className="globe-categories__all">
              <span className="activity-legend__all" aria-hidden="true" />
              Mapped outdoor places
              <small>{count(ALL_PLACE_COUNT)}</small>
            </div>
          </div>

          {LAYER_GROUPS.map((group) => {
            const expanded = expandedGroup === group.id;
            const groupVisible = visibleGroups.has(group.id);
            const groupTotal =
              group.id === "climbing"
                ? CATALOGUE_COUNTS.climbing
                : CATALOGUE_COUNTS.peak;
            return (
              <div
                className={`globe-category${groupVisible ? " is-on" : ""}`}
                key={group.id}
              >
                <div className="globe-category__head">
                  <button
                    type="button"
                    className="globe-category__toggle"
                    aria-pressed={groupVisible}
                    onClick={() => toggleGroup(group.id)}
                    title={group.summary}
                  >
                    <span
                      className="globe-category__dot"
                      style={{ background: group.color }}
                      aria-hidden="true"
                    />
                    <span className="globe-category__label">{group.label}</span>
                    <small>{count(groupTotal)} places</small>
                  </button>
                  <button
                    type="button"
                    className="globe-category__expand"
                    aria-expanded={expanded}
                    aria-controls={`globe-group-${group.id}`}
                    aria-label={`${expanded ? "Hide" : "Show"} ${
                      group.label
                    } disciplines`}
                    onClick={() =>
                      setExpandedGroup(expanded ? null : group.id)
                    }
                  >
                    <span aria-hidden="true">⌄</span>
                  </button>
                </div>

                {expanded ? (
                  <div
                    className="globe-category__disciplines"
                    id={`globe-group-${group.id}`}
                  >
                    {groupDisciplines(group.id).map((discipline) => {
                      const disciplineVisible =
                        groupVisible && !hiddenDisciplines.has(discipline.id);
                      const disciplineCount =
                        group.id === "climbing"
                          ? disciplineTotal(discipline.id)
                          : verifiedPeakActivityCount(
                              discipline.id as PeakActivityId,
                            );
                      return (
                        <button
                          type="button"
                          key={discipline.id}
                          className={`globe-category__discipline${
                            disciplineVisible ? " is-on" : ""
                          }`}
                          aria-pressed={disciplineVisible}
                          onClick={() =>
                            toggleDiscipline(group.id, discipline.id)
                          }
                          title={discipline.summary}
                        >
                          <span
                            className="globe-category__subdot"
                            style={{
                              borderColor: group.color,
                              background: disciplineVisible
                                ? group.color
                                : "transparent",
                            }}
                            aria-hidden="true"
                          />
                          <span>{discipline.label}</span>
                          <small>
                            {disciplineCount === null
                              ? "…"
                              : count(disciplineCount)}
                          </small>
                        </button>
                      );
                    })}
                    {group.id === "climbing" ? (
                      <ClimbingMarkerLegend />
                    ) : null}
                    {group.id === "climbing" ? (
                      <p className="globe-category__note">
                        Counts are map points. The Map data only badge marks
                        OpenStreetMap data with no access check.
                      </p>
                    ) : (
                      <p className="globe-category__note">
                        Counts are doability-verified peaks. An identity record
                        has no ascent activity and stays on the globe with the
                        category.
                      </p>
                    )}
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
        {spotsLoading ? (
          <p className="map-data-status" role="status">
            Loading climbing places…
          </p>
        ) : null}
        {spotsError ? (
          <p className="map-data-status map-data-status--error" role="alert">
            {spotsError}{" "}
            <button
              type="button"
              className="location-note__retry"
              onClick={() => {
                spotsRequested.current = false;
                requestSpots();
              }}
            >
              Try again
            </button>
          </p>
        ) : null}
      </div>

      <div
        className="explore-meta"
        aria-label={`${PEAK_RECORDS.length.toLocaleString("en-US")} peaks and ${climbingAreaCount.toLocaleString("en-US")} climbing places`}
      >
        <Link to="/explore?category=summits">
          <strong>{peakCount.toLocaleString("en-US")}</strong> peaks
        </Link>
        <span aria-hidden="true">/</span>
        <Link to="/explore?category=climbing">
          <strong>{climbingAreaCount.toLocaleString("en-US")}</strong> climbing
          places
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
            {peakActivityLabel(peakActivityId(selectedPeak)) || "Summit record"}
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
          </div>
        </aside>
      ) : null}
    </section>
  );
}

/** The disciplines one category can hide, in panel order. */
function groupDisciplines(
  group: LayerGroupId,
): readonly { id: string; label: string; summary: string }[] {
  if (group === "climbing") return CLIMBING_DISCIPLINES;
  return PEAK_ACTIVITY_OPTIONS;
}
