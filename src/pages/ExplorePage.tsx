import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import {
  Link,
  useLocation,
  useNavigate,
  useSearchParams,
} from "react-router-dom";
import Discover from "../components/Discover";
import Icon from "../components/Icon";
import PageMetaTags from "../components/PageMetaTags";
import SaveButton from "../components/SaveButton";
import { fixedPageMeta } from "../lib/siteMeta";
import { CATALOGUE_COUNTS } from "../lib/catalogueCounts";
import {
  areaCounts,
  SPOT_DISCIPLINE_TO_ACTIVITY,
} from "../lib/climbingActivities";
import {
  BIKING_MARKER_COLOR,
  CAVING_MARKER_COLOR,
  CLIMBING_LAYER_COLORS,
  CLIMBING_MARKER_COLOR,
  SURF_MARKER_COLOR,
} from "../lib/spotMarker";
import {
  CAVE_COUNT,
  cavesForActivity,
  type Cave,
  type CaveActivity,
} from "../lib/caving";
import { TRAIL_COUNT } from "../lib/bikingCounts";
import { SURF_BREAK_COUNT } from "../lib/surfing";
import type { AlpineObjective } from "../lib/alpine";
import type { FerrataRoute } from "../lib/ferrata";
import {
  loadClimbingSpots,
  spotDisciplineSummary,
  type ClimbingSpot,
  type SpotDiscipline,
} from "../lib/climbingSpots";
import { formatAccuracy, formatDistance } from "../lib/format";
import { distanceKm } from "../lib/geo";
import {
  clampLayersWidth,
  LAYERS_PANEL_MAX_WIDTH,
  LAYERS_PANEL_MIN_WIDTH,
  readLayersOpen,
  readLayersWidth,
  storeLayersOpen,
  storeLayersWidth,
} from "../lib/mapLayersPanel";
import { useUserLocation } from "../state/LocationContext";
import { useRecord } from "../state/RecordContext";
import { useMapCellSource } from "../state/useMapCellSource";

const Globe = lazy(() => import("../components/MapGlobe"));

type Selection = {
  kind: "spot" | "cave" | "trail" | "area" | "surf";
  slug: string;
} | null;

const NO_FERRATA: readonly FerrataRoute[] = [];
const NO_ALPINE: readonly AlpineObjective[] = [];
const NO_CAVES: readonly Cave[] = [];

type LayerGroupId = "climbing" | "caving" | "biking" | "water";

interface LayerGroup {
  id: LayerGroupId;
  label: string;
  summary: string;
  color: string;
  /** The published number of places this category holds. */
  count: number;
}

/* The four categories the panel lists. Each count is the published number its
   own loader reads, so no figure here is typed by hand. */
const LAYER_GROUPS: readonly LayerGroup[] = [
  {
    id: "climbing",
    label: "Climbing",
    summary: "Crags, bouldering, roped climbing, ice, via ferrata and alpine.",
    color: CLIMBING_MARKER_COLOR,
    count: CATALOGUE_COUNTS.climbing,
  },
  {
    id: "caving",
    label: "Caving",
    summary: "Show caves you can walk alone and caves that open with a guide.",
    color: CAVING_MARKER_COLOR,
    count: CAVE_COUNT,
  },
  {
    id: "biking",
    label: "Biking",
    summary: "Mountain bike trails, drawn as their whole line.",
    color: BIKING_MARKER_COLOR,
    count: TRAIL_COUNT,
  },
  {
    id: "water",
    label: "Water",
    summary: "Surf breaks, drawn as a point at the takeoff.",
    color: SURF_MARKER_COLOR,
    count: SURF_BREAK_COUNT,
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
    summary: "Roped climbs that finish at one anchor.",
  },
  {
    id: "multi-pitch-climbing",
    label: "Multi-Pitch Climbing",
    summary: "Roped climbs with more than one pitch.",
  },
  {
    id: "ice-climbing",
    label: "Ice",
    summary: "Waterfall ice and mixed rock-and-ice climbs.",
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

/* The two caving tabs, each one a layer the globe can hide. Caves keep their
   own colour and their own point, so they never mix with a climbing pin. */
const CAVING_DISCIPLINES: readonly { id: string; label: string; summary: string }[] = [
  {
    id: "show-caves",
    label: "Show Caves",
    summary: "Caves with a self-guided or publicly managed visitor route.",
  },
  {
    id: "guided-caves",
    label: "Guided Caves",
    summary: "Caves that open only with an official guide or operator.",
  },
];

const CAVING_DISCIPLINE_ACTIVITY: Record<string, CaveActivity> = {
  "show-caves": "show-cave",
  "guided-caves": "guided-cave",
};

/* Every place the four categories hold, added up from their published
   counts. `Select all` turns on exactly this set. */
const ALL_PLACE_COUNT = LAYER_GROUPS.reduce(
  (total, group) => total + group.count,
  0,
);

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
        <li>
          <span
            className="climbing-legend__dot"
            style={{ background: CAVING_MARKER_COLOR }}
            aria-hidden="true"
          />
          Caving
        </li>
        <li>
          <span
            className="climbing-legend__dot"
            style={{ background: BIKING_MARKER_COLOR }}
            aria-hidden="true"
          />
          Biking
        </li>
        <li>
          <span
            className="climbing-legend__dot"
            style={{ background: SURF_MARKER_COLOR }}
            aria-hidden="true"
          />
          Water
        </li>
      </ul>
      <p className="climbing-legend__note">
        A place with more than one discipline is one marker in shades.
      </p>
    </div>
  );
}

