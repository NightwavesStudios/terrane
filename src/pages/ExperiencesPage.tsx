import { Link } from "react-router-dom";
import PageHeader from "../components/PageHeader";

export default function ExperiencesPage() {
  return (
    <div className="content-page">
      <PageHeader
        eyebrow="Experiences"
        title={
          <>
            Curated days, <span className="display-italic">not yet.</span>
          </>
        }
        description="Experiences will connect published activity places into sourced, checked trips. None are published yet."
      />

      <div className="data-layout">
        <section
          className="data-card"
          aria-labelledby="experiences-status"
        >
          <p className="eyebrow">Placeholder / not published</p>
          <h2 id="experiences-status">The catalogue is the base.</h2>
          <p>
            Every place in Terrane is an activity someone can set out to do,
            with a source and an evidence verdict. An Experience is the next
            layer: a small number of those places connected into a day or a
            trip, with the route, season, access and evidence checked by a
            person. We are not generating itineraries ahead of that work.
          </p>
          <p className="page-footnote">
            When the first experiences are ready they will appear here, linked
            to the published places they use. Until then, explore the base
            catalogue and the map.
          </p>
          <div className="page-header__actions">
            <Link to="/places" className="button button--bright">
              Browse places
            </Link>
            <Link to="/about/data" className="button">
              How places are verified
            </Link>
          </div>
        </section>

        <section className="data-card" aria-labelledby="experiences-planned">
          <p className="eyebrow">What will go here</p>
          <h2 id="experiences-planned">Combinations, not more POIs.</h2>
          <p>
            The activity catalogue stays the unit of discovery. Experiences
            will sit above it, so a plan can reuse verified places instead of
            inventing a new marker for every outing.
          </p>
          <ul className="data-facts">
            <li>
              Multi-place days built from existing activity records, with every
              stop linked to its published page.
            </li>
            <li>
              Mixed-activity trips, such as a paddle and a hike, once each
              activity and connection has its own source.
            </li>
            <li>
              A stated season, access note and evidence trail for each
              experience, not a promise that conditions are safe today.
            </li>
          </ul>
        </section>
      </div>
    </div>
  );
}
