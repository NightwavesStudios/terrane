import { Link, useSearchParams } from "react-router-dom";
import Icon from "../components/Icon";
import PageHeader from "../components/PageHeader";
import { LISTS } from "../data/catalogue";
import {
  DISCIPLINE_LISTS,
  disciplinePlaceHref,
} from "../data/disciplineLists";
import { DISCIPLINE_FAMILIES, type DisciplineFamily } from "../lib/disciplines";
import { useRecord } from "../state/RecordContext";
import type { CatalogueList } from "../types/catalogue";

type FamilyId = DisciplineFamily["id"];

/** Publisher lists sit under the family their subject is sourced from. */
function publisherFamily(list: CatalogueList): FamilyId {
  return list.subject === "route" ? "rock" : "alpine";
}

const DEFAULT_TAB: FamilyId = "alpine";
const DEFAULT_FAMILY =
  DISCIPLINE_FAMILIES.find((family) => family.id === DEFAULT_TAB) ??
  DISCIPLINE_FAMILIES[0];

export default function ListsPage() {
  const { profile, progressFor } = useRecord();
  const startedCount = LISTS.filter((list) => progressFor(list.id).started).length;
  const [params, setParams] = useSearchParams();
  const requested = params.get("tab");
  const active =
    DISCIPLINE_FAMILIES.find((family) => family.id === requested) ??
    DEFAULT_FAMILY;
  const collections = DISCIPLINE_LISTS.filter(
    (list) => list.family === active.id,
  );
  const publisherLists = LISTS.filter(
    (list) => publisherFamily(list) === active.id,
  );

  function selectTab(next: FamilyId) {
    const nextParams = new URLSearchParams(params);
    nextParams.set("tab", next);
    setParams(nextParams, { replace: true });
  }

  return (
    <div className="content-page">
      <PageHeader
        eyebrow="Lists"
        title={
          <>
            The climbing <span className="display-italic">lists.</span>
          </>
        }
        description={`${LISTS.length} publisher lists and ${DISCIPLINE_LISTS.length} Terrane discovery collections.`}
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

      <section className="catalogue-kinds" aria-label="Discipline">
        <div className="catalogue-kinds__row">
          {DISCIPLINE_FAMILIES.map((family) => {
            const isActive = family.id === active.id;
            return (
              <button
                key={family.id}
                type="button"
                className={`type-tab${isActive ? " type-tab--active" : ""}`}
                aria-pressed={isActive}
                onClick={() => selectTab(family.id)}
              >
                {family.label}
              </button>
            );
          })}
        </div>
      </section>

      <section
        className="discipline-lists"
        aria-label={`${active.label} lists`}
      >
        {collections.length ? (
          <div className="discipline-grid">
            {collections.map((list) => (
              <article className="discipline-card" key={list.id}>
                {collections.length > 1 ? (
                  <p className="eyebrow">{list.discipline}</p>
                ) : null}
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
        ) : null}

        {publisherLists.length ? (
          <div className="lists-panel">
            <p className="eyebrow">Publisher lists</p>
            <p className="catalogue-kinds__note">
              Every publisher list keeps its edition, rules and progress.
            </p>
            <div className="list-index">
              {publisherLists.map((list) => {
                const progress = progressFor(list.id);
                return (
                  <Link
                    to={`/lists/${list.slug}`}
                    className="list-index__row"
                    key={list.id}
                  >
                    <div className="list-index__main">
                      <p className="eyebrow">
                        {list.publisher} · {list.edition}
                      </p>
                      <h2>{list.title}</h2>
                      <p>{list.description}</p>
                      <span className="list-index__meta">
                        {progress.started
                          ? "In progress"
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
                        <i
                          style={{
                            width: `${progress.started ? progress.percent : 0}%`,
                          }}
                        />
                      </span>
                      <small>
                        {progress.started
                          ? `${progress.completed} of ${progress.total}`
                          : null}
                      </small>
                    </div>

                    <Icon name="arrow" size={18} />
                  </Link>
                );
              })}
            </div>
          </div>
        ) : null}
      </section>

      <p className="page-footnote">
        <Link to="/collections">Saved lists</Link> ·{" "}
        <Link to="/about/data">Data and sources</Link>.
      </p>
    </div>
  );
}
