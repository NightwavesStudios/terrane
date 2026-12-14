import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import Icon from "../components/Icon";
import LocationMap from "../components/LocationMap";
import PageHeader from "../components/PageHeader";
import PageMetaTags from "../components/PageMetaTags";
import { cavePageMeta } from "../lib/siteMeta";
import {
  CAVE_ACTIVITY_LABELS,
  CAVING_ACTIVITIES,
  caveAccessSummary,
  caveMapPoint,
  caveSeason,
  loadCave,
  type Cave,
  type CaveExperience,
} from "../lib/caving";

/**
 * One cave page.
 *
 * The record is the cave. The tours inside it are listed as experiences, each
 * with the operator's own link, the published duration and the season. Nothing
 * here is inferred: a blank field stays blank.
 */

function minutes(value: number | null): string {
  if (!value || !Number.isFinite(value)) return "Not published";
  if (value < 60) return `${value} min`;
  const hours = value / 60;
  return Number.isInteger(hours)
    ? `${hours} ${hours === 1 ? "hour" : "hours"}`
    : `${Math.floor(hours)} h ${value % 60} min`;
}

function accessLabel(experience: CaveExperience): string {
  return experience.access === "guided" ? "Guided" : "Self-guided";
}

function ExperienceCard({ experience }: { experience: CaveExperience }) {
  const details: [string, string][] = [
    ["Access", accessLabel(experience)],
    ["Operator", experience.operator],
    ["Duration", minutes(experience.durationMin)],
  ];
  if (experience.season) details.push(["Season", experience.season]);
  if (experience.accessibility) {
    details.push(["Accessibility", experience.accessibility]);
  }
  if (experience.restrictions) {
    details.push(["Know before you go", experience.restrictions]);
  }

  return (
    <section className="data-card">
      <div className="poi-section-head">
        <h3>{experience.name}</h3>
        <span className="poi-badge poi-badge--quiet">{accessLabel(experience)}</span>
      </div>
      <dl className="peak-facts">
        {details.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      <div className="form-actions">
        <a
          href={experience.url}
          target="_blank"
          rel="noreferrer"
          className="button"
        >
          {experience.operator} <span aria-hidden="true">↗</span>
        </a>
      </div>
    </section>
  );
}

function CaveRecord({ cave }: { cave: Cave }) {
  const point = caveMapPoint(cave);
  const activities = CAVING_ACTIVITIES.filter((activity) =>
    cave.activities.includes(activity),
  ).map((activity) => CAVE_ACTIVITY_LABELS[activity]);

  const facts: [string, string][] = [
    ["Country", cave.country],
    ["Region", cave.region],
    ["Cave type", cave.caveType],
    ["Operator", cave.operator],
    ["Access", caveAccessSummary(cave)],
    ["Season", caveSeason(cave)],
    ["Last checked", cave.lastVerified],
  ];

  return (
    <div className="content-page content-page--detail">
      <PageMetaTags
        meta={cavePageMeta({
          slug: cave.slug,
          name: cave.name,
          country: cave.country,
          region: cave.region,
          caveType: cave.caveType,
          description: cave.description,
          lat: cave.coordinates?.lat ?? null,
          lon: cave.coordinates?.lon ?? null,
        })}
      />
      <nav className="spot-breadcrumbs" aria-label="Breadcrumb">
        <Link to="/places?group=caving">Caving</Link>
        <span className="spot-breadcrumbs__part">
          <span className="spot-breadcrumbs__sep" aria-hidden="true">
            ›
          </span>
          <span aria-current="page">{cave.name}</span>
        </span>
      </nav>

      <PageHeader
        eyebrow={`Caving / ${activities.join(" and ")}`}
        title={cave.name}
        actions={
          <div className="page-header__badge-row">
            <span className="poi-badge poi-badge--quiet">Verified</span>
            {cave.activities.map((activity) => (
              <span key={activity} className="poi-badge poi-badge--quiet">
                {CAVE_ACTIVITY_LABELS[activity]}
              </span>
            ))}
          </div>
        }
      />

      {point ? (
        <LocationMap
          lat={point.lat}
          lon={point.lon}
          label={cave.name}
          caption={`Public visitor point · ${cave.country}`}
        />
      ) : null}

      <section className="data-card" aria-labelledby="cave-facts-title">
        <p className="eyebrow">Cave record</p>
        <h2 id="cave-facts-title">Where it is</h2>
        <dl className="peak-facts">
          {facts.map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
        {cave.coordinates ? (
          <p className="page-footnote">
            The map shows {cave.coordinates.basis}
            {cave.coordinates.label ? `: ${cave.coordinates.label}` : ""}.
          </p>
        ) : null}
      </section>

      <section className="data-card" aria-labelledby="cave-about-title">
        <p className="eyebrow">The cave</p>
        <h2 id="cave-about-title">About this cave</h2>
        <p className="detail-copy">{cave.description}</p>
        <p className="poi-about__pending">
          Check the operator's page before you travel. Tours close for weather,
          for bat roosts and for maintenance.
        </p>
      </section>

      <section aria-labelledby="cave-experiences-title">
        <div className="poi-section-head">
          <h2 id="cave-experiences-title">Visit experiences</h2>
          <span className="poi-badge poi-badge--quiet">
            {cave.experiences.length}{" "}
            {cave.experiences.length === 1 ? "experience" : "experiences"}
          </span>
        </div>
        {cave.experiences.map((experience) => (
          <ExperienceCard key={experience.id} experience={experience} />
        ))}
      </section>

      <section className="data-card" aria-labelledby="cave-source-title">
        <p className="eyebrow">Access and source</p>
        <h2 id="cave-source-title">Check the source</h2>
        <p className="detail-copy">“{cave.accessEvidence}”</p>
        <p className="page-footnote">
          Quoted from {cave.operator}, read on {cave.lastVerified}.
        </p>
        <div className="form-actions">
          <a
            href={cave.website}
            target="_blank"
            rel="noreferrer"
            className="button button--bright"
          >
            Official site <span aria-hidden="true">↗</span>
          </a>
          <Link to="/explore?category=caving" className="button">
            Show on the globe
          </Link>
          <Link to="/places?group=caving" className="button">
            All caves
          </Link>
        </div>
      </section>
    </div>
  );
}

export default function CaveDetailPage() {
  const { slug = "" } = useParams();
  /* The cave catalogue is its own chunk; one cave needs that one file. */
  const [cave, setCave] = useState<Cave | null | undefined>(undefined);

  useEffect(() => {
    let cancelled = false;
    setCave(undefined);
    loadCave(slug)
      .then((found) => {
        if (!cancelled) setCave(found ?? null);
      })
      .catch(() => {
        if (!cancelled) setCave(null);
      });
    return () => {
      cancelled = true;
    };
  }, [slug]);

  if (cave === undefined) {
    return <div className="content-page" aria-busy="true" />;
  }

  if (cave) return <CaveRecord cave={cave} />;

  return (
    <div className="content-page">
      <PageMetaTags
        meta={{
          title: `No cave “${slug}” — Terrane`,
          description: `“${slug}” is not one of the published caves.`,
          path: `/caving/${slug}`,
          private: true,
        }}
      />
      <PageHeader
        eyebrow="Caving / Not found"
        title={
          <>
            No cave <span className="display-italic">record.</span>
          </>
        }
        description={`“${slug}” is not one of the published caves.`}
      />
      <Link to="/places?group=caving" className="text-link">
        <Icon name="arrow" size={16} /> Back to caving
      </Link>
    </div>
  );
}
