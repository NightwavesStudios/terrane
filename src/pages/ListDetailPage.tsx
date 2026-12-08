import { Link, useParams } from "react-router-dom";
import Icon from "../components/Icon";
import PageHeader from "../components/PageHeader";
import PeakTable from "../components/PeakTable";
import RouteTable from "../components/RouteTable";
import { getList } from "../data/catalogue";
import { useRecord } from "../state/RecordContext";

export default function ListDetailPage() {
  const { slug } = useParams();
  const list = slug ? getList(slug) : undefined;
  const { units } = useRecord();

  if (!list) {
    return (
      <div className="content-page">
        <PageHeader
          eyebrow="Lists / Not found"
          title={
            <>
              No list <span className="display-italic">record.</span>
            </>
          }
          description={`“${slug}” is not a published list. Only complete lists are shown.`}
        />
        <Link to="/places" className="text-link">
          Back to places <span aria-hidden="true">→</span>
        </Link>
      </div>
    );
  }

  const isRoute = list.subject === "route";
  const peaks = isRoute ? [] : list.peaks;
  const memberCount = isRoute ? list.objectives.length : peaks.length;
  /* A publisher list is larger than the verified subset Terrane publishes. The
     heading names the published count rather than claiming it is the whole
     official roster. */
  const memberHeading = isRoute
    ? `All ${memberCount} routes`
    : `${memberCount} published ${memberCount === 1 ? "peak" : "peaks"}`;
  const backTo = isRoute ? "/places" : "/summits";
  const backLabel = isRoute ? "places" : "summits";

  return (
    <div className="content-page content-page--detail">
      <Link to={backTo} className="back-link">
        <Icon name="arrow" size={15} /> Back to {backLabel}
      </Link>

      <PageHeader
        eyebrow={`Lists / ${list.publisher}`}
        title={<>{list.title}.</>}
        description={list.description}
      />

      <details className="list-notes" open>
        <summary>
          <span>Rules &amp; source</span>
          <small>{list.publisher}</small>
        </summary>
        <div className="list-notes__body">
          <div>
            <p className="eyebrow">Rules</p>
            <p>{list.rules}</p>
          </div>
          <div>
            <p className="eyebrow">Source</p>
            <p>
              <a href={list.sourceUrl} target="_blank" rel="noreferrer">
                {list.publisher} · {list.edition}
              </a>
              .
            </p>
          </div>
        </div>
      </details>

      <section className="record-panel" aria-labelledby="list-peaks-title">
        <div className="panel-heading">
          <div>
            <p className="eyebrow">The list</p>
            <h2 id="list-peaks-title">{memberHeading}</h2>
          </div>
          <span className="panel-heading__meta">Source-checked</span>
        </div>
        {isRoute ? (
          <RouteTable objectives={list.objectives} />
        ) : peaks.length ? (
          <PeakTable peaks={peaks} units={units} />
        ) : (
          <p className="detail-copy">
            This publisher record has no mapped member in the summit catalogue.
            The list remains available as a publisher record rather than an
            invented set of places.
          </p>
        )}
      </section>

      <p className="page-footnote">
        Terrane is not the official record and does not grant membership or a
        finisher number. Check the publisher&apos;s current rules before planning
        a visit.
      </p>
    </div>
  );
}
