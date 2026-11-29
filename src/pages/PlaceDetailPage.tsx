import { Link, Navigate, useParams } from "react-router-dom";
import Icon from "../components/Icon";
import PageHeader from "../components/PageHeader";
import { getPlace } from "../data/catalogue";
import {
  disciplineLabel,
  placeClimbCount,
  placeGroup,
  placeKindLabel,
} from "../lib/places";

export default function PlaceDetailPage() {
  const { slug } = useParams();
  const place = slug ? getPlace(slug) : undefined;

  if (!place) {
    return (
      <div className="content-page">
        <PageHeader
          eyebrow="Crags / Not found"
          title={
            <>
              No place <span className="display-italic">record.</span>
            </>
          }
          description={`“${slug}” is not in the sourced place catalogue.`}
        />
        <Link to="/crags" className="text-link">
          Back to crags <span aria-hidden="true">→</span>
        </Link>
      </div>
    );
  }

  /* A peak place keeps its canonical /peaks/:slug page. */
  if (place.kind === "peak") {
    return <Navigate to={`/peaks/${place.slug}`} replace />;
  }

  const climbs = placeClimbCount(place);
  const source = place.sources[0];
  const coordinates =
    typeof place.lat === "number" && typeof place.lon === "number"
      ? `${place.lat.toFixed(4)}, ${place.lon.toFixed(4)}`
      : undefined;

  return (
    <div className="content-page content-page--detail place-detail">
      <Link to="/crags" className="back-link">
        <Icon name="arrow" size={15} /> Back to crags
      </Link>

      <PageHeader
        eyebrow={`Crags / ${placeKindLabel(place.kind)}`}
        title={<>{place.name}.</>}
        description={place.summary}
        actions={
          <>
            <Link to="/" className="button button--quiet">
              View on globe
            </Link>
            {source ? (
              <a
                className="button button--quiet"
                href={source.sourceUrl}
                target="_blank"
                rel="noreferrer"
              >
                Open source
              </a>
            ) : null}
          </>
        }
      />

      <div className="place-body">
        <div className="place-main">
          <section className="place-section" aria-labelledby="place-disciplines">
            <div className="place-section__head">
              <p className="eyebrow">Climbing</p>
              <h2 id="place-disciplines">Disciplines</h2>
            </div>
            {place.disciplines.length ? (
              <div className="chip-row">
                {place.disciplines.map((discipline) => (
                  <span className="chip chip--static" key={discipline}>
                    {disciplineLabel(discipline)}
                  </span>
                ))}
              </div>
            ) : (
              <p className="place-muted">
                No discipline tags are recorded for this place yet.
              </p>
            )}
          </section>

          <section className="place-section" aria-labelledby="place-source">
            <div className="place-section__head">
              <p className="eyebrow">Provenance</p>
              <h2 id="place-source">Where this came from</h2>
            </div>
            {source ? (
              <div className="place-source">
                <a
                  href={source.sourceUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="text-link"
                >
                  {source.sourceUrl.replace("https://", "")}
                </a>
                <dl className="place-source__meta">
                  {source.license ? (
                    <div>
                      <dt>Licence</dt>
                      <dd>{source.license}</dd>
                    </div>
                  ) : null}
                  {source.verifiedAt ? (
                    <div>
                      <dt>Checked</dt>
                      <dd>{source.verifiedAt}</dd>
                    </div>
                  ) : null}
                </dl>
                <p className="place-muted">
                  Climb counts and discipline tags are OpenBeta aggregate
                  values. They describe recorded climbs, not conditions or
                  access rights.
                </p>
              </div>
            ) : (
              <p className="place-muted">No source is recorded.</p>
            )}
          </section>
        </div>

        <aside className="place-side">
          <dl className="place-facts">
            <div>
              <dt>Type</dt>
              <dd>{placeKindLabel(place.kind)}</dd>
            </div>
            <div>
              <dt>Destination</dt>
              <dd>{placeGroup(place)}</dd>
            </div>
            <div>
              <dt>Recorded climbs</dt>
              <dd>{climbs !== undefined ? climbs.toLocaleString("en-US") : "—"}</dd>
            </div>
            <div>
              <dt>Coordinates</dt>
              <dd>{coordinates ?? "—"}</dd>
            </div>
          </dl>
        </aside>
      </div>
    </div>
  );
}
