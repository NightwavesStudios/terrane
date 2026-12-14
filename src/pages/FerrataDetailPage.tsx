import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import LocationMap from "../components/LocationMap";
import PageHeader from "../components/PageHeader";
import PageMetaTags from "../components/PageMetaTags";
import { ferrataPageMeta } from "../lib/siteMeta";
import {
  FERRATA_SOURCES,
  loadFerrataRoute,
  type FerrataRoute,
} from "../lib/ferrata";

/**
 * A via ferrata is one protected route, so this page is the record itself:
 * no child list, no route inventory, no invented grade or access claim.
 */

interface SourceInfo {
  id?: string;
  name?: string;
  licence?: string;
  licence_url?: string;
  licenceUrl?: string;
  attribution?: string;
}

const SOURCES = FERRATA_SOURCES as unknown as readonly SourceInfo[];

function verificationLabel(value: FerrataRoute["verification"]): string {
  return value === "verified" ? "Verified" : "Two sources";
}

function metres(value: number | null): string {
  if (value === null || !Number.isFinite(value) || value <= 0) {
    return "Not recorded";
  }
  return `${Math.round(value).toLocaleString("en-US")} m`;
}

function FerrataRecord({ route }: { route: FerrataRoute }) {
  const coordinates = `${route.lat.toFixed(5)}, ${route.lon.toFixed(5)}`;
  const osmHref = route.osm
    ? `https://www.openstreetmap.org/${route.osm.type}/${route.osm.id}`
    : null;
  const sourceLinks = route.sources.map((id) => {
    const source = SOURCES.find((entry) => entry.id === id);
    return {
      id,
      name: source?.name ?? id,
      licence: source?.licence ?? "",
      href: source?.licence_url ?? source?.licenceUrl ?? null,
      attribution: source?.attribution ?? "",
    };
  });
  const facts: [string, string][] = [
    ["Country", route.country],
    ["Region", route.region || "Not recorded"],
    ["Coordinates", coordinates],
    ["Length", metres(route.lengthM)],
    [
      "Grade",
      route.grade ? `${route.grade.raw} · ${route.grade.system}` : "Not recorded",
    ],
  ];
  if (route.pointNote) facts.push(["Point", route.pointNote]);
  if (route.lengthText) facts.push(["Length (source)", route.lengthText]);
  if (route.elevationGainM !== null) {
    facts.push(["Elevation gain", metres(route.elevationGainM)]);
  }
  if (route.durationText) facts.push(["Duration", route.durationText]);
  if (route.guided !== null) {
    facts.push(["Guided", route.guided ? "Guided only" : "Self-guided"]);
  }
  if (route.fee) facts.push(["Fee", route.fee]);
  if (route.minimumAge !== null) {
    facts.push(["Minimum age", `${route.minimumAge}`]);
  }
  if (route.season) facts.push(["Season", route.season]);
  if (route.status) facts.push(["Status", route.status]);
  if (route.operator) facts.push(["Operator", route.operator]);
  if (route.features?.length) {
    facts.push(["Features", route.features.join(" · ")]);
  }

  return (
    <div className="content-page content-page--detail">
      <PageMetaTags
        meta={ferrataPageMeta({
          slug: route.slug,
          name: route.name,
          country: route.country,
          region: route.region,
          lat: route.lat,
          lon: route.lon,
          grade: route.grade,
          lengthM: route.lengthM,
        })}
      />
      <nav className="spot-breadcrumbs" aria-label="Breadcrumb">
        <Link to="/climbing">Climbing</Link>
        <span className="spot-breadcrumbs__part">
          <span className="spot-breadcrumbs__sep" aria-hidden="true">
            ›
          </span>
          <span aria-current="page">{route.name}</span>
        </span>
      </nav>

      <PageHeader
        eyebrow="Climbing / Via ferrata"
        title={route.name}
        actions={
          <div className="page-header__badge-row">
            <span className="poi-badge poi-badge--quiet">
              {verificationLabel(route.verification)}
            </span>
            {route.pointBasis === "entrance" ? (
              <span className="poi-badge poi-badge--quiet">Entrance point</span>
            ) : null}
          </div>
        }
      />

      <LocationMap
        lat={route.lat}
        lon={route.lon}
        label={route.name}
        caption={`Mapped protected route · ${route.country}`}
      />

      <section className="data-card" aria-labelledby="ferrata-facts-title">
        <p className="eyebrow">Via ferrata record</p>
        <h2 id="ferrata-facts-title">Where it is</h2>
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

      <section className="data-card" aria-labelledby="ferrata-about-title">
        <p className="eyebrow">The route</p>
        <div className="poi-section-head">
          <h2 id="ferrata-about-title">About this route</h2>
          <span className="poi-badge poi-badge--quiet">From the source</span>
        </div>
        {route.description ? (
          <p className="detail-copy">{route.description}</p>
        ) : (
          <p className="detail-copy">
            A protected route in {route.country}. The source has no written
            description for it.
          </p>
        )}
        {route.access ? (
          <>
            <h3>Access</h3>
            <p>{route.access}</p>
          </>
        ) : null}
        <p className="poi-about__pending">
          A mapped line is not a safety check. Confirm the grade, equipment and
          closures with a current guide before you go.
        </p>

      </section>

      <section className="data-card" aria-labelledby="ferrata-links-title">
        <p className="eyebrow">Links</p>
        <h2 id="ferrata-links-title">Check the source</h2>
        <div className="form-actions">
          {osmHref ? (
            <a
              href={osmHref}
              target="_blank"
              rel="noreferrer"
              className="button button--bright"
            >
              OpenStreetMap element <span aria-hidden="true">↗</span>
            </a>
          ) : null}
          {route.links.map((link) => (
            <a
              key={link.url}
              href={link.url}
              target="_blank"
              rel="noreferrer"
              className="button button--bright"
            >
              {link.provider} <span aria-hidden="true">↗</span>
            </a>
          ))}
          {sourceLinks.map((source) =>
            source.href ? (
              <a
                key={`${source.id}-${source.href}`}
                href={source.href}
                target="_blank"
                rel="noreferrer"
                className="button"
              >
                {source.name} <span aria-hidden="true">↗</span>
              </a>
            ) : null,
          )}
          <Link to="/explore?category=climbing" className="button">
            Show on the globe
          </Link>
        </div>
        <p className="page-footnote">
          {sourceLinks.length
            ? sourceLinks
                .map((source) =>
                  [source.name, source.licence, source.attribution]
                    .filter(Boolean)
                    .join(" · "),
                )
                .join(" | ")
            : "No external source is recorded for this route."}
        </p>
      </section>
    </div>
  );
}

