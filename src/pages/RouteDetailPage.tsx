import { Link, useParams } from "react-router-dom";
import Icon from "../components/Icon";
import PageHeader from "../components/PageHeader";
import { getPlace, OBJECTIVE_BY_SLUG } from "../data/catalogue";
import { disciplineLabel } from "../lib/disciplines";
import { freshnessFor, freshnessLabel } from "../lib/freshness";

/**
 * A route objective is an experience, not a place. The source inventory
 * publishes a route and its wall, not a line, so this page locates the
 * objective without pretending to map the climb.
 */
export default function RouteDetailPage() {
  const { slug = "" } = useParams();
  const objective = OBJECTIVE_BY_SLUG.get(slug);

  if (!objective || objective.kind !== "route") {
    return (
      <div className="content-page content-page--detail">
        <Link to="/discover" className="back-link">
          <Icon name="arrow" size={15} /> Back to discovery
        </Link>
        <PageHeader
          eyebrow="Discover / Route objective"
          title={<>That objective is not in the index.</>}
          description="The route may have been retired, or the link may be incomplete. Browse the experience index for a published objective."
          actions={
            <Link to="/discover" className="button">
              Open discover
            </Link>
          }
        />
      </div>
    );
  }

  const place = getPlace(objective.placeSlug);
  const source = objective.sources[0];
  const wall =
    typeof objective.facts?.wall === "string"
      ? objective.facts.wall
      : "Wall not recorded";
  const routeType =
    typeof objective.facts?.routeType === "string"
      ? objective.facts.routeType
      : "Route";
  const coordinates =
    typeof place?.lat === "number" && typeof place?.lon === "number"
      ? `${place.lat.toFixed(4)}, ${place.lon.toFixed(4)}`
      : "Unknown";

  return (
    <div className="content-page content-page--detail">
      <Link to={`/places/${objective.placeSlug}`} className="back-link">
        <Icon name="arrow" size={15} /> Back to {place?.name ?? "the wall"}
      </Link>

      <PageHeader
        eyebrow="Discover / Route objective"
        title={<>{objective.name}.</>}
        description={`${objective.grade ?? "Grade not recorded"} on ${wall}. ${
          place?.name ?? "The parent wall"
        } is the canonical place; this objective records the route and its source.`}
        actions={
          <Link
            to={`/log?objective=${encodeURIComponent(objective.slug)}`}
            className="button button--bright"
          >
            <Icon name="plus" size={15} /> Log a climb
          </Link>
        }
        aside={
          <div className="status-card">
            <span className="status-card__label">Record</span>
            <strong>Route objective</strong>
            <span>Source-supported. The route line is not mapped.</span>
          </div>
        }
      />

      <section className="data-card" aria-labelledby="route-facts-title">
        <p className="eyebrow">Objective</p>
        <h2 id="route-facts-title">What is known.</h2>
        <dl className="peak-facts">
          <div>
            <dt>Grade</dt>
            <dd>{objective.grade ?? "Grade not recorded"}</dd>
          </div>
          <div>
            <dt>Wall</dt>
            <dd>{wall}</dd>
          </div>
          <div>
            <dt>Type</dt>
            <dd>{routeType}</dd>
          </div>
          <div>
            <dt>Disciplines</dt>
            <dd>
              {objective.disciplines.length
                ? objective.disciplines.map(disciplineLabel).join(" · ")
                : "Unknown"}
            </dd>
          </div>
          <div>
            <dt>Parent place</dt>
            <dd>
              <Link to={`/places/${objective.placeSlug}`} className="text-link">
                {place?.name ?? objective.placeSlug}
              </Link>
            </dd>
          </div>
          <div>
            <dt>Wall coordinates</dt>
            <dd>{coordinates}</dd>
          </div>
        </dl>
      </section>

      <section className="data-card" aria-labelledby="route-line-title">
        <p className="eyebrow">Route line</p>
        <h2 id="route-line-title">Line not mapped.</h2>
        <p className="detail-copy">
          The source inventory records the route name, grade and wall. It does
          not publish a route line, so Terrane places the objective at its wall
          and leaves the line unmapped rather than inventing geometry.
        </p>
      </section>

      {source ? (
        <section className="data-card" aria-labelledby="route-source-title">
          <p className="eyebrow">Source</p>
          <h2 id="route-source-title">Where this comes from.</h2>
          <table className="source-table">
            <thead>
              <tr>
                <th scope="col">Source</th>
                <th scope="col">Kind</th>
                <th scope="col">Licence / checked</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <th scope="row">
                  <a
                    href={source.sourceUrl}
                    target="_blank"
                    rel="noreferrer"
                  >
                    {source.label ?? source.sourceUrl}
                  </a>
                </th>
                <td data-label="Kind">{source.kind ?? "Source"}</td>
                <td data-label="Licence">
                  {source.license ?? "Licence not stated"}
                  <br />
                  <small>
                    {source.verifiedAt
                      ? `Checked ${source.verifiedAt} · `
                      : ""}
                    {freshnessLabel(freshnessFor(source.verifiedAt))}
                  </small>
                </td>
              </tr>
            </tbody>
          </table>
        </section>
      ) : null}

      <p className="page-footnote">
        This is a source-supported objective, not a field check or a route
        topo. Access and conditions can change; verify with the land manager
        before climbing.
      </p>
    </div>
  );
}
