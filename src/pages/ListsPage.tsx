import { Link } from "react-router-dom";
import Icon from "../components/Icon";
import PageHeader from "../components/PageHeader";
import { LISTS } from "../data/catalogue";
import {
  DISCIPLINE_LISTS,
  disciplinePlaceHref,
} from "../data/disciplineLists";
import { useRecord } from "../state/RecordContext";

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
        description={`${LISTS.length} publisher lists and ${DISCIPLINE_LISTS.length} Terrane discovery collections across sport, bouldering, trad, ice and caves.`}
        aside={
          <div className="status-card">
            <span className="status-card__label">Your record</span>
            <strong>
              {startedCount} of {LISTS.length} started
            </strong>
            <span>Current editions · not official</span>
          </div>
        }
      />

      <section className="discipline-lists" aria-labelledby="discipline-lists-title">
        <div className="discipline-lists__head">
          <p className="eyebrow">Across the disciplines</p>
          <h2 id="discipline-lists-title">More than peak bagging.</h2>
          <p>
            Entry points into the rest of the catalogue. These are Terrane
            discovery collections, not publisher progress lists.
          </p>
        </div>
        <div className="discipline-grid">
          {DISCIPLINE_LISTS.map((list) => (
            <article className="discipline-card" key={list.id}>
              <p className="eyebrow">{list.discipline}</p>
              <h3>{list.title}</h3>
              <p>{list.description}</p>
              <div className="discipline-card__places">
                {list.entries.map((entry) => (
                  <Link
                    key={`${entry.kind}:${entry.slug}`}
                    to={disciplinePlaceHref(entry)}
                    className="discipline-place"
                  >
                    <span>{entry.name}</span>
                    <small>{entry.country}</small>
                  </Link>
                ))}
              </div>
            </article>
          ))}
        </div>
      </section>

      <div className="discipline-lists__head discipline-lists__head--publisher">
        <p className="eyebrow">Publisher lists</p>
        <h2>Sourced peak and route lists.</h2>
        <p>
          Every publisher list keeps its edition, rules and progress. They stay
          the only progress-bearing lists.
        </p>
      </div>

      <div className="list-index">
        {LISTS.map((list) => {
          const progress = progressFor(list.id);
          return (
            <Link to={`/lists/${list.slug}`} className="list-index__row" key={list.id}>
              <div className="list-index__main">
                <p className="eyebrow">
                  {list.publisher} · {list.edition}
                </p>
                <h2>{list.title}</h2>
                <p>{list.description}</p>
                <span className="list-index__meta">
                  {list.objectives.length}{" "}
                  {list.subject === "route" ? "routes" : "peaks"} ·{" "}
                  {progress.started
                    ? `${progress.completed} climbed`
                    : profile
                      ? "Not started"
                      : "Open to browse"}
                </span>
              </div>

              <div className="list-index__progress">
                <span className="list-index__value">
                  {progress.started ? `${progress.percent}%` : "—"}
                </span>
                <span className="list-index__meter" aria-hidden="true">
                  <i style={{ width: `${progress.started ? progress.percent : 0}%` }} />
                </span>
                <small>
                  {progress.started
                    ? `${progress.completed} of ${progress.total}`
                    : `${list.objectives.length} ${
                        list.subject === "route" ? "routes" : "peaks"
                      }`}
                </small>
              </div>

              <Icon name="arrow" size={18} />
            </Link>
          );
        })}
      </div>

      <p className="page-footnote">
        Each publisher list keeps its edition and rules. Discovery collections
        are Terrane selections from the open index, not rankings.{" "}
        <Link to="/collections">Your saved lists</Link> ·{" "}
        <Link to="/about/data">Data and sources</Link>.
      </p>
    </div>
  );
}
