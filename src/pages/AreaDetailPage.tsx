import { Link, useParams } from "react-router-dom";
import Icon from "../components/Icon";
import PageHeader from "../components/PageHeader";
import PlanBlock, { type PlanLink } from "../components/PlanBlock";
import { LIST_BY_ID, listShortName, peakListLabel } from "../data/catalogue";
import { formatElevation } from "../lib/format";
import {
  PEAK_AREA_BY_SLUG,
  isPublisherSection,
  peaksInArea,
} from "../lib/peakAreas";
import { useRecord } from "../state/RecordContext";

export default function AreaDetailPage() {
  const { slug = "" } = useParams();
  const { units } = useRecord();
  const area = PEAK_AREA_BY_SLUG.get(slug);

  if (!area) {
    return (
      <div className="content-page">
        <PageHeader
          eyebrow="Ranges / Not found"
          title={
            <>
              No range <span className="display-italic">record.</span>
            </>
          }
          description={`“${slug}” is not one of the range names the summit sources record. A range needs a recorded name shared by at least two mapped summits.`}
        />
        <Link to="/areas" className="text-link">
          Back to all ranges <span aria-hidden="true">→</span>
        </Link>
      </div>
    );
  }

  const members = peaksInArea(area).sort(
    (a, b) => b.elevationM - a.elevationM,
  );
  const highest = members[0];
  const lists = [
    ...new Set(members.flatMap((peak) => peak.listIds ?? [])),
  ]
    .map((id) => LIST_BY_ID.get(id))
    .filter((list) => list !== undefined);

  const planLinks: PlanLink[] = [];
  if (!isPublisherSection(area.name)) {
    planLinks.push({
      label: "Search Mountain Project",
      href: `https://www.mountainproject.com/search?q=${encodeURIComponent(area.name)}`,
      note: "Area search only; Terrane stores no route data",
    });
  }
  planLinks.push({
    label: "Open the centre on OpenStreetMap",
    href: `https://www.openstreetmap.org/#map=10/${area.center[1]}/${area.center[0]}`,
    note: "Derived centre of the member summits",
  });

  return (
    <div className="content-page content-page--detail">
      <Link to="/areas" className="back-link">
        <Icon name="arrow" size={15} /> Back to ranges
      </Link>

      <PageHeader
        eyebrow={
          isPublisherSection(area.name)
            ? "Ranges / Publisher section"
            : "Ranges / Recorded range"
        }
        title={<>{area.name}.</>}
        description={`${area.count} catalogue summits are recorded under this name.`}
        aside={
          <div className="status-card">
            <span className="status-card__label">Coverage</span>
            <strong>{area.count} peaks</strong>
            <span>
              {area.mapped} mapped · {lists.length}{" "}
              {lists.length === 1 ? "list" : "lists"}
            </span>
          </div>
        }
      />

      <section className="data-card" aria-label="Range facts">
        <p className="eyebrow">Range</p>
        <h2>What the name covers.</h2>
        <dl className="peak-facts">
          <div>
            <dt>Peaks</dt>
            <dd>{area.count}</dd>
          </div>
          <div>
            <dt>Mapped</dt>
            <dd>{area.mapped}</dd>
          </div>
          <div>
            <dt>Highest</dt>
            <dd>{highest?.name ?? "Unknown"}</dd>
          </div>
          <div>
            <dt>Lists</dt>
            <dd>{lists.length}</dd>
          </div>
        </dl>
        <p className="page-footnote">
          Membership is every summit whose source records “{area.name}” as its
          range. The map link uses the extent of member coordinates, not a
          surveyed or administrative boundary.
        </p>
      </section>

      <PlanBlock title="Plan a visit." links={planLinks} />

      <section className="data-card" aria-label="Summits in this range">
        <div className="panel-heading">
          <div>
            <p className="eyebrow">Summits</p>
            <h2>{area.count} in the catalogue.</h2>
          </div>
          <span className="panel-heading__meta">{area.mapped} mapped</span>
        </div>
        <div className="area-peaks">
          {members.map((peak) => (
            <Link
              key={peak.slug}
              to={`/peaks/${peak.slug}`}
              className="area-peak"
            >
              <span>
                <strong>{peak.name}</strong>
                <small>
                  {peakListLabel(peak)} ·{" "}
                  {formatElevation(
                    peak.elevationM,
                    units,
                    peak.elevationFt,
                  )}
                </small>
              </span>
              <Icon name="arrow" size={16} />
            </Link>
          ))}
        </div>
      </section>

      {lists.length ? (
        <section className="data-card" aria-label="Lists holding these peaks">
          <p className="eyebrow">Lists</p>
          <h2>
            {lists.length} publisher {lists.length === 1 ? "list holds" : "lists hold"}{" "}
            these peaks.
          </h2>
          <div className="form-actions">
            {lists.map((list) => (
              <Link key={list.id} to={`/lists/${list.slug}`} className="button">
                {listShortName(list)}
              </Link>
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}
