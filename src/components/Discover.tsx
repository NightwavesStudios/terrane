import {
  useDeferredValue,
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import { Link, useNavigate } from "react-router-dom";
import { LISTS, PEAKS, peakListLabel } from "../data/catalogue";
import type { ClimbingSpot } from "../lib/climbingSpots";
import { formatElevation } from "../lib/format";
import { useRecord } from "../state/RecordContext";
import type { Peak } from "../types/geography";
import Icon from "./Icon";

const listSearchTerms = [
  ...new Set(LISTS.flatMap((list) => [list.region, ...(list.searchTerms ?? [])]).filter(Boolean)),
];

const SPOT_KIND_LABELS = {
  area: "Area",
  crag: "Crag",
  boulder_area: "Bouldering area",
} as const;

function matchingSpots(
  term: string,
  spots: ClimbingSpot[] | null,
): ClimbingSpot[] {
  const query = term.trim().toLowerCase();
  if (!query || !spots) return [];
  const matches: ClimbingSpot[] = [];
  for (const spot of spots) {
    if (!spot.searchText.includes(query)) continue;
    matches.push(spot);
    if (matches.length === 6) break;
  }
  return matches;
}

function matchingPeaks(term: string): Peak[] {
  const query = term.trim().toLowerCase();
  if (!query) return [];
  return PEAKS.filter((peak) =>
    [peak.name, peak.range, peakListLabel(peak), ...listSearchTerms]
      .filter(Boolean)
      .some((value) => value!.toLowerCase().includes(query)),
  ).slice(0, 8);
}

const featured = [
  ...new Map(
    LISTS.map((list) => list.peaks[0])
      .filter(Boolean)
      .map((peak) => [peak.slug, peak]),
  ).values(),
];

export default function Discover({
  spots = null,
}: {
  spots?: ClimbingSpot[] | null;
}) {
  const [open, setOpen] = useState(false);
  const [term, setTerm] = useState("");
  const [message, setMessage] = useState("");
  const triggerRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLElement>(null);
  const field = useRef<HTMLInputElement>(null);
  const navigate = useNavigate();
  const { units } = useRecord();
  const deferredTerm = useDeferredValue(term);
  const results = matchingPeaks(term);
  const spotResults = matchingSpots(deferredTerm, spots);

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
    setMessage(
      term.trim()
        ? spots === null
          ? "The climbing spot index is still loading. Try again in a moment."
          : `No peak or climbing spot matches “${term.trim()}”. Try a name, range or list.`
        : "Search by peak, climbing spot, range or list.",
    );
  }

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        className="search-open discover-open"
        onClick={() => setOpen((current) => !current)}
        aria-label={open ? "Close Discover" : "Open Discover"}
        aria-expanded={open}
        aria-haspopup="dialog"
      >
        <Icon name="search" size={16} />
        <span className="search-open-label">Discover</span>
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
                Discover
              </span>
              <button
                type="button"
                className="discover-close"
                onClick={close}
                aria-label="Close Discover"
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
                  placeholder="Search a peak, spot, range or list"
                  aria-label="Search peaks, climbing spots, ranges and lists"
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

            <div className="discover-body" aria-live="polite">
              {message ? <p className="discover-empty">{message}</p> : null}

              {!term.trim() ? (
                <>
                  <p className="discover-kicker">Go straight to a list</p>
                  <div className="discover-lists">
                    {LISTS.map((list) => (
                      <Link
                        key={list.id}
                        to={`/lists/${list.slug}`}
                        className="discover-list"
                        onClick={() => setOpen(false)}
                      >
                        <span>{list.title}</span>
                        <small>{list.peaks.length} peaks</small>
                        <Icon name="arrow" size={15} />
                      </Link>
                    ))}
                  </div>
                  <p className="discover-kicker">A few high places</p>
                </>
              ) : null}

              {term.trim() &&
              spots !== null &&
              !results.length &&
              !spotResults.length &&
              !message ? (
                <p className="discover-empty">
                  No indexed peak or climbing spot matches that search.
                </p>
              ) : null}

              {term.trim() && spots === null && !results.length && !message ? (
                <p className="discover-empty">
                  Loading the climbing spot index…
                </p>
              ) : null}

              {results.length ? (
                <>
                  <p className="discover-kicker">Peaks</p>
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
                            {peakListLabel(peak)} · {peak.range} ·{" "}
                            {formatElevation(peak.elevationM, units, peak.elevationFt)}
                          </small>
                        </span>
                        <Icon name="arrow" size={16} />
                      </button>
                    ))}
                  </div>
                </>
              ) : !term.trim() ? (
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
                          {peakListLabel(peak)} ·{" "}
                          {formatElevation(peak.elevationM, units, peak.elevationFt)}
                        </small>
                      </span>
                      <Icon name="arrow" size={16} />
                    </button>
                  ))}
                </div>
              ) : null}

              {spotResults.length ? (
                <>
                  <p className="discover-kicker">Climbing spots</p>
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
                            {SPOT_KIND_LABELS[spot.kind]} · {spot.country}
                            {spot.region ? ` · ${spot.region}` : ""}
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
                    to="/places"
                    className="discover-list"
                    onClick={() => setOpen(false)}
                  >
                    <span>All climbing spots</span>
                    <small>
                      {spots === null
                        ? "Loading the index"
                        : `${spots.length.toLocaleString("en-US")} locations`}
                    </small>
                    <Icon name="arrow" size={15} />
                  </Link>
                </div>
              ) : null}
            </div>

            <div className="discover-foot">
              <span>
                {PEAKS.length} peaks ·{" "}
                {spots === null
                  ? "loading spots"
                  : `${spots.length.toLocaleString("en-US")} spots`}{" "}
                · {LISTS.filter((list) => list.subject === "peak").length} peak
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
