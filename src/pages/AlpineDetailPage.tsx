import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import LocationMap from "../components/LocationMap";
import PageHeader from "../components/PageHeader";
import PageMetaTags from "../components/PageMetaTags";
import { alpinePageMeta } from "../lib/siteMeta";
import {
  loadAlpineObjective,
  loadAlpineRoutes,
  type AlpineObjective,
  type AlpineRoute,
} from "../lib/alpine";
import { formatElevation } from "../lib/format";

/**
 * An alpine objective is a mountain and its documented ascent routes. It has
 * its own page; it does not depend on a summit page.
 */

function elevationLine(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return "Not recorded";
  return `${formatElevation(value, "metric")} (${formatElevation(value, "imperial")})`;
}

function firstAscentLine(value: string | null): string {
  if (!value) return "Not recorded";
  const date = /^\d{4}-\d{2}-\d{2}/.test(value) ? value.slice(0, 10) : value;
  return date;
}

function routeLength(value: number | null): string {
  return value !== null && Number.isFinite(value) && value > 0
    ? `${Math.round(value).toLocaleString("en-US")} m`
    : "";
}

const SOURCE_NAMES: Record<string, string> = {
  wikidata: "Wikidata",
  openbeta: "OpenBeta",
  osm: "OpenStreetMap",
  wikipedia: "Wikipedia",
};

function sourceName(id: string): string {
  return SOURCE_NAMES[id] ?? id;
}

function verificationLabel(value: string): string {
  if (value === "verified") return "Verified";
  if (value === "corroborated") return "Two sources";
  return value;
}

