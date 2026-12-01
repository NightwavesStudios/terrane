import { Link } from "react-router-dom";
import Icon from "../components/Icon";
import PageHeader from "../components/PageHeader";
import { LISTS, PEAKS } from "../data/catalogue";
import { useRecord } from "../state/RecordContext";

const PEAK_LIST_COUNT = LISTS.filter((list) => list.subject === "peak").length;
const ROUTE_LIST_COUNT = LISTS.length - PEAK_LIST_COUNT;
const MEMBERSHIPS = LISTS.reduce(
  (total, list) => total + list.objectives.length,
  0,
);

export default function ListsPage() {
  const { profile, progressFor } = useRecord();
  const startedCount = LISTS.filter((list) => progressFor(list.id).started).length;

  return (
    <div className="content-page">
      <PageHeader
        eyebrow="Lists"
        title={
          <>
            The climbing <span className="display-italic">lists.</span>
          </>
        }
        description={`${LISTS.length} publisher lists, each with its edition, rules and progress.`}
        aside={
          <div className="status-card">
            <span className="status-card__label">
              {profile ? "Your record" : "The catalogue"}
            </span>
            <strong>
              {profile
                ? `${startedCount} of ${LISTS.length} started`
                : `${PEAK_LIST_COUNT} peak · ${ROUTE_LIST_COUNT} route`}
            </strong>
            <span>
              {profile
                ? "Current editions · not official"
                : `${PEAKS.length.toLocaleString("en-US")} summits · ${MEMBERSHIPS.toLocaleString("en-US")} memberships`}
            </span>
          </div>
        }
      />

      <section aria-label="Publisher lists">
        <div className="list-index">
          {LISTS.map((list) => {
            const progress = progressFor(list.id);
            const unit = list.subject === "route" ? "routes" : "peaks";
            return (
              <Link
                to={`/lists/${list.slug}`}
                className={`list-index__row${progress.started ? "" : " list-index__row--browse"}`}
                key={list.id}
              >
                <div className="list-index__main">
                  <p className="eyebrow">
                    {list.publisher} · {list.edition}
                  </p>
                  <h2>{list.title}</h2>
                  <p>{list.description}</p>
                  <span className="list-index__meta">
                    {list.objectives.length} {unit}
                    {progress.started
                      ? null
                      : ` · ${profile ? "Not started" : "Open to browse"}`}
                  </span>
                </div>

                {progress.started ? (
                  <div className="list-index__progress">
                    <span className="list-index__value">{progress.percent}%</span>
                    <span className="list-index__meter" aria-hidden="true">
                      <i style={{ width: `${progress.percent}%` }} />
                    </span>
                    <small>
                      {progress.completed} of {progress.total}
                    </small>
                  </div>
                ) : null}

                <Icon name="arrow" size={18} />
              </Link>
            );
          })}
        </div>
      </section>

      <p className="page-footnote">
        <Link to="/collections">Saved lists</Link> ·{" "}
        <Link to="/about/data">Data and sources</Link>.
      </p>
    </div>
  );
}
