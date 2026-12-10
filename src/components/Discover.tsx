import {
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  LISTS,
  PEAKS,
  PEAK_RECORDS,
  peakContextLabel,
  peakListLabel,
} from "../data/catalogue";
import {
  activityLabel,
  activitySearchEntryText,
  loadActivitySearch,
  normalizeSearchText,
} from "../data/activityPlaces";
import {
  CATALOGUE_COUNTS,
  CATALOGUE_GROUPS,
  catalogueGroupTabCount,
} from "../lib/catalogueCounts";
import type { ActivitySearchEntry } from "../types/activity";
import { ascentStyleLabel } from "../lib/ascent";
import type { CaveSystem } from "../lib/caves";
import {
  rankSpotsByEvidence,
  SPOT_KIND_LABELS,
  spotDisciplineSummary,
  type ClimbingSpot,
} from "../lib/climbingSpots";
import { formatDistance, formatElevation } from "../lib/format";
import { distanceKm } from "../lib/geo";
import {
  cavePoint,
  nearestMatching,
  peakPoint,
  sortByDistance,
  spotPoint,
  type Nearby,
} from "../lib/nearby";
import {
  PEAK_AREAS,
  matchingPeakAreas,
  type PeakArea,
} from "../lib/peakAreas";
import { useUserLocation } from "../state/LocationContext";
import { useRecord } from "../state/RecordContext";
import type { Peak } from "../types/geography";
import Icon from "./Icon";

/** Region and search terms per list, so a peak only matches its own lists. */
const LIST_TERMS = new Map(
  LISTS.map((list) => [
    list.id,
    [list.region, ...(list.searchTerms ?? [])].filter(Boolean),
  ]),
);
function matchingSpots(
  term: string,
  spots: ClimbingSpot[] | null,
  limit = 6,
): ClimbingSpot[] {
  const query = term.trim().toLowerCase();
  if (!query || !spots) return [];
  const matches: ClimbingSpot[] = [];
  for (const spot of spots) {
    if (!spot.searchText.includes(query)) continue;
    matches.push(spot);
  }
  /* A verified match ranks above an OSM-only match; name order still decides
     inside each group. A search away from the user's location has no better
     relevance signal than the text match itself. */
  return rankSpotsByEvidence(matches).slice(0, limit);
}

function matchingCaves(
  term: string,
  caves: CaveSystem[] | null,
  limit = 6,
): CaveSystem[] {
  const query = term.trim().toLowerCase();
  if (!query || !caves) return [];
  const matches: CaveSystem[] = [];
  for (const cave of caves) {
    if (!cave.searchText.includes(query)) continue;
    matches.push(cave);
    if (matches.length === limit) break;
  }
  return matches;
}

function matchingActivities(
  term: string,
  places: ActivitySearchEntry[] | null,
  limit = 6,
): ActivitySearchEntry[] {
  const query = normalizeSearchText(term);
  if (!query || !places) return [];
  return places
    .filter((place) => activitySearchEntryText(place).includes(query))
    .sort((left, right) => {
      const leftName = normalizeSearchText(left.n);
      const rightName = normalizeSearchText(right.n);
      const rank = (name: string) =>
        name === query ? 0 : name.startsWith(query) ? 1 : 2;
      return rank(leftName) - rank(rightName) || right.k - left.k || left.n.localeCompare(right.n);
    })
    .slice(0, limit);
}

function matchingPeaks(term: string): Peak[] {
  const query = term.trim().toLowerCase();
  if (!query) return [];
  return PEAK_RECORDS.filter((peak) => {
    const listTerms = (peak.listIds ?? []).flatMap(
      (id) => LIST_TERMS.get(id) ?? [],
    );
    return [
      peak.name,
      peak.range,
      peak.location,
      peakListLabel(peak),
      ascentStyleLabel(peak.ascent),
      ...listTerms,
    ]
      .filter(Boolean)
      .some((value) => value!.toLowerCase().includes(query));
  });
}

const featured = PEAKS.slice(0, 8);

