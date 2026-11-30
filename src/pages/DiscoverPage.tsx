import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import ExperienceCard from "../components/ExperienceCard";
import PageHeader from "../components/PageHeader";
import { EXPERIENCE_ACTIVITY_LABELS } from "../data/experienceTypes";
import { EXPERIENCES_META } from "../data/experiencesMeta";
import {
  experienceActivityCounts,
  loadExperiences,
} from "../lib/experienceIndex";
import {
  diversifyExperiences,
  rankExperiences,
  rankExperienceSections,
  type RankedExperience,
} from "../lib/experienceRanking";
import { useUserLocation } from "../state/LocationContext";
import { EXPERIENCE_ACTIVITIES } from "../types/experience";
import type {
  ExperienceActivity,
  ExperienceIndexEntry,
} from "../types/experience";

type ActivityFilter = "all" | ExperienceActivity;

interface FeedSection {
  id: string;
  label: string;
  items: RankedExperience[];
}

export default function DiscoverPage() {
  const [entries, setEntries] = useState<ExperienceIndexEntry[] | null>(null);
  const [error, setError] = useState("");
  const [activity, setActivity] = useState<ActivityFilter>("all");
  const { location, status, error: locationError, locate } = useUserLocation();

  useEffect(() => {
    let cancelled = false;
    loadExperiences()
      .then((loaded) => {
        if (!cancelled) setEntries(loaded);
      })
      .catch((loadError: unknown) => {
        if (!cancelled) {
          setError(
            loadError instanceof Error
              ? loadError.message
              : "The experience index could not be loaded.",
          );
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const activityCounts = useMemo(
    () => experienceActivityCounts(entries ?? []),
    [entries],
  );
  const availableActivities = useMemo(
    () =>
      EXPERIENCE_ACTIVITIES.filter((id) => activityCounts.has(id)).map((id) => ({
        id,
        count: activityCounts.get(id) ?? 0,
      })),
    [activityCounts],
  );

  const sections = useMemo<FeedSection[]>(() => {
    if (!entries) return [];
    const selected =
      activity === "all" ? [] : ([activity] satisfies ExperienceActivity[]);
    if (!location) {
      const ranked = diversifyExperiences(
        rankExperiences(entries, { activities: selected }),
        24,
      );
      return [
        {
          id: "all",
          label:
            activity === "all"
              ? "Worth discovering"
              : `${EXPERIENCE_ACTIVITY_LABELS[activity]} experiences`,
          items: ranked,
        },
      ];
    }
    return rankExperienceSections(
      entries,
      location,
      selected,
      4,
    ).map((section) => ({
      id: section.band,
      label: section.label,
      items: section.items,
    }));
  }, [activity, entries, location]);

  const totalShown = sections.reduce(
    (total, section) => total + section.items.length,
    0,
  );

  return (
    <main className="content-page discover-page">
      <PageHeader
        eyebrow="Discover"
        title={
          <>
            Find something worth{" "}
            <span className="display-italic">going outside for.</span>
          </>
        }
        description="A curated index of objectives, crags and cave visits — promoted from sourced places, not every record in the database. Ranked by evidence and straight-line distance, never by popularity."
        aside={
          <div className="discover-summary">
            <p className="eyebrow">Experience index</p>
            <strong>{EXPERIENCES_META.count.toLocaleString("en-US")}</strong>
            <p>published experiences</p>
            <p className="discover-summary__note">
              Source-supported. No field verification, no ratings, no paid
              placement.
            </p>
          </div>
        }
      />

      <div className="discover-toolbar">
        <div className="discover-location">
          {location ? (
            <>
              <p>
                Distances are straight-line from your location, in bands of 30,
                90 and 180 km.
              </p>
              <button
                type="button"
                className="button button--small"
                onClick={locate}
                disabled={status === "locating"}
              >
                {status === "locating" ? "Updating…" : "Update location"}
              </button>
            </>
          ) : (
            <>
              <p>
                Distance bands need a location. Without one, the index still
                shows source-checked experiences in evidence order.
              </p>
              <button
                type="button"
                className="button button--small"
                onClick={locate}
                disabled={status === "locating"}
              >
                {status === "locating" ? "Locating…" : "Use my location"}
              </button>
            </>
          )}
          {locationError ? (
            <p className="discover-location__error" role="alert">
              {locationError}
            </p>
          ) : null}
        </div>
        <div className="discover-filters" aria-label="Filter by activity">
          <button
            type="button"
            className={`discover-filter${activity === "all" ? " is-active" : ""}`}
            onClick={() => setActivity("all")}
            aria-pressed={activity === "all"}
          >
            All
            <span>{entries?.length ?? 0}</span>
          </button>
          {availableActivities.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`discover-filter${activity === item.id ? " is-active" : ""}`}
              onClick={() => setActivity(item.id)}
              aria-pressed={activity === item.id}
            >
              {EXPERIENCE_ACTIVITY_LABELS[item.id]}
              <span>{item.count}</span>
            </button>
          ))}
        </div>
      </div>

      {entries === null && !error ? (
        <p className="discover-status" role="status">
          Loading the experience index…
        </p>
      ) : null}
      {error ? (
        <p className="discover-status discover-status--error" role="alert">
          {error}
        </p>
      ) : null}

      {entries && !error && !totalShown ? (
        <div className="discover-empty">
          <p className="eyebrow">Nothing here yet</p>
          <h2>
            {activity === "all"
              ? "The index is still being built."
              : `No ${EXPERIENCE_ACTIVITY_LABELS[activity].toLowerCase()} experiences are published yet.`}
          </h2>
          <p>
            A source record is not automatically a destination. Select another
            activity or browse the supporting catalogue.
          </p>
          <Link to="/places" className="text-link">
            Open the catalogue
          </Link>
        </div>
      ) : null}

      {sections.map((section) =>
        section.items.length ? (
          <section key={section.id} className="experience-section">
            <div className="experience-section__head">
              <h2>{section.label}</h2>
              <span>
                {section.items.length}{" "}
                {section.items.length === 1 ? "experience" : "experiences"}
              </span>
            </div>
            <div className="experience-grid">
              {section.items.map((item) => (
                <ExperienceCard
                  key={item.entry.id}
                  entry={item.entry}
                  distanceKm={item.km}
                />
              ))}
            </div>
          </section>
        ) : null,
      )}

      {entries ? (
        <p className="discover-footnote">
          {totalShown} shown. Every card links to its canonical place or
          experience record.{" "}
          <Link to="/about/data">Read the publication rules</Link>.
        </p>
      ) : null}
    </main>
  );
}
