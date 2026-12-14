import { Link, useParams } from "react-router-dom";
import Icon from "../components/Icon";
import LocationMap from "../components/LocationMap";
import PageHeader from "../components/PageHeader";
import PageMetaTags from "../components/PageMetaTags";
import { surfBreakPageMeta } from "../lib/siteMeta";
import {
  breakTypeLabel,
  loadSurfBreak,
  surfSourceNote,
  type SurfBreak,
} from "../lib/surfing";

/**
 * One surf break page.
 *
 * The record is one break at one takeoff point. A fact appears only when the
 * record states it; a record from OpenStreetMap alone shows a name, a region
 * and the point, and says that is all it holds.
 */
function FactList({ entry }: { entry: SurfBreak }) {
  const facts: [string, string][] = [
    ["Country", entry.country],
    ["Region", entry.region],
    ["Break type", breakTypeLabel(entry)],
  ];
  if (entry.bestSwell) facts.push(["Best swell", entry.bestSwell]);
  if (entry.bestWind) facts.push(["Best wind", entry.bestWind]);
  if (entry.bestTide) facts.push(["Best tide", entry.bestTide]);
  if (entry.bestSeason) facts.push(["Best season", entry.bestSeason]);
  if (entry.difficulty) facts.push(["Difficulty", entry.difficulty]);
  if (entry.hazards.length) facts.push(["Hazards", entry.hazards.join(" · ")]);
  if (entry.accessNote) facts.push(["Access", entry.accessNote]);

  return (
    <dl className="peak-facts">
      {facts.map(([label, value]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

function BreakRecord({ entry }: { entry: SurfBreak }) {
  const { lat, lon } = entry.coordinates;

  return (
    <div className="content-page content-page--detail">
      <PageMetaTags
        meta={surfBreakPageMeta({
          slug: entry.slug,
          name: entry.name,
          country: entry.country,
          region: entry.region,
          lat: entry.coordinates.lat,
          lon: entry.coordinates.lon,
        })}
      />
      <nav className="spot-breadcrumbs" aria-label="Breadcrumb">
        <Link to="/water">Water</Link>
        <span className="spot-breadcrumbs__part">
          <span className="spot-breadcrumbs__sep" aria-hidden="true">
            ›
          </span>
          <span aria-current="page">{entry.name}</span>
        </span>
      </nav>

      <PageHeader
        eyebrow="Water / Surfing"
        title={entry.name}
        actions={
          entry.breakType ? (
            <div className="page-header__badge-row">
              <span className="poi-badge poi-badge--quiet">
                {breakTypeLabel(entry)}
              </span>
            </div>
          ) : undefined
        }
      />

      <LocationMap
        lat={lat}
        lon={lon}
        label={entry.name}
        caption={`Mapped surf spot · ${entry.country}`}
      />

      <section className="data-card" aria-labelledby="break-facts-title">
        <p className="eyebrow">Surf break</p>
        <h2 id="break-facts-title">Where it is</h2>
        <FactList entry={entry} />
        <p className="page-footnote">
          The map shows {entry.coordinates.basis}.
        </p>
      </section>

      <section className="data-card" aria-labelledby="break-note-title">
        <p className="eyebrow">Place note</p>
        <h2 id="break-note-title">About this break</h2>
        <p className="detail-copy">{surfSourceNote(entry)}</p>
      </section>

      <section className="data-card" aria-labelledby="break-source-title">
        <p className="eyebrow">Source</p>
        <h2 id="break-source-title">Check the source</h2>
        <p className="detail-copy">
          <a href={entry.source.url} target="_blank" rel="noreferrer">
            {entry.source.name} record
          </a>{" "}
          ·{" "}
          <a href={entry.source.licenceUrl} target="_blank" rel="noreferrer">
            {entry.source.licence}
          </a>{" "}
          · read {entry.source.retrieved}
        </p>
        <div className="form-actions">
          <Link to="/water" className="button">
            All surf breaks
          </Link>
        </div>
        <p className="page-footnote">
          Access and conditions can change. The source is the authority.
        </p>
      </section>
    </div>
  );
}

export default function SurfBreakPage() {
  const { slug = "" } = useParams();
  const entry = loadSurfBreak(slug);

  if (entry) return <BreakRecord entry={entry} />;

  return (
    <div className="content-page">
      <PageMetaTags
        meta={{
          title: "No surf break record — Terrane",
          description: "This address is not one of the published surf breaks.",
          path: `/water/surfing/${slug}`,
          private: true,
        }}
      />
      <PageHeader
        eyebrow="Water / Surfing / Not found"
        title={
          <>
            No break <span className="display-italic">record.</span>
          </>
        }
        description={`“${slug}” is not one of the published surf breaks.`}
      />
      <Link to="/water" className="text-link">
        <Icon name="arrow" size={16} /> Back to water
      </Link>
    </div>
  );
}
