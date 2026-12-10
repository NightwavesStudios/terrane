import { Link } from "react-router-dom";
import PageHeader from "../components/PageHeader";
import { useRecord } from "../state/RecordContext";
import CollectionsPage from "./CollectionsPage";

/**
 * The Saved state for both sessions.
 *
 * A signed-in reader sees the private lists. A signed-out reader sees what
 * Saved needs and the way back to discovery, never a 404: the account API is
 * not deployed on this site yet, and a missing service is a state to explain,
 * not a lost page.
 */
export default function SavedPage() {
  const { profile, hydrated } = useRecord();

  if (!hydrated) return <div className="content-page" aria-busy="true" />;
  if (profile) return <CollectionsPage />;

  return (
    <div className="content-page">
      <PageHeader
        eyebrow="Saved"
        title={
          <>
            Saved <span className="display-italic">lists.</span>
          </>
        }
        description="A wishlist or plan drawn from the catalogue. Saved lists belong to an account, so they are private."
      />

      <div className="data-layout">
        <section className="data-card" aria-labelledby="saved-account-title">
          <p className="eyebrow">Account needed</p>
          <h2 id="saved-account-title">Saved lists live in your account.</h2>
          <p>
            Saving a climbing place, cave or peak adds it to a private list on
            your account. You are not signed in, so there is nothing to show
            here yet.
          </p>
          <p>
            Accounts are not available on this site yet: the account service is
            not deployed here and answers with a 404. The sign-in page opens, but
            it cannot create or restore an account until that service is live.
            This page will show your lists as soon as it is.
          </p>
          <div className="page-header__actions">
            <Link to="/signin?returnTo=%2Fsaved" className="button button--bright">
              Sign in
            </Link>
            <Link to="/places" className="button">
              Browse places
            </Link>
            <Link to="/" className="button">
              Explore the map
            </Link>
          </div>
        </section>

        <section className="data-card" aria-labelledby="saved-discovery-title">
          <p className="eyebrow">Without an account</p>
          <h2 id="saved-discovery-title">Everything else stays open.</h2>
          <p>
            The catalogue, the map, every place page and every save button work
            without an account. Only the stored lists need one.
          </p>
        </section>
      </div>
    </div>
  );
}
