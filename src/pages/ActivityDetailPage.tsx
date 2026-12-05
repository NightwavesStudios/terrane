import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import Icon from "../components/Icon";
import NearYou from "../components/NearYou";
import PageHeader from "../components/PageHeader";
import {
  activityGroupLabel,
  activityGroupOf,
  activityLabel,
  activityPlaceSummary,
  loadActivityPlace,
} from "../data/activityPlaces";
import type { ActivityPlace } from "../types/activity";

/** One activity place: identity, source and access caveat. */
export default function ActivityDetailPage() {
  const { slug = "" } = useParams();
  const [place, setPlace] = useState<ActivityPlace | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "missing" | "error">("loading");
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setState("loading");
    setError("");
    setPlace(null);
    loadActivityPlace(slug)
      .then((result) => {
        if (cancelled) return;
        if (result) {
          setPlace(result);
          setState("ready");
        } else {
          setState("missing");
        }
      })
      .catch((cause: unknown) => {
        if (cancelled) return;
        setError(cause instanceof Error ? cause.message : "The place data could not load.");
        setState("error");
      });
    return () => {
      cancelled = true;
    };
  }, [attempt, slug]);

  if (state === "loading") {
    return (
      <div className="content-page content-page--detail">
        <Link to="/explore" className="back-link">
          <Icon name="arrow" size={15} /> Back to the globe
        </Link>
        <PageHeader
          eyebrow="Outdoor place"
          title={<>Loading this place.</>}
          description="Fetching only the category this place belongs to."
        />
        <p className="place-status" role="status">
          Loading the place record…
        </p>
      </div>
    );
  }

  if (state === "error") {
    return (
      <div className="content-page content-page--detail">
        <Link to="/explore" className="back-link">
          <Icon name="arrow" size={15} /> Back to the globe
        </Link>
        <PageHeader
          eyebrow="Outdoor place"
          title={<>This place could not load.</>}
          description="The category data did not arrive, so no record is shown rather than a stale or partial one."
        />
        <section className="data-card" role="alert">
          <p>{error}</p>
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
      </div>
    );
  }

  if (state === "missing" || !place) {
    return (
      <div className="content-page content-page--detail">
        <Link to="/explore" className="back-link">
          <Icon name="arrow" size={15} /> Back to the globe
        </Link>
        <PageHeader
          eyebrow="Outdoor place"
          title={<>No place has that address.</>}
          description="The slug is not in the verified outdoor places catalogue."
        />
        <section className="data-card">
          <h2>Try the category indexes.</h2>
          <div className="form-actions">
            <Link to="/explore" className="button">
              Browse all outdoor categories
            </Link>
          </div>
        </section>
      </div>
    );
  }

  const group = activityGroupOf(place);

  return (
    <div className="content-page content-page--detail">
      <nav className="spot-breadcrumbs" aria-label="Breadcrumb">
        <Link to={`/activities/${group}`}>{activityGroupLabel(group)}</Link>
        <span className="spot-breadcrumbs__part">
          <span className="spot-breadcrumbs__sep" aria-hidden="true">›</span>
          <span aria-current="page">{place.name}</span>
        </span>
      </nav>

      <PageHeader
        eyebrow={`${activityGroupLabel(group)} / ${activityLabel(place.activities[0])}`}
        title={<>{place.name}.</>}
        description={place.summary}
        aside={
          <div className="status-card">
            <span className="status-card__label">Source checked</span>
            <strong>{place.checkedAt}</strong>
            <span>
              {place.sources[0]?.label ?? "A named source"} ·{" "}
              {place.sources[0]?.license ?? "See source"}
            </span>
          </div>
        }
      />

      <NearYou lat={place.lat} lon={place.lon} />

      <section className="data-card" aria-labelledby="activity-facts-title">
        <p className="eyebrow">Place</p>
        <h2 id="activity-facts-title">What is known.</h2>
        <dl className="peak-facts">
          <div>
            <dt>Activity types here</dt>
            <dd>{activityPlaceSummary(place)}</dd>
          </div>
          <div>
            <dt>Country</dt>
            <dd>{place.country}</dd>
          </div>
          <div>
            <dt>Region</dt>
            <dd>{place.region}</dd>
          </div>
          <div>
            <dt>Coordinates</dt>
            <dd>
              {place.lat.toFixed(4)}, {place.lon.toFixed(4)}
            </dd>
          </div>
        </dl>
      </section>

      <section className="data-card" aria-labelledby="activity-access-title">
        <p className="eyebrow">Before you go</p>
        <h2 id="activity-access-title">Check the current access.</h2>
        <p>{place.access}</p>
        <p className="page-footnote">
          This record is source-checked identity evidence, not a route guide, a legal
          access check or a conditions report. Unknown access is not permission.
        </p>
      </section>

      <section className="data-card" aria-labelledby="activity-sources-title">
        <p className="eyebrow">Sources</p>
        <h2 id="activity-sources-title">Where this record comes from.</h2>
        <ul className="activity-sources">
          {place.sources.map((source) => (
            <li key={source.url}>
              <a href={source.url} target="_blank" rel="noreferrer">
                {source.label}
              </a>{" "}
              <span className="list-index__meta">{source.license}</span>
            </li>
          ))}
        </ul>
        <p className="page-footnote">
          The coordinate locates the destination; it is not a surveyed trailhead,
          put-in or route line. Check the managing agency or current guide before
          travelling.
        </p>
      </section>
    </div>
  );
}
