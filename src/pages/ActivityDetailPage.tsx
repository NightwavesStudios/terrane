import { Link, Navigate, useParams } from "react-router-dom";
import Icon from "../components/Icon";
import NearYou from "../components/NearYou";
import PageHeader from "../components/PageHeader";
import {
  activityLabel,
  activityPlaceSummary,
  getActivityPlace,
} from "../data/activityPlaces";

/** One curated activity place: identity, source and access caveat. */
export default function ActivityDetailPage() {
  const { slug = "" } = useParams();
  const place = getActivityPlace(slug);

  if (!place) {
    return <Navigate to="/activities" replace />;
  }

  return (
    <div className="content-page content-page--detail">
      <Link to="/activities" className="back-link">
        <Icon name="arrow" size={15} /> Back to activities
      </Link>

      <PageHeader
        eyebrow={`Activities / ${activityLabel(place.activities[0])}`}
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
            <dt>Activities</dt>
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
          This record is curated identity evidence, not a route guide, a legal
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