export default function FerrataDetailPage() {
  const { slug = "" } = useParams();
  const [route, setRoute] = useState<FerrataRoute | null>(null);
  const [lookup, setLookup] = useState<"loading" | "ready" | "missing">(
    "loading",
  );

  useEffect(() => {
    let cancelled = false;
    setRoute(null);
    setLookup("loading");
    loadFerrataRoute(slug)
      .then((found) => {
        if (cancelled) return;
        setRoute(found ?? null);
        setLookup(found ? "ready" : "missing");
      })
      .catch(() => {
        if (!cancelled) setLookup("missing");
      });
    return () => {
      cancelled = true;
    };
  }, [slug]);

  if (route) return <FerrataRecord route={route} />;

  if (lookup === "loading") {
    return (
      <div className="content-page" aria-busy="true">
        <PageMetaTags
          meta={{
            title: `Reading “${slug}” — Terrane`,
            description: `Looking up the via ferrata route “${slug}”.`,
            path: `/ferrata/${slug}`,
            private: true,
          }}
        />
        <PageHeader
          eyebrow="Climbing / Via ferrata / Loading"
          title={
            <>
              Reading the <span className="display-italic">route.</span>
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
          title: `No via ferrata “${slug}” — Terrane`,
          description: `“${slug}” is not one of the published via ferrata routes.`,
          path: `/ferrata/${slug}`,
          private: true,
        }}
      />
      <PageHeader
        eyebrow="Climbing / Via ferrata / Not found"
        title={
          <>
            No via ferrata <span className="display-italic">record.</span>
          </>
        }
        description={`“${slug}” is not one of the published via ferrata routes.`}
      />
      <Link to="/climbing" className="text-link">
        Back to climbing <span aria-hidden="true">→</span>
      </Link>
    </div>
  );
}
