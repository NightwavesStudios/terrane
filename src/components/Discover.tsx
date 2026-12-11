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
import { CATALOGUE_COUNTS } from "../lib/catalogueCounts";
import {
  rankSpotsByEvidence,
  SPOT_KIND_LABELS,
  spotDisciplineSummary,
  type ClimbingSpot,
} from "../lib/climbingSpots";
import { formatDistance } from "../lib/format";
import { distanceKm } from "../lib/geo";
import {
  nearestMatching,
  spotPoint,
  type Nearby,
} from "../lib/nearby";
import { useUserLocation } from "../state/LocationContext";
import { useRecord } from "../state/RecordContext";
import Icon from "./Icon";

function matchingSpots(
  term: string,
  spots: ClimbingSpot[] | null,
  limit = 8,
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

export default function Discover({
  spots = null,
  initialOpen = false,
  onClose,
}: {
  spots?: ClimbingSpot[] | null;
  initialOpen?: boolean;
  onClose?: () => void;
}) {
  const [open, setOpen] = useState(initialOpen);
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
  const spotResults = useMemo(() => {
    const query = deferredTerm.trim().toLowerCase();
    if (!query || spots === null) return [] as ClimbingSpot[];
    if (nearActive && location) {
      return nearestMatching(
        location,
        spots,
        (spot) => spot.searchText.includes(query),
        spotPoint,
        8,
      ).map((entry) => entry.item);
    }
    return matchingSpots(deferredTerm, spots);
  }, [deferredTerm, spots, nearActive, location]);
  const nearbySpots = useMemo(() => {
    if (!nearActive || !location || !spots) return [] as Nearby<ClimbingSpot>[];
    return nearestMatching(location, spots, () => true, spotPoint, 6);
  }, [nearActive, location, spots]);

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

  function goToSpot(spot: ClimbingSpot) {
    setOpen(false);
    navigate(`/places/${spot.slug}`);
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
    const spot = spotResults[0] ?? matchingSpots(term, spots)[0];
    if (spot) {
      goToSpot(spot);
      return;
    }
    setMessage(
      term.trim()
        ? spots === null
          ? "The climbing area index is still loading. Try again in a moment."
          : `No climbing place matches “${term.trim()}”. Try a name, country or region.`
        : "Search by climbing place, country or region.",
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
        title="Search climbing places (⌘K)"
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
                  placeholder="Search a climbing place or region"
                  aria-label="Search climbing places"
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
                    ? "Sort climbing places by distance from you"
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
                      : "Turn on location for nearby climbing places"}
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
                </>
              ) : null}

              {term.trim() &&
              spots !== null &&
              !spotResults.length &&
              !message ? (
                <p className="discover-empty">
                  No indexed climbing place matches that search.
                </p>
              ) : null}

              {term.trim() && !spotResults.length && !message && spots === null ? (
                <p className="discover-empty">
                  Loading the climbing area index…
                </p>
              ) : null}

              {spotResults.length ? (
                <>
                  <p className="discover-kicker">Climbing places</p>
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
                        : `${CATALOGUE_COUNTS.climbing.toLocaleString("en-US")} places`}
                    </small>
                    <Icon name="arrow" size={15} />
                  </Link>
                </div>
              ) : null}
            </div>

            <div className="discover-foot">
              <span>
                {CATALOGUE_COUNTS.climbing.toLocaleString("en-US")} climbing
                places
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