function AlpineRecord({
  objective,
  routes,
}: {
  objective: AlpineObjective;
  routes: AlpineRoute[];
}) {
  const coordinates = `${objective.lat.toFixed(5)}, ${objective.lon.toFixed(5)}`;
  const facts: [string, string][] = [
    ["Country", objective.country],
    ["Region", objective.region || "Not recorded"],
    ["Range", objective.range || "Not recorded"],
    ["Coordinates", coordinates],
    ["Elevation", elevationLine(objective.elevation)],
    ["Prominence", elevationLine(objective.prominence)],
    ["First ascent", firstAscentLine(objective.firstAscent)],
    ["Verification", verificationLabel(objective.verification)],
    ["Documented routes", String(objective.routes)],
  ];

  return (
    <div className="content-page content-page--detail">
      <PageMetaTags
        meta={alpinePageMeta({
          slug: objective.slug,
          name: objective.name,
          country: objective.country,
          region: objective.region,
          lat: objective.lat,
          lon: objective.lon,
          elevation: objective.elevation,
        })}
      />
      <nav className="spot-breadcrumbs" aria-label="Breadcrumb">
        <Link to="/climbing">Climbing</Link>
        <span className="spot-breadcrumbs__part">
          <span className="spot-breadcrumbs__sep" aria-hidden="true">
            ›
          </span>
          <span aria-current="page">{objective.name}</span>
        </span>
      </nav>

      <PageHeader
        eyebrow="Climbing / Alpine objective"
        title={objective.name}
        actions={
          <div className="page-header__badge-row">
            <span className="poi-badge poi-badge--quiet">
              {verificationLabel(objective.verification)}
            </span>
          </div>
        }
      />

      <LocationMap
        lat={objective.lat}
        lon={objective.lon}
        label={objective.name}
        caption={`Alpine objective · ${objective.country}`}
      />

      <section className="data-card" aria-labelledby="alpine-facts-title">
        <p className="eyebrow">Alpine record</p>
        <h2 id="alpine-facts-title">Where it is</h2>
        <dl className="peak-facts">
          {facts.map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd
                className={
                  label === "Coordinates" ? "peak-facts__coordinates" : undefined
                }
              >
                {value}
              </dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="data-card" aria-labelledby="alpine-routes-title">
        <p className="eyebrow">Routes</p>
        <h2 id="alpine-routes-title">
          {routes.length
            ? `${routes.length} documented route${routes.length === 1 ? "" : "s"}`
            : "No route is documented yet."}
        </h2>
        {routes.length ? (
          <div className="spot-children">
            {routes.map((route) => {
              const details = [
                route.grade
                  ? `${route.grade}${route.gradeSystem ? ` · ${route.gradeSystem}` : ""}`
                  : "",
                routeLength(route.lengthM),
                route.styles?.length ? route.styles.join(" · ") : "",
                route.firstAscent ? `First ascent: ${route.firstAscent}` : "",
              ].filter(Boolean);
              return (
                <div className="spot-child" key={route.id}>
                  <div>
                    <p className="eyebrow">{route.type || "Route"}</p>
                    <h3>{route.name}</h3>
                    <p>{details.join(" · ") || "No grade or length recorded"}</p>
                  </div>
                  <span className="spot-child__meta">
                    {route.verification || "Source route"}
                    {route.link ? (
                      <>
                        <br />
                        <small>Source page</small>
                      </>
                    ) : null}
                  </span>
                  {route.link ? (
                    <a
                      href={route.link}
                      target="_blank"
                      rel="noreferrer"
                      aria-label={`Open the source for ${route.name}`}
                    >
                      <span aria-hidden="true">↗</span>
                    </a>
                  ) : null}
                </div>
              );
            })}
          </div>
        ) : null}
      </section>

      <section className="data-card" aria-labelledby="alpine-sources-title">
        <p className="eyebrow">Sources</p>
        <h2 id="alpine-sources-title">Check the source</h2>
        <div className="form-actions">
          {objective.wikipedia ? (
            <a
              href={objective.wikipedia}
              target="_blank"
              rel="noreferrer"
              className="button button--bright"
            >
              Wikipedia article <span aria-hidden="true">↗</span>
            </a>
          ) : null}
          {objective.qid ? (
            <a
              href={`https://www.wikidata.org/wiki/${objective.qid}`}
              target="_blank"
              rel="noreferrer"
              className="button"
            >
              Wikidata {objective.qid} <span aria-hidden="true">↗</span>
            </a>
          ) : null}
          <Link to="/explore?category=climbing" className="button">
            Show on the globe
          </Link>
        </div>
        <p className="page-footnote">
          {objective.sources.length
            ? `Source: ${objective.sources.map(sourceName).join(" · ")}.`
            : "No source is recorded for this objective."}
        </p>
      </section>
    </div>
  );
}

export default function AlpineDetailPage() {
  const { slug = "" } = useParams();
  const [objective, setObjective] = useState<AlpineObjective | null>(null);
  const [routes, setRoutes] = useState<AlpineRoute[]>([]);
  const [lookup, setLookup] = useState<"loading" | "ready" | "missing">(
    "loading",
  );

  useEffect(() => {
    let cancelled = false;
    setObjective(null);
    setRoutes([]);
    setLookup("loading");
    loadAlpineObjective(slug)
      .then(async (found) => {
        if (cancelled) return;
        if (!found) {
          setLookup("missing");
          return;
        }
        setObjective(found);
        setLookup("ready");
        try {
          const documented = await loadAlpineRoutes(found.slug);
          if (!cancelled) setRoutes(documented);
        } catch {
          if (!cancelled) setRoutes([]);
        }
      })
      .catch(() => {
        if (!cancelled) setLookup("missing");
      });
    return () => {
      cancelled = true;
    };
  }, [slug]);

  if (objective) {
    return <AlpineRecord objective={objective} routes={routes} />;
  }

  if (lookup === "loading") {
    return (
      <div className="content-page" aria-busy="true">
        <PageMetaTags
          meta={{
            title: `Reading “${slug}” — Terrane`,
            description: `Looking up the alpine objective “${slug}”.`,
            path: `/alpine/${slug}`,
            private: true,
          }}
        />
        <PageHeader
          eyebrow="Climbing / Alpine objective / Loading"
          title={
            <>
              Reading the <span className="display-italic">mountain.</span>
            </>
          }
          description={`Looking up “${slug}”.`}
        />
      </div>
    );
  }

  return (
    <div className="content-page">
      <PageMetaTags
        meta={{
          title: `No alpine objective “${slug}” — Terrane`,
          description: `“${slug}” is not one of the published alpine objectives.`,
          path: `/alpine/${slug}`,
          private: true,
        }}
      />
      <PageHeader
        eyebrow="Climbing / Alpine objective / Not found"
        title={
          <>
            No alpine <span className="display-italic">record.</span>
          </>
        }
        description={`“${slug}” is not one of the published alpine objectives.`}
      />
      <Link to="/climbing" className="text-link">
        Back to climbing <span aria-hidden="true">→</span>
      </Link>
    </div>
  );
}
