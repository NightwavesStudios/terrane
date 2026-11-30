import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { EXPERIENCES_META } from "../data/experiencesMeta";
import { loadExperiences } from "../lib/experienceIndex";
import {
  diversifyExperiences,
  rankExperiences,
} from "../lib/experienceRanking";
import { useUserLocation } from "../state/LocationContext";
import type { ExperienceIndexEntry } from "../types/experience";
import ExperienceCard from "./ExperienceCard";

/**
 * The globe answers "where am I?"; this panel answers "what is worth doing?".
 * It never turns an unranked place count into a destination count.
 */
export default function DiscoveryPanel() {
  const [entries, setEntries] = useState<ExperienceIndexEntry[] | null>(null);
  const [error, setError] = useState("");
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

  const nearby = useMemo(() => {
    if (!entries) return [];
    if (!location) {
      return diversifyExperiences(rankExperiences(entries, { limit: 24 }), 3);
    }
    return diversifyExperiences(
      rankExperiences(entries, { location, radiusKm: 180 }),
      3,
    );
  }, [entries, location]);

  return (
    <aside
      className="discovery-panel"
      aria-label="Outdoor experiences worth discovering"
    >
      <div className="discovery-panel__head">
        <div>
          <p className="eyebrow">Discover</p>
          <h2>Go do something.</h2>
        </div>
        <Link to="/discover" className="text-link">
          All {EXPERIENCES_META.count.toLocaleString("en-US")}
        </Link>
      </div>
      <p className="discovery-panel__note">
        {location
          ? "Published objectives, crags and cave visits, straight-line ranked from your location."
          : "Use your location to rank real objectives, crags and cave visits by distance. It stays in this browser tab."}
      </p>

      {!location ? (
        <button
          type="button"
          className="button button--small discovery-panel__locate"
          onClick={locate}
          disabled={status === "locating"}
        >
          {status === "locating" ? "Locating…" : "Use my location"}
        </button>
      ) : null}
      {locationError ? (
        <p className="discovery-panel__error" role="alert">
          {locationError}
        </p>
      ) : null}

      {entries === null && !error ? (
        <p className="discovery-panel__empty">Loading the experience index…</p>
      ) : null}
      {error ? (
        <p className="discovery-panel__error" role="alert">
          {error}
        </p>
      ) : null}
      {entries && !error && !nearby.length ? (
        <p className="discovery-panel__empty">
          No published experiences within 180 km. Try the full index.
        </p>
      ) : null}
      {nearby.length ? (
        <div className="discovery-panel__list">
          {nearby.map((item) => (
            <ExperienceCard
              key={item.entry.id}
              entry={item.entry}
              distanceKm={item.km}
              compact
            />
          ))}
        </div>
      ) : null}

      <p className="discovery-panel__foot">
        Source-checked, not field-verified.{" "}
        <Link to="/about/data">How discovery works</Link>
      </p>
    </aside>
  );
}
