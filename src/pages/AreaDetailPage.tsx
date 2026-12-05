import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import Icon from "../components/Icon";
import PageHeader from "../components/PageHeader";
import SourcePhotoFigure from "../components/SourcePhotoFigure";
import { LIST_BY_ID, listShortName, peakListLabel } from "../data/catalogue";
import { formatElevation } from "../lib/format";
import { representativePlacePhoto } from "../lib/placePhoto";
import {
  PEAK_AREA_BY_SLUG,
  isPublisherSection,
  peaksInArea,
} from "../lib/peakAreas";
import { useRecord } from "../state/RecordContext";

const MEMBER_PAGE = 24;

export default function AreaDetailPage() {
  const { slug = "" } = useParams();
  const { units } = useRecord();
  const area = PEAK_AREA_BY_SLUG.get(slug);
  const [visible, setVisible] = useState(MEMBER_PAGE);

  useEffect(() => {
    setVisible(MEMBER_PAGE);
  }, [slug]);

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
  const shown = members.slice(0, visible);
  const highest = members[0];
  const lists = [
    ...new Set(members.flatMap((peak) => peak.listIds ?? [])),
  ]
    .map((id) => LIST_BY_ID.get(id))
    .filter((list) => list !== undefined);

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
      />

      {representativePlacePhoto("summits") ? (
        <div className="peak-photo">
          <SourcePhotoFigure
            photo={representativePlacePhoto("summits")!}
            variant="banner"
          />
        </div>
      ) : null}

      <dl className="peak-facts" aria-label={`${area.name} facts`}>
        <div>
          <dt>Summits</dt>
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

      <section
        className="peak-section peak-section--lead"
        aria-labelledby="range-summits-title"
      >
        <div className="peak-section__head">
          <h2 id="range-summits-title">Summits</h2>
        </div>
        <div className="area-peaks">
          {shown.map((peak) => (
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
        {members.length > visible ? (
          <div className="form-actions">
            <button
              type="button"
              className="button"
              onClick={() => setVisible((count) => count + MEMBER_PAGE)}
            >
              Show {Math.min(MEMBER_PAGE, members.length - visible)} more
            </button>
          </div>
        ) : null}
      </section>

      {lists.length ? (
        <section className="peak-section" aria-labelledby="range-lists-title">
          <div className="peak-section__head">
            <h2 id="range-lists-title">Lists</h2>
            <span>
              {lists.length} {lists.length === 1 ? "list" : "lists"}
            </span>
          </div>
          <div className="peak-sources__links">
            {lists.map((list) => (
              <Link key={list.id} to={`/lists/${list.slug}`}>
                {listShortName(list)} <span aria-hidden="true">→</span>
              </Link>
            ))}
          </div>
        </section>
      ) : null}

      <section className="peak-section" aria-label="Outside Terrane">
        <div className="peak-section__head">
          <h2>Outside Terrane</h2>
        </div>
        <div className="peak-sources__links">
          {!isPublisherSection(area.name) ? (
            <a
              href={`https://www.mountainproject.com/search?q=${encodeURIComponent(area.name)}`}
              target="_blank"
              rel="noreferrer"
            >
              Search Mountain Project <span aria-hidden="true">↗</span>
            </a>
          ) : null}
          <a
            href={`https://en.wikipedia.org/w/index.php?search=${encodeURIComponent(
              `${area.name} mountains`,
            )}`}
            target="_blank"
            rel="noreferrer"
          >
            Search Wikipedia <span aria-hidden="true">↗</span>
          </a>
        </div>
        <p className="page-footnote">
          Membership is every summit whose source records “{area.name}” as its
          range. The centre is the midpoint of the member summits, not a
          surveyed or administrative boundary. Terrane holds no route data.
        </p>
      </section>
    </div>
  );
}
