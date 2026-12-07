import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import DoabilityBadge from "../components/DoabilityBadge";
import Icon from "../components/Icon";
import LocationMap from "../components/LocationMap";
import NearYou from "../components/NearYou";
import SourcePhotoFigure from "../components/SourcePhotoFigure";
import TrailMap from "../components/TrailMap";
import {
  activityGroupLabel,
  activityGroupOf,
  activityLabel,
  loadActivityPlace,
} from "../data/activityPlaces";
import { isDoabilityVerified } from "../lib/doabilityStatus";
import { loadActivityPhoto } from "../lib/placePhoto";
import {
  loadTrails,
  TRAIL_DIFFICULTY_LABELS,
  type TrailGeometry,
} from "../lib/activityTrails";
import {
  recreationSearchUrl,
  wikipediaSearchUrl,
} from "../lib/externalLinks";
import { trailProjectLinks } from "../lib/trailProjects";
import { formatDistance } from "../lib/format";
import { useRecord } from "../state/RecordContext";
import {
  ACTIVITY_VERIFICATION_LABELS,
  type ActivityPlace,
} from "../types/activity";
import type { SourcePhoto } from "../types/photos";

interface Action {
  label: string;
  href: string;
  note: string;
}

function directionsLink(place: ActivityPlace): Action {
  return {
    label: "Get directions",
    href: `https://www.google.com/maps/dir/?api=1&destination=${place.lat},${place.lon}`,
    note: "Open the mapped point in maps",
  };
}

function pageActions(place: ActivityPlace): Action[] {
  const directions = directionsLink(place);
  const links = place.links ?? [];
  const official = links.find((link) => link.kind === "official");
  const ordered: Action[] = [];
  const seen = new Set<string>();
  const add = (action: Action) => {
    if (seen.has(action.href)) return;
    seen.add(action.href);
    ordered.push(action);
  };

  if (official) {
    add({
      label: official.label,
      href: official.url,
      note:
        "The operator or destination's own page — hours, booking and current access when published",
    });
  }
  add(directions);
  for (const project of trailProjectLinks(place.activities, place.name)) {
    add({
      label: project.label,
      href: project.href,
      note: project.note,
    });
  }
  const hasWikipedia = links.some((link) =>
    /wikipedia\.org/i.test(link.url),
  );
  const wikipedia = hasWikipedia ? null : wikipediaSearchUrl(place.name);
  if (wikipedia) {
    add({
      label: "Search Wikipedia",
      href: wikipedia,
      note: "Find an encyclopaedia article, coordinates and background for this name",
    });
  }
  const recreation = recreationSearchUrl(place.name, place.country);
  if (recreation) {
    add({
      label: "Search Recreation.gov",
      href: recreation,
      note: "The U.S. federal recreation portal; check official access and permits",
    });
  }
  for (const link of links) {
    if (!link.url || link.url === directions.href || link.url === official?.url) {
      continue;
    }
    add({
      label: link.label,
      href: link.url,
      note: link.note ?? "More about this place",
    });
  }
  return ordered.slice(0, 8);
}

function sourceHref(source: { kind: string; url: string }): string | null {
  return source.kind === "map" ? null : source.url;
}

