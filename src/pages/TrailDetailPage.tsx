import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import Icon from "../components/Icon";
import PageHeader from "../components/PageHeader";
import PageMetaTags from "../components/PageMetaTags";
import {
  TRAIL_STATUS_LABELS,
  difficultyLabel,
  fieldLabel,
  trailAccessLabel,
  trailTypeLabel,
  lineSketch,
  loadTrail,
  loadTrailLine,
  trailLengthLabel,
  trailLine,
  type BikeTrail,
} from "../lib/biking";
import { trailPageMeta } from "../lib/siteMeta";

/**
 * One trail page.
 *
 * The record is the whole trail. The page states the facts the source gives:
 * the riding area, the type, the difficulty as the source rates it, the length,
 * the status and the source itself. A field the source does not state reads
 * "Not published" and is never filled in.
 *
 * The small line sketch is the trail's own stored line, drawn without the map
 * layer. No map point is shown: the start point is the first point of the line,
 * not a surveyed trailhead.
 */

function value(text: string | number | null | undefined, unit = ""): string {
  if (text === null || text === undefined || text === "") return "Not published";
  return `${text}${unit}`;
}

function TrailSketch({ trail }: { trail: BikeTrail }) {
  const [line, setLine] = useState<[number, number][] | null>(() =>
    trailLine(trail),
  );
  useEffect(() => {
    let active = true;
    const cached = trailLine(trail);
    setLine(cached);
    if (!cached) {
      loadTrailLine(trail).then((next) => {
        if (active) setLine(next);
      });
    }
    return () => {
      active = false;
    };
  }, [trail]);
  if (!line) return null;
  const path = lineSketch(line);
  if (!path) return null;
  return (
    <section className="data-card" aria-labelledby="trail-line-title">
      <p className="eyebrow">Line</p>
      <h2 id="trail-line-title">The trail on its own</h2>
      <svg
        viewBox="0 0 320 120"
        role="img"
        aria-label={`Stored line of ${trail.name}`}
        style={{ width: "100%", maxWidth: 520, height: "auto", display: "block" }}
      >
        <path
          d={path}
          fill="none"
          stroke="currentColor"
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      <p className="page-footnote">
        {line.length} points, {trailLengthLabel(trail)}. The map layer does not
        draw trail lines yet.
      </p>
    </section>
  );
}

function TrailRecord({ trail }: { trail: BikeTrail }) {
  const facts: [string, string][] = [
    ["Riding area", value(trail.parentArea)],
    ["Region", trail.region],
    ["Country", trail.country],
    ["Trail type", trailTypeLabel(trail.trailType)],
    ["Difficulty", difficultyLabel(trail)],
    ["Length", trailLengthLabel(trail)],
    ["Ascent", value(trail.ascentM, " m")],
    ["Descent", value(trail.descentM, " m")],
    ["Surface", fieldLabel(trail.surface)],
    ["Direction", fieldLabel(trail.direction)],
    ["Status", TRAIL_STATUS_LABELS[trail.status]],
    [
      "Start",
      `${trail.start.lat.toFixed(5)}, ${trail.start.lon.toFixed(5)}`,
    ],
  ];

  return (
    <div className="content-page content-page--detail">
      <PageMetaTags
        meta={trailPageMeta({
          slug: trail.slug,
          name: trail.name,
          region: trail.region,
          country: trail.country,
          summary: trail.summary,
          lat: trail.start.lat,
          lon: trail.start.lon,
        })}
      />
      <nav className="spot-breadcrumbs" aria-label="Breadcrumb">
        <Link to="/cycling">Cycling &amp; Riding</Link>
        <span className="spot-breadcrumbs__part">
          <span className="spot-breadcrumbs__sep" aria-hidden="true">
            ›
          </span>
          <span aria-current="page">{trail.name}</span>
        </span>
      </nav>

      <PageHeader
        eyebrow={`Mountain Biking / ${trail.region}`}
        title={trail.name}
        actions={
          <div className="page-header__badge-row">
            <span className="poi-badge poi-badge--quiet">
              {TRAIL_STATUS_LABELS[trail.status]}
            </span>
            <span className="poi-badge poi-badge--quiet">
              {difficultyLabel(trail)}
            </span>
            <span className="poi-badge poi-badge--quiet">
              {trailLengthLabel(trail)}
            </span>
            <span className="poi-badge poi-badge--quiet">
              {trailAccessLabel(trail)}
            </span>
          </div>
        }
      />

      <section className="data-card" aria-labelledby="trail-facts-title">
        <p className="eyebrow">Trail record</p>
        <h2 id="trail-facts-title">The facts</h2>
        <dl className="peak-facts">
          {facts.map(([label, text]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{text}</dd>
            </div>
          ))}
        </dl>
        <p className="page-footnote">{trail.summary}</p>
      </section>

      <TrailSketch trail={trail} />

      <section className="data-card" aria-labelledby="trail-access-title">
        <p className="eyebrow">Access and source</p>
        <h2 id="trail-access-title">Check before you ride</h2>
        <p className="detail-copy">{trail.accessNote}</p>
        <p className="page-footnote">{trail.statusBasis}</p>
        <div className="form-actions">
          <a
            href={trail.source.url}
            target="_blank"
            rel="noreferrer"
            className="button button--bright"
          >
            {trail.source.name} <span aria-hidden="true">↗</span>
          </a>
          {trail.accessSource && trail.accessSource.url !== trail.source.url ? (
            <a
              href={trail.accessSource.url}
              target="_blank"
              rel="noreferrer"
              className="button"
            >
              {trail.accessSource.name} <span aria-hidden="true">↗</span>
            </a>
          ) : null}
          <Link to="/cycling" className="button">
            All trails
          </Link>
        </div>
        <p className="page-footnote">
          Facts from {trail.source.name}. Licence: {trail.source.licence}. Read
          on {trail.source.retrieved}.
        </p>
      </section>
    </div>
  );
}

export default function TrailDetailPage() {
  const { slug = "" } = useParams();
  const trail = loadTrail(slug);

  if (trail) return <TrailRecord trail={trail} />;

  return (
    <div className="content-page">
      <PageMetaTags
        meta={{
          title: `No trail “${slug}” — Terrane`,
          description: `“${slug}” is not one of the published trails.`,
          path: `/cycling/${slug}`,
          private: true,
        }}
      />
      <PageHeader
        eyebrow="Cycling & Riding / Not found"
        title={
          <>
            No trail <span className="display-italic">record.</span>
          </>
        }
        description={`“${slug}” is not one of the published trails.`}
      />
      <Link to="/cycling" className="text-link">
        <Icon name="arrow" size={16} /> Back to cycling
      </Link>
    </div>
  );
}
