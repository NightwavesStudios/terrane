import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import Icon from "../components/Icon";
import TrailMap from "../components/TrailMap";
import { activityLabel } from "../data/activityPlaces";
import {
  findTrail,
  isTrailRoute,
  loadTrails,
  TRAIL_DIFFICULTY_LABELS,
  type TrailRoute,
} from "../lib/activityTrails";
import { trailProjectLinks } from "../lib/trailProjects";
import { formatDistance } from "../lib/format";
import { useRecord } from "../state/RecordContext";

function wikipediaUrl(value: string | undefined): string | null {
  if (!value) return null;
  const title = value.replace(/^[a-z]{2}:/i, "").replaceAll(" ", "_");
  return title ? `https://en.wikipedia.org/wiki/${encodeURIComponent(title)}` : null;
}

/**
 * A long-distance route page. The route is one OSM line across every state it
 * crosses, not a collection of state-shaped POIs; state-by-state membership is
 * shown as text because that is how hikers talk about the trail.
 */
export default function TrailDetailPage() {
  const { slug = "" } = useParams();
  const [route, setRoute] = useState<TrailRoute | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "missing" | "error">(
    "loading",
  );
  const [error, setError] = useState("");
  const { units } = useRecord();

  useEffect(() => {
    let cancelled = false;
    setState("loading");
    setError("");
    loadTrails()
      .then((catalogue) => {
        if (cancelled) return;
        const found = findTrail(catalogue, slug);
        if (found && isTrailRoute(found)) {
          setRoute(found);
          setState("ready");
        } else {
          setState("missing");
        }
      })
      .catch((cause: unknown) => {
        if (cancelled) return;
        setError(
          cause instanceof Error ? cause.message : "The route data could not load.",
        );
        setState("error");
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
          <p className="eyebrow">Long-distance route</p>
          <h1>Loading the trail line.</h1>
        </div>
      </div>
    );
  }

  if (state === "error" || state === "missing" || !route) {
    return (
      <div className="content-page content-page--detail">
        <Link to="/explore" className="back-link">
          <Icon name="arrow" size={15} /> Back to the globe
        </Link>
        <section className="poi-empty" role={state === "error" ? "alert" : undefined}>
          <p className="eyebrow">Long-distance route</p>
          <h1>{state === "error" ? "This route could not load." : "No route has that address."}</h1>
          <p>
            {state === "error"
              ? error
              : "The route is not in the trail geometry layer."}
          </p>
          <div className="form-actions">
            <Link to="/explore" className="button">
              Browse the globe
            </Link>
          </div>
        </section>
      </div>
    );
  }

  const wikipedia = wikipediaUrl(route.wikipedia);
  const projects = trailProjectLinks(route.activities, route.name);
  const actions = [
    ...(route.website
      ? [
          {
            label: "Official trail page",
            href: route.website,
            note: "The managing agency or trail organisation's own page",
          },
        ]
      : []),
    ...projects.map((project) => ({
      label: project.label,
      href: project.href,
      note: project.note,
    })),
    ...(wikipedia
      ? [
          {
            label: "Wikipedia",
            href: wikipedia,
            note: "Background and the trail's history",
          },
        ]
      : []),
    {
      label: "OpenStreetMap relation",
      href: route.sourceUrl,
      note: "The route geometry used on this page, under ODbL 1.0",
    },
  ];

  return (
    <article className="content-page content-page--detail poi-page trail-route-page">
      <nav className="spot-breadcrumbs" aria-label="Breadcrumb">
        <Link to="/activities/mountains-trails">Mountains &amp; Trails</Link>
        <span className="spot-breadcrumbs__part">
          <span className="spot-breadcrumbs__sep" aria-hidden="true">
            ›
          </span>
          <span aria-current="page">{route.name}</span>
        </span>
      </nav>

      <header className="trail-route-hero">
        <p className="eyebrow">Long-distance route · {route.country}</p>
        <h1>{route.name}</h1>
        <p className="poi-hero__location">
          <Icon name="pin" size={15} />{" "}
          {route.states.length
            ? `${route.states.length} states: ${route.states.join(", ")}`
            : route.country}
        </p>
        <div className="poi-chips" aria-label="Activities on this route">
          {route.activities.map((activity) => (
            <span key={activity} className="poi-chip">
              {activityLabel(activity)}
            </span>
          ))}
        </div>
      </header>

      <TrailMap
        lines={route.lines}
        bbox={route.bbox}
        name={route.name}
        difficulty={route.difficulty}
        className="trail-route-hero__map"
      />

      <dl className="poi-facts" aria-label={`${route.name} facts`}>
        <div>
          <dt>Trail length</dt>
          <dd>{formatDistance(route.distanceKm, units)}</dd>
        </div>
        <div>
          <dt>States crossed</dt>
          <dd>{route.states.length}</dd>
        </div>
        <div>
          <dt>Difficulty</dt>
          <dd>{TRAIL_DIFFICULTY_LABELS[route.difficulty]}</dd>
        </div>
        <div>
          <dt>Geometry</dt>
          <dd className="poi-facts__mono">OpenStreetMap route</dd>
        </div>
      </dl>

      <section className="poi-about" aria-labelledby="route-about-title">
        <div className="poi-section-head">
          <p className="eyebrow">The route</p>
          <h2 id="route-about-title">One line, every state.</h2>
          <span className="poi-badge poi-badge--quiet">Sourced geometry</span>
        </div>
        <p className="poi-about__copy">
          {route.name} is drawn as a single route across{" "}
          {route.states.length || "its"} states. The line is assembled from the
          OpenStreetMap route relation, so crossing a state border does not
          create another place record. Use the official trail page for current
          closures, permits and shelters; this is a discovery line, not a
          navigation substitute.
        </p>
      </section>

      <section className="poi-actions" aria-labelledby="route-actions-title">
        <div className="poi-section-head">
          <p className="eyebrow">Make a plan</p>
          <h2 id="route-actions-title">Go there.</h2>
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
          Hiking, MTB, Trail Run and Powder Project are outbound planning links.
          Their data is not copied here; the geometry is OpenStreetMap ODbL.
        </p>
      </section>

      <footer className="poi-source">
        <div>
          <p className="eyebrow">Source</p>
          <ul>
            <li>
              <a href={route.sourceUrl} target="_blank" rel="noreferrer">
                OpenStreetMap route relation
              </a>
              <small>ODbL 1.0 · geometry and state list</small>
            </li>
          </ul>
        </div>
        <div>
          <p className="eyebrow">Checked</p>
          <p>OpenStreetMap · {route.checkedAt}</p>
          <p className="poi-source__note">
            A distance is the summed length of the OSM ways, not a certified
            trail mileage.
          </p>
        </div>
      </footer>
    </article>
  );
}
