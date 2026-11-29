import { lazy, Suspense, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import Discover from "../components/Discover";
import Icon from "../components/Icon";
import { LISTS, PEAKS, PLACES, getPeak, peakListLabel } from "../data/catalogue";
import { formatElevation } from "../lib/format";
import { useRecord } from "../state/RecordContext";

const Globe = lazy(() => import("../components/MapGlobe"));

type Selection = string | null;

export default function ExplorePage() {
  const [selected, setSelected] = useState<Selection>(null);
  const navigate = useNavigate();
  const { profile, units } = useRecord();

  const selectedPeak = selected ? getPeak(selected) : undefined;
  const logTarget = selectedPeak ? `/log?peak=${selectedPeak.slug}` : "/log";
  const logHref = profile
    ? logTarget
    : `/signin?returnTo=${encodeURIComponent(logTarget)}`;

  return (
    <section className="home" aria-label="Terrane globe, peaks and crags">
      <Suspense fallback={<div className="globe" aria-hidden="true" />}>
        <Globe
          peaks={PEAKS}
          places={PLACES}
          units={units}
          onSelect={(slug) => setSelected(slug)}
          onOpenPeak={(slug) => navigate(`/peaks/${slug}`)}
          onOpenPlace={(slug) => navigate(`/places/${slug}`)}
        />
      </Suspense>
      <div className="globe-veil" aria-hidden="true" />
      <div className="vignette" aria-hidden="true" />
      <div className="map-tools">
        <Discover />
      </div>

      <div
        className="explore-meta"
        aria-label={`${LISTS.length} lists, ${PEAKS.length} peaks and ${PLACES.length} crags`}
      >
        <Link to="/lists">
          <strong>{LISTS.length}</strong> lists
        </Link>
        <span aria-hidden="true">/</span>
        <span>
          <strong>{PEAKS.length}</strong> peaks
        </span>
        <span aria-hidden="true">/</span>
        <Link to="/crags">
          <strong>{PLACES.length}</strong> crags
        </Link>
      </div>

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
            {peakListLabel(selectedPeak)} · #{selectedPeak.rank}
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
            <Link to={logHref} className="button button--bright">
              <Icon name="plus" size={15} /> Log climb
            </Link>
          </div>
        </aside>
      ) : null}
    </section>
  );
}