/** One activity place: the place first, provenance last. */
export default function ActivityDetailPage() {
  const { slug = "" } = useParams();
  const [place, setPlace] = useState<ActivityPlace | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "missing" | "error">(
    "loading",
  );
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [photo, setPhoto] = useState<SourcePhoto | null>(null);
  const [trail, setTrail] = useState<TrailGeometry | undefined>();
  const { units } = useRecord();

  useEffect(() => {
    let cancelled = false;
    setState("loading");
    setError("");
    setPlace(null);
    setPhoto(null);
    loadActivityPhoto(slug).then((next) => {
      if (!cancelled) setPhoto(next);
    });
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
        setError(
          cause instanceof Error
            ? cause.message
            : "The place data could not load.",
        );
        setState("error");
      });
    return () => {
      cancelled = true;
    };
  }, [attempt, slug]);

  useEffect(() => {
    let cancelled = false;
    setTrail(undefined);
    loadTrails()
      .then((data) => {
        if (!cancelled) {
          setTrail(data.trails.find((entry) => entry.slug === slug));
        }
      })
      .catch(() => {
        /* The place page remains complete without the optional line. */
      });
    return () => {
      cancelled = true;
    };
  }, [slug]);

  if (state === "loading") {
    return (
      <div className="content-page content-page--detail">
        <Link to="/explore" className="back-link">
          <Icon name="arrow" size={15} /> Back to the globe
        </Link>
        <div className="poi-empty" role="status">
          <p className="eyebrow">Outdoor place</p>
          <h1>Loading this place.</h1>
          <p>Fetching only the category this place belongs to.</p>
        </div>
      </div>
    );
  }

  if (state === "error") {
    return (
      <div className="content-page content-page--detail">
        <Link to="/explore" className="back-link">
          <Icon name="arrow" size={15} /> Back to the globe
        </Link>
        <section className="poi-empty" role="alert">
          <p className="eyebrow">Outdoor place</p>
          <h1>This place could not load.</h1>
          <p>
            The category data did not arrive, so no record is shown rather than
            a stale or partial one.
          </p>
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
        <section className="poi-empty">
          <p className="eyebrow">Outdoor place</p>
          <h1>No place has that address.</h1>
          <p>The slug is not in the outdoor places catalogue.</p>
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
  const actions = pageActions(place);
  const activities = place.activities.map(activityLabel);
  const region =
    place.region && place.region !== "Countrywide" ? place.region : null;
  const location = region ? `${region}, ${place.country}` : place.country;
  const coordinates = `${place.lat.toFixed(5)}, ${place.lon.toFixed(5)}`;

  return (
    <article className="content-page content-page--detail poi-page">
      <nav className="spot-breadcrumbs" aria-label="Breadcrumb">
        <Link to={`/activities/${group}`}>{activityGroupLabel(group)}</Link>
        <span className="spot-breadcrumbs__part">
          <span className="spot-breadcrumbs__sep" aria-hidden="true">
            ›
          </span>
          <span aria-current="page">{place.name}</span>
        </span>
      </nav>

      <header className="poi-hero">
        <div className="poi-hero__copy">
          <p className="eyebrow">{activities.join(" · ")}</p>
          <h1>{place.name}</h1>
          <DoabilityBadge
            verified={isDoabilityVerified("activity", place.slug)}
          />
          <p className="poi-hero__location">
            <Icon name="pin" size={15} /> {location}
          </p>
          <div className="poi-chips" aria-label="Activities here">
            {place.activities.map((activity) => (
              <Link
                key={activity}
                to={`/activities/${group}`}
                className="poi-chip"
              >
                {activityLabel(activity)}
              </Link>
            ))}
          </div>
        </div>

        <div className="poi-hero__media">
          {photo ? (
            <SourcePhotoFigure photo={photo} variant="banner" />
          ) : (
            <LocationMap
              lat={place.lat}
              lon={place.lon}
              label={place.name}
              caption={location}
            />
          )}
        </div>
      </header>

      <dl className="poi-facts" aria-label={`${place.name} facts`}>
        <div>
          <dt>Activity</dt>
          <dd>{activities.join(" · ")}</dd>
        </div>
        <div>
          <dt>Country</dt>
          <dd>{place.country}</dd>
        </div>
        <div>
          <dt>Region</dt>
          <dd>{region ?? "Not recorded"}</dd>
        </div>
        <div>
          <dt>Coordinates</dt>
          <dd className="poi-facts__mono">{coordinates}</dd>
        </div>
      </dl>

      <section className="poi-about" aria-labelledby="poi-about-title">
        <div className="poi-section-head">
          <p className="eyebrow">The place</p>
          <h2 id="poi-about-title">About the area</h2>
          {place.editorial ? (
            <span className="poi-badge">Curated note</span>
          ) : (
            <span className="poi-badge poi-badge--quiet">Source note</span>
          )}
        </div>
        <p className="poi-about__copy">{place.summary}</p>
        {place.editorial ? null : (
          <p className="poi-about__pending">
            This is a source-derived orientation, not a finished editorial
            guide. An editor has not written a local note for this place yet.
          </p>
        )}
      </section>

      {trail ? (
        <section className="poi-trail" aria-labelledby="poi-trail-title">
          <div className="poi-section-head">
            <p className="eyebrow">Trail line</p>
            <h2 id="poi-trail-title">Follow the trail.</h2>
            <span className="poi-badge poi-badge--quiet">
              {TRAIL_DIFFICULTY_LABELS[trail.difficulty]}
            </span>
          </div>
          <TrailMap
            lines={trail.lines}
            bbox={trail.bbox}
            name={trail.name}
            difficulty={trail.difficulty}
            className="poi-trail__map"
          />
          <dl className="poi-facts" aria-label={`${trail.name} trail facts`}>
            <div>
              <dt>Trail length</dt>
              <dd>{formatDistance(trail.distanceKm, units)}</dd>
            </div>
            <div>
              <dt>Difficulty</dt>
              <dd>{TRAIL_DIFFICULTY_LABELS[trail.difficulty]}</dd>
            </div>
            <div>
              <dt>Geometry</dt>
              <dd>
                <a href={trail.sourceUrl} target="_blank" rel="noreferrer">
                  OpenStreetMap {trail.osmType} {trail.osmId}
                </a>
              </dd>
            </div>
          </dl>
          <p className="poi-action-note">
            The line is OpenStreetMap geometry under ODbL 1.0. It is not copied
            from Hiking, MTB, Trail Run or Powder Project; those sites are
            outbound planning links only.
          </p>
        </section>
      ) : null}

      <section className="poi-actions" aria-labelledby="poi-actions-title">
        <div className="poi-section-head">
          <p className="eyebrow">Make a plan</p>
          <h2 id="poi-actions-title">Go there.</h2>
        </div>
        <div className="poi-action-grid">
          {actions.map((action, index) => (
            <a
              key={`${action.label}:${action.href}`}
              href={action.href}
              target="_blank"
              rel="noreferrer"
              className={`poi-action${index === 0 ? " poi-action--primary" : ""}`}
            >
              <span>
                <strong>{action.label}</strong>
                <small>{action.note}</small>
              </span>
              <Icon name="arrow" size={17} />
            </a>
          ))}
        </div>
        <p className="poi-action-note">
          Access, conditions, prices and opening hours can change. Confirm with
          the official source before setting out; this page is a discovery
          record, not a booking or a safety rating.
        </p>
      </section>

      <NearYou lat={place.lat} lon={place.lon} />

      <footer className="poi-source">
        <div>
          <p className="eyebrow">Sources</p>
          <ul>
            {place.sources.map((source) => (
              <li key={source.url}>
                {sourceHref(source) ? (
                  <a
                    href={sourceHref(source) ?? undefined}
                    target="_blank"
                    rel="noreferrer"
                  >
                    {source.label}
                  </a>
                ) : (
                  <span>{source.label}</span>
                )}
                <small>
                  {source.license}
                  {sourceHref(source) ? "" : " · identity audit source, not a destination link"}
                </small>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <p className="eyebrow">Checked</p>
          <p>
            {place.verification?.source ?? place.sources[0]?.label ?? "A named source"}
            {place.verification
              ? ` · ${ACTIVITY_VERIFICATION_LABELS[place.verification.status]}`
              : ""}{" "}
            · {place.checkedAt}
          </p>
          <p className="poi-source__note">
            Evidence only. A photograph shows appearance, not access, opening
            hours or conditions.
          </p>
        </div>
      </footer>
    </article>
  );
}
