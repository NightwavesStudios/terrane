import { useDeferredValue, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  ACTIVITY_GROUP_COUNTS,
  ACTIVITY_META,
  activityDisciplineCount,
  activityDisciplineOptions,
  activityGroupLabel,
  activityPlaceSearchText,
  activityPlaceSummary,
  loadActivityGroup,
  normalizeSearchText,
  placeHasDiscipline,
  type ActivityGroupData,
} from "../data/activityPlaces";
import {
  activityDisciplineFor,
  type ActivityGroupId,
  type ActivityId,
} from "../types/activity";

const PAGE_SIZE = 60;

/** Record catalogues that sit alongside the activity layer. */
const RECORD_CATALOGUES: Partial<
  Record<ActivityGroupId, { href: string; label: string }>
> = {
  climbing: {
    href: "/climbing",
    label: "Browse the climbing area catalogue",
  },
  "mountains-trails": {
    href: "/summits",
    label: "Browse the summit catalogue",
  },
  caving: {
    href: "/caves",
    label: "Browse the cave catalogue",
  },
};

function count(value: number): string {
  return value.toLocaleString("en-US");
}

/** One Places category: sourced places, not tours, facilities or route guides. */
export default function ActivityCatalogue({ group }: { group: ActivityGroupId }) {
  const [query, setQuery] = useState("");
  const [activity, setActivity] = useState<ActivityId | "all">("all");
  const [country, setCountry] = useState("all");
  const [visible, setVisible] = useState(PAGE_SIZE);
  const [loaded, setLoaded] = useState<ActivityGroupData | null>(null);
  const [loadError, setLoadError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const deferredQuery = useDeferredValue(query);
  const groupActivities = activityDisciplineOptions(group);
  const recordCatalogue = RECORD_CATALOGUES[group];

  useEffect(() => {
    let cancelled = false;
    setLoaded(null);
    setLoadError("");
    loadActivityGroup(group)
      .then((data) => {
        if (!cancelled) setLoaded(data);
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          setLoadError(
            error instanceof Error
              ? error.message
              : `The ${activityGroupLabel(group)} places could not load.`,
          );
        }
      });
    return () => {
      cancelled = true;
    };
  }, [attempt, group]);

  useEffect(() => {
    setVisible(PAGE_SIZE);
    setActivity("all");
    setCountry("all");
  }, [group]);

  useEffect(() => {
    setVisible(PAGE_SIZE);
  }, [deferredQuery, activity, country]);

  const groupPlaces = loaded?.places ?? [];
  const groupDisciplineCounts = useMemo(() => {
    const counts = new Map<ActivityId, number>();
    for (const place of groupPlaces) {
      const disciplines = new Set(
        place.activities.map((entry) => activityDisciplineFor(entry)),
      );
      for (const discipline of disciplines) {
        counts.set(discipline, (counts.get(discipline) ?? 0) + 1);
      }
    }
    return counts;
  }, [groupPlaces]);

  const countries = useMemo(() => {
    const counts = new Map<string, number>();
    for (const place of groupPlaces) {
      counts.set(place.country, (counts.get(place.country) ?? 0) + 1);
    }
    return [...counts.entries()].sort(
      (left, right) => right[1] - left[1] || left[0].localeCompare(right[0]),
    );
  }, [groupPlaces]);

  const filtered = useMemo(() => {
    const needle = normalizeSearchText(deferredQuery);
    const pool =
      activity === "all"
        ? groupPlaces
        : groupPlaces.filter((place) => placeHasDiscipline(place, activity));
    return pool
      .filter((place) => {
        if (country !== "all" && place.country !== country) return false;
        return !needle || activityPlaceSearchText(place).includes(needle);
      })
      .sort((left, right) => {
        const curated =
          Number(loaded?.curatedSlugs.has(right.slug) ?? false) -
          Number(loaded?.curatedSlugs.has(left.slug) ?? false);
        return curated || left.name.localeCompare(right.name);
      });
  }, [activity, country, deferredQuery, groupPlaces, loaded?.curatedSlugs]);

  const hasPlaces = groupPlaces.length > 0;

  return (
    <>
      <section className="place-controls" aria-label={`Filter ${activityGroupLabel(group)}`}>
        <div className="place-filters">
          <label className="form-field">
            <span>Search</span>
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={`Search ${activityGroupLabel(group).toLowerCase()}, a country, a river or a trail`}
              aria-label={`Search ${activityGroupLabel(group)} places by name, country or discipline`}
            />
          </label>
          <label className="form-field">
            <span>Country</span>
            <select
              value={country}
              onChange={(event) => setCountry(event.target.value)}
              disabled={!loaded}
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

        <div className="place-styles" role="group" aria-label={`Filter ${activityGroupLabel(group)} by discipline`}>
          <span className="eyebrow">Discipline</span>
          <button
            type="button"
            className={`type-tab${activity === "all" ? " type-tab--active" : ""}`}
            aria-pressed={activity === "all"}
            onClick={() => setActivity("all")}
          >
            All{" "}
            <small>
              {count(loaded ? groupPlaces.length : ACTIVITY_GROUP_COUNTS[group])}
            </small>
          </button>
          {groupActivities.map((definition) => (
            <button
              key={definition.id}
              type="button"
              className={`type-tab${activity === definition.id ? " type-tab--active" : ""}`}
              aria-pressed={activity === definition.id}
              onClick={() => setActivity(definition.id)}
            >
              {definition.label}{" "}
              <small>
                {count(
                  groupDisciplineCounts.get(definition.id) ??
                    activityDisciplineCount(group, definition.id),
                )}
              </small>
            </button>
          ))}
        </div>

        <div className="results-meta">
          <span>
            {loaded
              ? `Showing ${count(Math.min(visible, filtered.length))} of ${count(filtered.length)} ${activityGroupLabel(group).toLowerCase()} places`
              : `Loading ${count(ACTIVITY_GROUP_COUNTS[group])} ${activityGroupLabel(group).toLowerCase()} places…`}
          </span>
          <span>
            {count(ACTIVITY_GROUP_COUNTS[group])} in this category
            {hasPlaces ? ` · ${count(countries.length)} countries` : ""} ·
            checked {ACTIVITY_META.checkedAt}
          </span>
        </div>
      </section>

      {loadError ? (
        <section className="data-card" role="alert">
          <h2>The {activityGroupLabel(group).toLowerCase()} places could not load.</h2>
          <p>{loadError}</p>
          <div className="form-actions">
            <button
              type="button"
              className="button"
              onClick={() => setAttempt((current) => current + 1)}
            >
              Try again
            </button>
          </div>
        </section>
      ) : null}

      {!loaded && !loadError ? (
        <p className="place-status" role="status">
          Loading the {activityGroupLabel(group).toLowerCase()} index…
        </p>
      ) : null}

      {loaded && !hasPlaces ? (
        <section className="data-card">
          <h2>No verified {activityGroupLabel(group).toLowerCase()} places yet.</h2>
          <p>
            The category and its {groupActivities.length} disciplines are in
            place, but no place has passed the source check for this activity
            layer yet. A record appears only after a public source confirms the
            activity and the location.
          </p>
          {recordCatalogue ? (
            <div className="form-actions">
              <Link to={recordCatalogue.href} className="button">
                {recordCatalogue.label}
              </Link>
            </div>
          ) : null}
        </section>
      ) : null}

      {loaded && hasPlaces && filtered.length ? (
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
                    {place.links?.[0]?.label ?? "Source checked"}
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
      ) : null}

      {loaded && hasPlaces && !filtered.length ? (
        <section className="data-card">
          <h2>No {activityGroupLabel(group).toLowerCase()} place matches that search.</h2>
          <p>Try another discipline in this category, a country or a shorter name.</p>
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
      ) : null}

      {recordCatalogue && hasPlaces ? (
        <p className="page-footnote">
          Looking for the place catalogue rather than the activity layer?{" "}
          <Link to={recordCatalogue.href}>{recordCatalogue.label}</Link>.
        </p>
      ) : null}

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