export default function Discover({
  spots = null,
  caves = null,
  onRequestCaves,
  onLocate,
  initialOpen = false,
  onClose,
}: {
  spots?: ClimbingSpot[] | null;
  caves?: CaveSystem[] | null;
  onRequestCaves?: () => void;
  onLocate?: (area: PeakArea) => void;
  initialOpen?: boolean;
  onClose?: () => void;
}) {
  const [open, setOpen] = useState(initialOpen);
  const [activityIndex, setActivityIndex] = useState<ActivitySearchEntry[] | null>(null);
  const [activityError, setActivityError] = useState("");
  const [nearMe, setNearMe] = useState(true);
  const [term, setTerm] = useState("");
  const [message, setMessage] = useState("");
  const triggerRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLElement>(null);
  const field = useRef<HTMLInputElement>(null);
  const navigate = useNavigate();
  const { units } = useRecord();
  const { location, status, locate } = useUserLocation();
  const deferredTerm = useDeferredValue(term);
  const nearActive = location !== null && nearMe;
  const peakMatches = useMemo(
    () => matchingPeaks(deferredTerm),
    [deferredTerm],
  );
  const results = useMemo(
    () =>
      (nearActive && location
        ? sortByDistance(location, peakMatches, peakPoint)
        : peakMatches
      ).slice(0, 8),
    [nearActive, location, peakMatches],
  );
  const spotResults = useMemo(() => {
    const query = deferredTerm.trim().toLowerCase();
    if (!query || spots === null) return [] as ClimbingSpot[];
    if (nearActive && location) {
      return nearestMatching(
        location,
        spots,
        (spot) => spot.searchText.includes(query),
        spotPoint,
        6,
      ).map((entry) => entry.item);
    }
    return matchingSpots(deferredTerm, spots);
  }, [deferredTerm, spots, nearActive, location]);
  const caveResults = useMemo(() => {
    const query = deferredTerm.trim().toLowerCase();
    if (!query || caves === null) return [] as CaveSystem[];
    if (nearActive && location) {
      return nearestMatching(
        location,
        caves,
        (cave) => cave.searchText.includes(query),
        cavePoint,
        6,
      ).map((entry) => entry.item);
    }
    return matchingCaves(deferredTerm, caves);
  }, [deferredTerm, caves, nearActive, location]);
  const areaResults = useMemo(() => {
    const found = matchingPeakAreas(
      deferredTerm,
      nearActive ? Infinity : 4,
    );
    const ordered =
      nearActive && location
        ? sortByDistance(location, found, (area) => ({
            lat: area.center[1],
            lon: area.center[0],
          }))
        : found;
    return ordered.slice(0, 4);
  }, [deferredTerm, nearActive, location]);
  const activityResults = useMemo(() => {
    const matches = matchingActivities(deferredTerm, activityIndex);
    if (!nearActive || !location) return matches;
    return nearestMatching(
      location,
      matches,
      () => true,
      (place) => ({ lat: place.lat, lon: place.lon }),
      matches.length,
    ).map((entry) => entry.item);
  }, [deferredTerm, activityIndex, nearActive, location]);
  const nearbySpots = useMemo(() => {
    if (!nearActive || !location || !spots) return [] as Nearby<ClimbingSpot>[];
    return nearestMatching(location, spots, () => true, spotPoint, 6);
  }, [nearActive, location, spots]);
  const nearbyPeaks = useMemo(() => {
    if (!nearActive || !location) return [] as Nearby<Peak>[];
    return nearestMatching(location, PEAKS, () => true, peakPoint, 3);
  }, [nearActive, location]);

  function awayLabel(
    lat: number | null | undefined,
    lon: number | null | undefined,
  ): string {
    if (
      !location ||
      typeof lat !== "number" ||
      typeof lon !== "number"
    ) {
      return "";
    }
    return ` · ${formatDistance(
      distanceKm(location.lat, location.lon, lat, lon),
      units,
    )} away`;
  }

  useEffect(() => {
    if (!open || caves !== null || !term.trim()) return;
    onRequestCaves?.();
  }, [open, caves, term, onRequestCaves]);

  useEffect(() => {
    if (!open || activityIndex !== null) return;
    let cancelled = false;
    loadActivitySearch()
      .then((places) => {
        if (!cancelled) {
          setActivityIndex(places);
          setActivityError("");
        }
      })
      .catch(() => {
        if (!cancelled) setActivityError("The activity place index could not load.");
      });
    return () => {
      cancelled = true;
    };
  }, [open, activityIndex]);

  useEffect(() => {
    if (initialOpen) setOpen(true);
  }, [initialOpen]);

  useEffect(() => {
    if (!open) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    field.current?.focus();

    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        close();
      }
    }

    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const typing =
        event.target instanceof HTMLElement &&
        /^(input|textarea|select)$/i.test(event.target.tagName);
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setOpen((current) => !current);
      } else if (event.key === "/" && !typing) {
        event.preventDefault();
        setOpen(true);
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  function close() {
    setOpen(false);
    setMessage("");
    onClose?.();
    window.setTimeout(() => triggerRef.current?.focus(), 0);
  }

  function goToPeak(peak: Peak) {
    setOpen(false);
    navigate(`/peaks/${peak.slug}`);
  }

  function goToSpot(spot: ClimbingSpot) {
    setOpen(false);
    navigate(`/places/${spot.slug}`);
  }

  function goToCave(cave: CaveSystem) {
    setOpen(false);
    navigate(`/caves/${cave.slug}`);
  }

  function goToActivity(place: ActivitySearchEntry) {
    setOpen(false);
    navigate(`/activities/${place.s}`);
  }

  function locateArea(area: PeakArea) {
    setOpen(false);
    onLocate?.(area);
  }

  function trapFocus(event: ReactKeyboardEvent<HTMLElement>) {
    if (event.key !== "Tab" || !dialogRef.current) return;
    const focusable = Array.from(
      dialogRef.current.querySelectorAll<HTMLElement>(
        'button:not([disabled]), a[href], input:not([disabled])',
      ),
    );
    if (!focusable.length) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (results[0]) {
      goToPeak(results[0]);
      return;
    }
    const spot = matchingSpots(term, spots)[0];
    if (spot) {
      goToSpot(spot);
      return;
    }
    const cave = matchingCaves(term, caves)[0];
    if (cave) {
      goToCave(cave);
      return;
    }
    const activity = matchingActivities(term, activityIndex)[0];
    if (activity) {
      goToActivity(activity);
      return;
    }
    const area = matchingPeakAreas(term)[0];
    if (area) {
      setOpen(false);
      navigate(`/areas/${area.slug}`);
      return;
    }
    setMessage(
      term.trim()
        ? spots === null
          ? "The climbing area index is still loading. Try again in a moment."
          : caves === null
            ? "The cave index is still loading. Try again in a moment."
            : activityIndex === null
              ? "The activity place index is still loading. Try again in a moment."
              : `No summit, climbing area, cave, activity place or range matches “${term.trim()}”. Try a name, activity, country or list.`
        : "Search by summit, climbing area, cave, activity place, range or list.",
    );
  }

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        className="search-open discover-open"
        onClick={() => setOpen((current) => !current)}
        aria-label={open ? "Close search" : "Search Terrane"}
        aria-expanded={open}
        aria-haspopup="dialog"
        title="Search all places and lists (⌘K)"
      >
        <Icon name="search" size={16} />
        <span className="search-open-label">Search</span>
        <kbd>⌘K</kbd>
      </button>

      {open ? (
        <div
          className="discover-layer"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) close();
          }}
        >
          <section
            ref={dialogRef}
            className="discover"
            role="dialog"
            aria-modal="true"
            aria-labelledby="discover-title"
            onKeyDown={trapFocus}
          >
            <div className="discover-head">
              <span className="discover-title" id="discover-title">
                Search Terrane
              </span>
              <button
                type="button"
                className="discover-close"
                onClick={close}
                aria-label="Close search"
              >
                ×
              </button>
            </div>

            <form className="discover-search" onSubmit={submit} role="search">
              <div className="discover-search__field">
                <Icon name="search" size={18} />
                <input
                  ref={field}
                  value={term}
                  onChange={(event) => {
                    setTerm(event.target.value);
                    setMessage("");
                  }}
                  placeholder="Search a summit, climbing area, cave, activity, range or list"
                  aria-label="Search summits, climbing areas, caves, activity places, ranges and lists"
                  spellCheck={false}
                  autoComplete="off"
                />
                {term ? (
                  <button
                    type="button"
                    className="discover-clear"
                    onClick={() => {
                      setTerm("");
                      setMessage("");
                      field.current?.focus();
                    }}
                    aria-label="Clear search"
                  >
                    ×
                  </button>
                ) : null}
              </div>
            </form>

            <div className="discover-near">
              <button
                type="button"
                className="discover-near__toggle"
                aria-pressed={nearActive}
                onClick={() => {
                  if (!location) {
                    locate();
                    return;
                  }
                  setNearMe((current) => !current);
                }}
                disabled={status === "locating"}
                title={
                  location
                    ? "Sort climbing areas, summits and caves by distance from you"
                    : "Use this browser's location for this session only"
                }
              >
                <Icon name="compass" size={14} />
                Near me
              </button>
              <span className="discover-near__note">
                {location
                  ? nearMe
                    ? "Nearest first"
                    : "Tap to sort by distance"
                  : status === "locating"
                    ? "Finding you…"
                    : status === "denied" ||
                        status === "unavailable" ||
                        status === "error"
                      ? "Location is unavailable"
                      : "Turn on location for nearby climbing areas"}
              </span>
            </div>

            <div className="discover-body" aria-live="polite">
              {message ? <p className="discover-empty">{message}</p> : null}

              {!term.trim() && nearActive ? (
                <>
                  <p className="discover-kicker">Near you</p>
                  {nearbySpots.length ? (
                    <div className="discover-results">
                      {nearbySpots.map(({ item: spot, km }) => (
                        <button
                          type="button"
                          key={spot.key}
                          className="discover-result"
                          onClick={() => goToSpot(spot)}
                        >
                          <span>
                            <strong>{spot.name}</strong>
                            <small>
                              {SPOT_KIND_LABELS[spot.kind]} ·{" "}
                              {spotDisciplineSummary(spot, 2) ||
                                "Style not recorded"}{" "}
                              · {spot.country} · {formatDistance(km, units)}{" "}
                              away
                            </small>
                          </span>
                          <Icon name="arrow" size={16} />
                        </button>
                      ))}
                    </div>
                  ) : (
                    <p className="discover-empty">
                      {spots === null
                        ? "Loading the climbing area index…"
                        : "No mapped climbing area has usable coordinates nearby."}
                    </p>
                  )}
                  <p className="discover-kicker">Closest summits</p>
                  <div className="discover-results">
                    {nearbyPeaks.map(({ item: peak, km }) => (
                      <button
                        type="button"
                        key={peak.slug}
                        className="discover-result"
                        onClick={() => goToPeak(peak)}
                      >
                        <span>
                          <strong>{peak.name}</strong>
                          <small>
                            {[ascentStyleLabel(peak.ascent), peakContextLabel(peak)]
                              .filter(Boolean)
                              .join(" · ")}{" "}
                            ·{" "}
                            {formatElevation(
                              peak.elevationM,
                              units,
                              peak.elevationFt,
                            )}{" "}
                            · {formatDistance(km, units)} away
                          </small>
                        </span>
                        <Icon name="arrow" size={16} />
                      </button>
                    ))}
                  </div>
                </>
              ) : null}

              {!term.trim() ? (
                <>
                  <p className="discover-kicker">Go straight to a list</p>
                  <div className="discover-lists">
                    {LISTS.map((list) => {
                      const routes = list.subject === "route";
                      const members = routes
                        ? list.objectives.length
                        : list.peaks.length;
                      return (
                        <Link
                          key={list.id}
                          to={`/lists/${list.slug}`}
                          className="discover-list"
                          onClick={() => setOpen(false)}
                        >
                          <span>{list.title}</span>
                          <small>
                            {routes
                              ? `${members} routes`
                              : `${members} published ${
                                  members === 1 ? "peak" : "peaks"
                                }`}
                          </small>
                          <Icon name="arrow" size={15} />
                        </Link>
                      );
                    })}
                  </div>
                  {nearActive ? null : (
                    <p className="discover-kicker">A few high places</p>
                  )}
                </>
              ) : null}

              {term.trim() &&
              spots !== null &&
              caves !== null &&
              activityIndex !== null &&
              !results.length &&
              !spotResults.length &&
              !caveResults.length &&
              !activityResults.length &&
              !areaResults.length &&
              !message ? (
                <p className="discover-empty">
                  No indexed summit, climbing area, cave, activity place or range
                  matches that search.
                </p>
              ) : null}

              {activityError ? (
                <p className="discover-empty">{activityError}</p>
              ) : null}

              {term.trim() &&
              !results.length &&
              !spotResults.length &&
              !caveResults.length &&
              !activityResults.length &&
              !areaResults.length &&
              !message &&
              (spots === null || caves === null || activityIndex === null) ? (
                <p className="discover-empty">
                  {spots === null
                    ? "Loading the climbing area index…"
                    : caves === null
                      ? "Loading the cave index…"
                      : "Loading activity places…"}
                </p>
              ) : null}

              {results.length ? (
                <>
                  <p className="discover-kicker">Summits</p>
                  <div className="discover-results">
                    {results.map((peak) => (
                      <button
                        type="button"
                        key={peak.slug}
                        className="discover-result"
                        onClick={() => goToPeak(peak)}
                      >
                        <span>
                          <strong>{peak.name}</strong>
                          <small>
                            {[
                              ascentStyleLabel(peak.ascent),
                              peakContextLabel(peak),
                              peak.range,
                            ]
                              .filter(Boolean)
                              .join(" · ")}{" "}
                            ·{" "}
                            {formatElevation(peak.elevationM, units, peak.elevationFt)}
                            {awayLabel(peak.lat, peak.lon)}
                          </small>
                        </span>
                        <Icon name="arrow" size={16} />
                      </button>
                    ))}
                  </div>
                </>
              ) : !term.trim() && !nearActive ? (
                <div className="discover-results">
                  {featured.map((peak) => (
                    <button
                      type="button"
                      key={peak.slug}
                      className="discover-result"
                      onClick={() => goToPeak(peak)}
                    >
                      <span>
                        <strong>{peak.name}</strong>
                        <small>
                          {[
                            ascentStyleLabel(peak.ascent),
                            peakContextLabel(peak),
                          ]
                            .filter(Boolean)
                            .join(" · ")}{" "}
                          ·{" "}
                          {formatElevation(peak.elevationM, units, peak.elevationFt)}
                        </small>
                      </span>
                      <Icon name="arrow" size={16} />
                    </button>
                  ))}
                </div>
              ) : null}

              {activityResults.length ? (
                <>
                  <p className="discover-kicker">Activity places</p>
                  <div className="discover-results">
                    {activityResults.map((place) => (
                      <button
                        type="button"
                        key={place.s}
                        className="discover-result"
                        onClick={() => goToActivity(place)}
                      >
                        <span>
                          <strong>{place.n}</strong>
                          <small>
                            {place.a.map(activityLabel).join(" · ")} · {place.c}
                            {place.r ? ` · ${place.r}` : ""}
                            {awayLabel(place.lat, place.lon)}
                          </small>
                        </span>
                        <Icon name="arrow" size={16} />
                      </button>
                    ))}
                  </div>
                </>
              ) : null}

              {areaResults.length ? (
                <>
                  <p className="discover-kicker">Mountain ranges</p>
                  <div className="discover-results">
                    {areaResults.map((area) => (
                      <div
                        key={area.name}
                        className="discover-result discover-result--area"
                      >
                        <Link
                          to={`/areas/${area.slug}`}
                          className="discover-result__main"
                          onClick={() => setOpen(false)}
                        >
                          <span>
                            <strong>{area.name}</strong>
                            <small>{area.count} peaks · mountain range</small>
                          </span>
                          <Icon name="arrow" size={16} />
                        </Link>
                        <button
                          type="button"
                          className="discover-result__globe"
                          onClick={() => locateArea(area)}
                          aria-label={`Show ${area.name} on the globe`}
                          title="Show on the globe"
                        >
                          <Icon name="compass" size={16} />
                        </button>
                      </div>
                    ))}
                  </div>
                </>
              ) : null}

              {spotResults.length ? (
                <>
                  <p className="discover-kicker">Climbing areas</p>
                  <div className="discover-results">
                    {spotResults.map((spot) => (
                      <button
                        type="button"
                        key={spot.key}
                        className="discover-result"
                        onClick={() => goToSpot(spot)}
                      >
                        <span>
                          <strong>{spot.name}</strong>
                          <small>
                            {SPOT_KIND_LABELS[spot.kind]} ·{" "}
                            {spotDisciplineSummary(spot, 2) ||
                              "Style not recorded"}{" "}
                            · {spot.country}
                            {spot.region ? ` · ${spot.region}` : ""}
                            {spot.coordinateQuality === "mapped"
                              ? awayLabel(spot.lat, spot.lon)
                              : ""}
                          </small>
                        </span>
                        <Icon name="arrow" size={16} />
                      </button>
                    ))}
                  </div>
                </>
              ) : null}

              {caveResults.length ? (
                <>
                  <p className="discover-kicker">Caves</p>
                  <div className="discover-results">
                    {caveResults.map((cave) => (
                      <button
                        type="button"
                        key={cave.key}
                        className="discover-result"
                        onClick={() => goToCave(cave)}
                      >
                        <span>
                          <strong>{cave.name}</strong>
                          <small>
                            Cave · {cave.country} ·{" "}
                            {cave.entrances.length === 1
                              ? "1 entrance"
                              : `${cave.entrances.length} entrances`}
                            {cave.elevationM !== null
                              ? ` · ${formatElevation(cave.elevationM, units)}`
                              : ""}
                            {awayLabel(cave.lat, cave.lon)}
                          </small>
                        </span>
                        <Icon name="arrow" size={16} />
                      </button>
                    ))}
                  </div>
                </>
              ) : null}

              {!term.trim() ? (
                <div className="discover-lists">
                  <Link
                    to="/climbing"
                    className="discover-list"
                    onClick={() => setOpen(false)}
                  >
                    <span>All climbing places</span>
                    <small>
                      {spots === null
                        ? "Loading the index"
                        : `${spots.length.toLocaleString("en-US")} locations`}
                    </small>
                    <Icon name="arrow" size={15} />
                  </Link>
                  <Link
                    to="/caves"
                    className="discover-list"
                    onClick={() => setOpen(false)}
                  >
                    <span>All caves</span>
                    <small>
                      {caves === null
                        ? "Loading the index"
                        : `${caves.length.toLocaleString("en-US")} caves`}
                    </small>
                    <Icon name="arrow" size={15} />
                  </Link>
                  <Link
                    to="/summits"
                    className="discover-list"
                    onClick={() => setOpen(false)}
                  >
                    <span>Peaks</span>
                    <small>
                      {CATALOGUE_COUNTS.peak.toLocaleString("en-US")} peak
                      records
                    </small>
                    <Icon name="arrow" size={15} />
                  </Link>
                  {CATALOGUE_GROUPS.map((group) => (
                    <Link
                      key={group.id}
                      to={`/activities/${group.id}`}
                      className="discover-list"
                      onClick={() => setOpen(false)}
                    >
                      <span>{group.label}</span>
                      <small>
                        {catalogueGroupTabCount(group.id).toLocaleString("en-US")}{" "}
                        places
                      </small>
                      <Icon name="arrow" size={15} />
                    </Link>
                  ))}
                </div>
              ) : null}
            </div>

            <div className="discover-foot">
              <span>
                {PEAK_RECORDS.length.toLocaleString("en-US")} peaks ·{" "}
                {spots === null
                  ? "loading spots"
                  : `${spots.length.toLocaleString("en-US")} spots`}{" "}
                ·{" "}
                {caves === null
                  ? "loading caves"
                  : `${caves.length.toLocaleString("en-US")} caves`}{" "}
                ·{" "}
                {activityIndex === null
                  ? "loading activity places"
                  : `${activityIndex.length.toLocaleString("en-US")} activity places`}{" "}
                · {PEAK_AREAS.length} areas ·{" "}
                {LISTS.filter((list) => list.subject === "peak").length} peak
                lists
              </span>
              <span className="discover-keys">
                <kbd>esc</kbd> close
              </span>
            </div>
          </section>
        </div>
      ) : null}
    </>
  );
}
