import { useDeferredValue, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  ACTIVITY_COUNTS,
  ACTIVITY_META,
  ACTIVITY_PLACES,
  ACTIVITY_PLACES_BY_ACTIVITY,
  activityPlaceSearchText,
  activityPlaceSummary,
} from "../data/activityPlaces";
import { ACTIVITY_DEFINITIONS, type ActivityId } from "../types/activity";

const PAGE_SIZE = 60;

function count(value: number): string {
  return value.toLocaleString("en-US");
}

/** The curated activity layer: places, not tours, facilities or route guides. */
export default function ActivityCatalogue() {
  const [query, setQuery] = useState("");
  const [activity, setActivity] = useState<ActivityId | "all">("all");
  const [country, setCountry] = useState("all");
  const [visible, setVisible] = useState(PAGE_SIZE);
  const deferredQuery = useDeferredValue(query);

  useEffect(() => {
    setVisible(PAGE_SIZE);
  }, [deferredQuery, activity, country]);

  const countries = useMemo(() => {
    const counts = new Map<string, number>();
    for (const place of ACTIVITY_PLACES) {
      counts.set(place.country, (counts.get(place.country) ?? 0) + 1);
    }
    return [...counts.entries()].sort(
      (left, right) => right[1] - left[1] || left[0].localeCompare(right[0]),
    );
  }, []);

  const filtered = useMemo(() => {
    const needle = deferredQuery.trim().toLowerCase();
    const pool = activity === "all" ? ACTIVITY_PLACES : ACTIVITY_PLACES_BY_ACTIVITY.get(activity) ?? [];
    return pool
      .filter((place) => {
        if (country !== "all" && place.country !== country) return false;
        return !needle || activityPlaceSearchText(place).includes(needle);
      })
      .sort((left, right) => left.name.localeCompare(right.name));
  }, [activity, country, deferredQuery]);

  return (
    <>
      <section className="place-controls" aria-label="Filter activities">
        <div className="place-filters">
          <label className="form-field">
            <span>Search</span>
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Kayaking, Dolomites, a river or a trail"
              aria-label="Search activity places by name, country or activity"
            />
          </label>
          <label className="form-field">
            <span>Country</span>
            <select
              value={country}
              onChange={(event) => setCountry(event.target.value)}
            >
              <option value="all">All countries</option>
              {countries.map(([name, total]) => (
                <option key={name} value={name}>
                  {name} ({count(total)})
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="place-styles" role="group" aria-label="Filter by activity">
          <span className="eyebrow">Activity</span>
          <button
            type="button"
            className={`type-tab${activity === "all" ? " type-tab--active" : ""}`}
            aria-pressed={activity === "all"}
            onClick={() => setActivity("all")}
          >
            All <small>{count(ACTIVITY_PLACES.length)}</small>
          </button>
          {ACTIVITY_DEFINITIONS.map((definition) => (
            <button
              key={definition.id}
              type="button"
              className={`type-tab${activity === definition.id ? " type-tab--active" : ""}`}
              aria-pressed={activity === definition.id}
              onClick={() => setActivity(definition.id)}
            >
              {definition.label} <small>{count(ACTIVITY_COUNTS[definition.id])}</small>
            </button>
          ))}
        </div>

        <div className="results-meta">
          <span>
            Showing {count(Math.min(visible, filtered.length))} of {count(filtered.length)}{" "}
            {filtered.length === 1 ? "curated place" : "curated places"}
          </span>
          <span>
            {count(ACTIVITY_META.activities)} activities ·{" "}
            {count(ACTIVITY_META.countries)} countries · checked{" "}
            {ACTIVITY_META.checkedAt}
          </span>
        </div>
      </section>

      {filtered.length ? (
        <>
          <div className="list-index place-list">
            {filtered.slice(0, visible).map((place) => (
              <Link
                to={`/activities/${place.slug}`}
                className="list-index__row"
                key={place.slug}
              >
                <div className="list-index__main">
                  <h2>{place.name}</h2>
                  <p>
                    {place.region} · {place.country}
                  </p>
                </div>
                <div className="list-index__progress">
                  <span className="list-index__meta">{activityPlaceSummary(place)}</span>
                  <span className="list-index__meta">
                    {place.sources[0]?.label ?? "Source"}
                  </span>
                </div>
                <span aria-hidden="true">→</span>
              </Link>
            ))}
          </div>
          {filtered.length > visible ? (
            <div className="form-actions">
              <button
                type="button"
                className="button"
                onClick={() => setVisible((current) => current + PAGE_SIZE)}
              >
                Show {Math.min(PAGE_SIZE, filtered.length - visible)} more
              </button>
            </div>
          ) : null}
        </>
      ) : (
        <section className="data-card">
          <h2>No activity place matches that search.</h2>
          <p>Try another activity, country or a shorter name.</p>
          <div className="form-actions">
            <button
              type="button"
              className="button"
              onClick={() => {
                setQuery("");
                setActivity("all");
                setCountry("all");
              }}
            >
              Clear filters
            </button>
          </div>
        </section>
      )}

      <p className="page-footnote">
        Source-verified destinations, not a complete world inventory. Every
        primary source resolves and mentions the activity on this page; each
        record still carries a checked date because access, permits and
        conditions can change. These are not route guides and no record is a
        booking or a guided tour.
      </p>
    </>
  );
}
