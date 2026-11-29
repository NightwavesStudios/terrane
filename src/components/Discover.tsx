import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import { Link, useNavigate } from "react-router-dom";
import { LISTS, PEAKS, peakListLabel } from "../data/lists";
import {
  WHITE_MOUNTAINS_PLACES,
  WHITE_MOUNTAINS_REGION,
  categoryLabel,
  getPlace,
} from "../data/whiteMountains";
import { formatElevation } from "../lib/format";
import { useRecord } from "../state/RecordContext";
import type { DiscoveryPlace } from "../types/discovery";
import type { Peak } from "../types/geography";
import Icon from "./Icon";

const listSearchTerms = [
  ...new Set(LISTS.flatMap((list) => [list.region, ...(list.searchTerms ?? [])]).filter(Boolean)),
];

function matchingPeaks(term: string): Peak[] {
  const query = term.trim().toLowerCase();
  if (!query) return [];
  return PEAKS.filter((peak) =>
    [peak.name, peak.range, peakListLabel(peak), ...listSearchTerms]
      .filter(Boolean)
      .some((value) => value!.toLowerCase().includes(query)),
  ).slice(0, 8);
}

function matchingPlaces(term: string): DiscoveryPlace[] {
  const query = term.trim().toLowerCase();
  if (!query) return [];
  return WHITE_MOUNTAINS_PLACES.filter((place) =>
    [
      place.name,
      place.summary,
      categoryLabel(place.category),
      WHITE_MOUNTAINS_REGION.name,
      WHITE_MOUNTAINS_REGION.shortName,
    ].some((value) => value.toLowerCase().includes(query)),
  ).slice(0, 6);
}

const featuredPlaces = [
  "arethusa-falls",
  "tuckerman-ravine",
  "lakes-of-the-clouds-hut",
  "kancamagus-highway",
  "chocorua-lake",
  "flume-gorge",
]
  .map((slug) => getPlace(slug))
  .filter((place): place is DiscoveryPlace => Boolean(place));

const featured = [
  ...new Map(
    LISTS.map((list) => list.peaks[0])
      .filter(Boolean)
      .map((peak) => [peak.slug, peak]),
  ).values(),
];

export default function Discover() {
  const [open, setOpen] = useState(false);
  const [term, setTerm] = useState("");
  const [message, setMessage] = useState("");
  const triggerRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLElement>(null);
  const field = useRef<HTMLInputElement>(null);
  const navigate = useNavigate();
  const { units } = useRecord();
  const placeResults = matchingPlaces(term);
  const results = matchingPeaks(term);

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

  function goToPlace(place: DiscoveryPlace) {
    setOpen(false);
    navigate(`/places/${place.slug}`);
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
    if (placeResults[0]) {
      goToPlace(placeResults[0]);
      return;
    }
    if (results[0]) {
      goToPeak(results[0]);
      return;
    }
    setMessage(
      term.trim()
        ? `No peak or place matches “${term.trim()}”. Try a name, range or list.`
        : "Search by peak, place, range or list.",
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
                  placeholder="Search a peak, place, range or list"
                  aria-label="Search peaks, places, ranges and lists"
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
                  <p className="discover-kicker">Start with a landscape</p>
                  <div className="discover-lists">
                    {featuredPlaces.map((place) => (
                      <Link
                        key={place.slug}
                        to={`/places/${place.slug}`}
                        className="discover-list"
                        onClick={() => setOpen(false)}
                      >
                        <span>{place.name}</span>
                        <small>{categoryLabel(place.category)}</small>
                        <Icon name="arrow" size={15} />
                      </Link>
                    ))}
                  </div>
                  <Link
                    to="/places"
                    className="discover-more"
                    onClick={() => setOpen(false)}
                  >
                    All {WHITE_MOUNTAINS_PLACES.length} places{" "}
                    <span aria-hidden="true">→</span>
                  </Link>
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

              {term.trim() && !placeResults.length && !results.length && !message ? (
                <p className="discover-empty">
                  No indexed peak or place matches that search.
                </p>
              ) : null}

              {placeResults.length ? (
                <>
                  <p className="discover-kicker">Places</p>
                  <div className="discover-results">
                    {placeResults.map((place) => (
                      <button
                        type="button"
                        key={place.slug}
                        className="discover-result"
                        onClick={() => goToPlace(place)}
                      >
                        <span>
                          <strong>{place.name}</strong>
                          <small>
                            {categoryLabel(place.category)} ·{" "}
                            {WHITE_MOUNTAINS_REGION.name}
                          </small>
                        </span>
                        <Icon name="arrow" size={16} />
                      </button>
                    ))}
                  </div>
                </>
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
            </div>

            <div className="discover-foot">
              <span>
                {PEAKS.length} peaks · {WHITE_MOUNTAINS_PLACES.length} places ·{" "}
                {LISTS.length} lists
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