export default function ExplorePage() {
  const [selected, setSelected] = useState<Selection>(null);
  const [layersOpen, setLayersOpen] = useState(readLayersOpen);
  const [layersWidth, setLayersWidth] = useState(readLayersWidth);
  const [resizingLayers, setResizingLayers] = useState(false);
  const layersDrag = useRef<{
    pointerId: number;
    startX: number;
    startWidth: number;
  } | null>(null);
  /* The whole published catalogue, for the search box only. The map reads its
     points from the cell index instead. */
  const [catalogue, setCatalogue] = useState<ClimbingSpot[] | null>(null);
  const [visibleGroups, setVisibleGroups] = useState<Set<LayerGroupId>>(
    () => new Set<LayerGroupId>(LAYER_GROUPS.map((group) => group.id)),
  );
  const [expandedGroup, setExpandedGroup] = useState<LayerGroupId | null>(null);
  const [hiddenDisciplines, setHiddenDisciplines] = useState<Set<string>>(
    () => new Set(),
  );
  const catalogueRequested = useRef(false);
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedCategory = searchParams.get("category");
  const searchRequested = searchParams.has("search");
  const activeCategory = LAYER_GROUPS.find(
    (category) => category.id === requestedCategory,
  );
  const { units } = useRecord();
  const { location, status, error, locate } = useUserLocation();
  const { pathname } = useLocation();

  /* The chosen width and the open state survive a reload on every screen. */
  useEffect(() => {
    storeLayersOpen(layersOpen);
  }, [layersOpen]);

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

  /* The globe draws the map's points from its own spatial index: one small
     grid file that counts every cell, then the cells the view touches and one
     ring around them. A cell is kept once it arrives, so a zoom in never takes
     a marker off the screen. */
  /* Biking and Water ride the same source: the trails live in the shape cells,
     so a Biking that is switched off asks for none of them. */
  const mapCells = useMapCellSource({ shapes: visibleGroups.has("biking") });
  const mapSpots = mapCells.points.spots;
  /* A layer is still counting until the index has loaded; after that it shows
     the cells already in, so a count is always true for the cells loaded. */
  const ferrata = mapCells.index === null ? null : mapCells.points.ferrata;
  const alpine = mapCells.index === null ? null : mapCells.points.alpine;
  const caves = mapCells.index === null ? null : mapCells.points.caves;

  /* The search box reads every published place, so it is the one reader of the
     whole catalogue. It starts when the box opens, and never before: the map
     draws from its cells, so nothing downloads 3 MB of shards to show a pin. */
  const requestCatalogue = useCallback(() => {
    if (catalogueRequested.current) return;
    catalogueRequested.current = true;
    loadClimbingSpots()
      .then(setCatalogue)
      .catch(() => {
        catalogueRequested.current = false;
      });
  }, []);

  useEffect(() => {
    if (searchRequested) requestCatalogue();
  }, [requestCatalogue, searchRequested]);

  /* One count per discipline, from the map's own rows and one fold rule. */
  const spotActivityCounts = useMemo(() => areaCounts(mapSpots), [mapSpots]);

  /* The two cave tabs count the same records the cave layer draws. */
  const caveList = caves ?? (NO_CAVES as Cave[]);
  const showCaveCount = cavesForActivity(caveList, "show-cave").length;
  const guidedCaveCount = cavesForActivity(caveList, "guided-cave").length;

  /* A tab that is off removes its caves from the layer, so a group number
     counts exactly the caves drawn there. */
  const visibleCaveActivities = useMemo(() => {
    if (!visibleGroups.has("caving")) return [] as CaveActivity[];
    const all = CAVING_DISCIPLINES.every(
      (discipline) => !hiddenDisciplines.has(discipline.id),
    );
    if (all) return null;
    return CAVING_DISCIPLINES.filter(
      (discipline) => !hiddenDisciplines.has(discipline.id),
    ).map((discipline) => CAVING_DISCIPLINE_ACTIVITY[discipline.id]);
  }, [hiddenDisciplines, visibleGroups]);

  const visibleCavePoints = useMemo(() => {
    if (visibleCaveActivities === null) return caveList;
    return caveList.filter((cave) =>
      cave.activities.some((activity) => visibleCaveActivities.includes(activity)),
    );
  }, [caveList, visibleCaveActivities]);

  /* A count is shown once at least one cell has arrived: before that a zero
     would read as "no places here" rather than "not loaded yet". */
  const cellsReady = mapCells.index !== null && mapCells.loaded.size > 0;

  function disciplineTotal(id: string): number | null {
    if (!cellsReady) return null;
    if (id === "via-ferrata") {
      return ferrata === null ? null : ferrata.length;
    }
    if (id === "alpine-climbing") {
      return alpine === null ? null : alpine.length;
    }
    if (id === "show-caves") return caves === null ? null : showCaveCount;
    if (id === "guided-caves") return caves === null ? null : guidedCaveCount;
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
  const showCaves =
    visibleGroups.has("caving") &&
    (visibleCaveActivities === null || visibleCaveActivities.length > 0) &&
    visibleCavePoints.length > 0;
  /* Biking draws the trails as lines; Water draws the surf breaks as points. */
  const showShapes = visibleGroups.has("biking");
  const showSurfBreaks = visibleGroups.has("water");

  /* A cell whose places have not arrived shows its own count, for the layers
     that are on, so the map is never blank while detail loads. A filter that
     would drop some of those places drops the count instead of overstating
     it. */
  const cellCountMarkers = useMemo(() => {
    const climbing = visibleGroups.has("climbing");
    const spotsOn =
      climbing &&
      (visibleSpotDisciplines === null || visibleSpotDisciplines.length > 0);
    const cavingOn =
      visibleGroups.has("caving") &&
      (visibleCaveActivities === null || visibleCaveActivities.length > 0);
    const waterOn = visibleGroups.has("water");
    return mapCells.waiting
      .map((cell) => {
        const spot = spotsOn ? cell.counts.spot : 0;
        const ferrataCount =
          climbing && !hiddenDisciplines.has("via-ferrata")
            ? cell.counts.ferrata
            : 0;
        const alpineCount =
          climbing && !hiddenDisciplines.has("alpine-climbing")
            ? cell.counts.alpine
            : 0;
        const cave = cavingOn ? cell.counts.cave : 0;
        const surf = waterOn ? cell.counts.surf : 0;
        return {
          key: cell.key,
          lon: cell.lon,
          lat: cell.lat,
          count: spot + ferrataCount + alpineCount + cave + surf,
          /* The split, so the count's circle is the same pie a group draws. */
          categories: {
            spot,
            ferrata: ferrataCount,
            alpine: alpineCount,
            cave,
            surf,
          },
        };
      })
      .filter((cell) => cell.count > 0);
  }, [
    hiddenDisciplines,
    mapCells.waiting,
    visibleCaveActivities,
    visibleGroups,
    visibleSpotDisciplines,
  ]);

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

  const spotsBySlug = useMemo(
    () => new Map(mapSpots.map((spot) => [spot.slug, spot])),
    [mapSpots],
  );
  const selectedSpot =
    selected?.kind === "spot" ? spotsBySlug.get(selected.slug) : undefined;
  const selectedCave =
    selected?.kind === "cave"
      ? caveList.find((cave) => cave.slug === selected.slug)
      : undefined;
  /* A trail is a line and an area is an outline: both carry their own name and
     open their own page, and both use the card a pin uses. */
  const selectedShape =
    selected?.kind === "trail" || selected?.kind === "area"
      ? mapCells.points.trails.find((trail) => trail.slug === selected.slug)
      : undefined;
  const selectedSurf =
    selected?.kind === "surf"
      ? mapCells.points.surfBreaks.find((surf) => surf.slug === selected.slug)
      : undefined;
  const climbingAreaCount = CATALOGUE_COUNTS.climbing;

  /* The panel sits at the top right, so a drag to the left makes it wider. */
  function startLayersResize(event: React.PointerEvent<HTMLDivElement>) {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    layersDrag.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startWidth: layersWidth,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
    setResizingLayers(true);
    event.preventDefault();
  }

  function moveLayersResize(event: React.PointerEvent<HTMLDivElement>) {
    const drag = layersDrag.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    setLayersWidth(
      clampLayersWidth(
        drag.startWidth + drag.startX - event.clientX,
        window.innerWidth,
      ),
    );
  }

  function endLayersResize(event: React.PointerEvent<HTMLDivElement>) {
    const drag = layersDrag.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    layersDrag.current = null;
    setResizingLayers(false);
    storeLayersWidth(
      clampLayersWidth(
        drag.startWidth + drag.startX - event.clientX,
        window.innerWidth,
      ),
    );
  }

  function resizeLayersByKey(event: React.KeyboardEvent<HTMLDivElement>) {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    const step = event.shiftKey ? 48 : 16;
    const next = clampLayersWidth(
      layersWidth + (event.key === "ArrowLeft" ? step : -step),
      window.innerWidth,
    );
    setLayersWidth(next);
    storeLayersWidth(next);
  }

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
      aria-label="Terrane globe and climbing places"
    >
      <PageMetaTags
        meta={fixedPageMeta(pathname === "/explore" ? "/explore" : "/")}
      />
      <Suspense fallback={<div className="globe" aria-hidden="true" />}>
        <Globe
          spots={mapSpots}
          trails={mapCells.points.trails}
          areas={mapCells.points.areas}
          surfBreaks={mapCells.points.surfBreaks}
          showShapes={showShapes}
          showSurfBreaks={showSurfBreaks}
          ferrata={ferrata ?? NO_FERRATA}
          alpine={alpine ?? NO_ALPINE}
          caves={visibleCavePoints}
          showFerrata={showFerrata}
          showAlpine={showAlpine}
          showCaves={showCaves}
          showSpots={showSpots}
          visibleSpotDisciplines={visibleSpotDisciplines}
          onView={mapCells.onView}
          cellCounts={cellCountMarkers}
          location={location}
          onSelect={(kind, slug) => {
            /* Only a place with a card reaches here. A via ferrata route and
               an alpine objective have no card, so they never do. */
            if (
              kind !== "spot" &&
              kind !== "cave" &&
              kind !== "trail" &&
              kind !== "area" &&
              kind !== "surf"
            ) {
              return;
            }
            setSelected({ kind, slug });
          }}
          /* Only a second click on a marker reaches here, and every kind of
             place opens its own page from its own marker the same way. */
          onOpenPlace={(kind, slug) => {
            const section =
              kind === "spot"
                ? "places"
                : kind === "ferrata"
                  ? "ferrata"
                  : kind === "cave"
                    ? "caving"
                    : kind === "trail" || kind === "area"
                      ? "cycling"
                      : kind === "surf"
                        ? "water/surfing"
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
          title="For this session only"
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
          spots={catalogue}
          onOpen={requestCatalogue}
          initialOpen={searchRequested}
          onClose={() => {
            if (!searchRequested) return;
            const next = new URLSearchParams(searchParams);
            next.delete("search");
            setSearchParams(next, { replace: true });
          }}
        />
        <div
          className={`globe-categories-frame${layersOpen ? " is-open" : ""}${
            resizingLayers ? " is-resizing" : ""
          }`}
          style={{ "--layers-width": `${layersWidth}px` } as CSSProperties}
        >
          <div
            className="globe-categories__resize"
            role="separator"
            aria-orientation="vertical"
            aria-label="Resize map layers panel"
            aria-valuenow={layersWidth}
            aria-valuemin={LAYERS_PANEL_MIN_WIDTH}
            aria-valuemax={LAYERS_PANEL_MAX_WIDTH}
            tabIndex={0}
            onPointerDown={startLayersResize}
            onPointerMove={moveLayersResize}
            onPointerUp={endLayersResize}
            onPointerCancel={endLayersResize}
            onKeyDown={resizeLayersByKey}
          />
          <div
            id="globe-layers"
            className="activity-legend globe-categories"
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
                      <small>{count(group.count)} places</small>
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
                        const disciplineCount = disciplineTotal(discipline.id);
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
                      {group.id === "climbing" || group.id === "caving" ? (
                        <ClimbingMarkerLegend />
                      ) : (
                        <p className="globe-category__note">
                          {group.summary} The same click rule holds: one click
                          selects, a second opens the page.
                        </p>
                      )}
                      <p className="globe-category__note">
                        Counts are map points. The Map data only badge means
                        OpenStreetMap data with no access check.
                      </p>
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        </div>
        {mapCells.error ? (
          <p className="map-data-status map-data-status--error" role="alert">
            {mapCells.error}{" "}
            <button
              type="button"
              className="location-note__retry"
              onClick={mapCells.retry}
            >
              Try again
            </button>
          </p>
        ) : null}
      </div>

      <div className="explore-meta" aria-label="Published places">
        <Link to="/explore?category=climbing">
          <strong>{climbingAreaCount.toLocaleString("en-US")}</strong> climbing
          places
        </Link>
        <Link to="/explore?category=caving">
          <strong>{CAVE_COUNT}</strong> caves
        </Link>
      </div>

      {selectedShape ? (
        <aside
          className="globe-preview"
          aria-label={`${selectedShape.name} preview`}
        >
          <button
            type="button"
            className="globe-preview__close"
            onClick={() => setSelected(null)}
            aria-label="Close trail preview"
          >
            ×
          </button>
          <p className="eyebrow">
            {selectedShape.kind === "trail" ? "Biking trail" : "Riding area"}
            {selectedShape.region ? ` · ${selectedShape.region}` : ""}
          </p>
          <h2>{selectedShape.name}</h2>
          <p className="globe-preview__meta">
            {[
              selectedShape.kind === "trail" ? "Trail" : "Riding area",
              selectedShape.kind === "trail" && selectedShape.lengthKm > 0
                ? `${selectedShape.lengthKm.toFixed(1)} km`
                : "",
              selectedShape.kind === "trail"
                ? "Drawn from its whole line"
                : "Outline from its boundary",
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
          <div className="globe-preview__actions">
            <Link to={`/cycling/${selectedShape.slug}`} className="button">
              View trail
            </Link>
          </div>
        </aside>
      ) : null}

      {selectedSurf ? (
        <aside
          className="globe-preview"
          aria-label={`${selectedSurf.name} preview`}
        >
          <button
            type="button"
            className="globe-preview__close"
            onClick={() => setSelected(null)}
            aria-label="Close surf break preview"
          >
            ×
          </button>
          <p className="eyebrow">
            Surf break
            {selectedSurf.country ? ` · ${selectedSurf.country}` : ""}
          </p>
          <h2>{selectedSurf.name}</h2>
          <p className="globe-preview__meta">
            {[selectedSurf.region, selectedSurf.breakType]
              .filter(Boolean)
              .join(" · ")}
          </p>
          <div className="globe-preview__actions">
            <Link to={`/water/surfing/${selectedSurf.slug}`} className="button">
              View break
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
          <p className="eyebrow">
            {selectedCave.activities.includes("show-cave") ?
              selectedCave.activities.includes("guided-cave")
                ? "Show and guided cave"
                : "Show cave"
              : "Guided cave"}{" "}
            · {selectedCave.country}
          </p>
          <h2>{selectedCave.name}</h2>
          <p className="globe-preview__meta">
            {[
              selectedCave.region,
              selectedCave.operator,
              selectedCave.coordinates
                ? awayFrom(selectedCave.coordinates.lat, selectedCave.coordinates.lon)
                : "",
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
          <div className="globe-preview__actions">
            <Link to={`/caving/${selectedCave.slug}`} className="button">
              View cave
            </Link>
            <SaveButton
              variant="quiet"
              target={{
                kind: "cave",
                slug: selectedCave.slug,
                name: selectedCave.name,
              }}
            />
          </div>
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
            <SaveButton
              variant="quiet"
              target={{
                kind: "spot",
                slug: selectedSpot.slug,
                name: selectedSpot.name,
              }}
            />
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
  if (group === "caving") return CAVING_DISCIPLINES;
  return [];
}
