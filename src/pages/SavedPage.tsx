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
  const { profile, hydrated, accountsAvailable } = useRecord();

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
        description="Private lists of places and peaks, kept in your account."
      />

      <div className="data-layout">
        <section className="data-card" aria-labelledby="saved-account-title">
          <p className="eyebrow">Account needed</p>
          <h2 id="saved-account-title">Saved lists live in your account.</h2>
          <p>
            Saving a place adds it to a private list. Sign in to see yours.
          </p>
          <p>
            Accounts are not available on this site yet. The catalogue, the map
            and every place page stay open without one.
          </p>
          <div className="page-header__actions">
            {accountsAvailable ? (
              <Link
                to="/signin?returnTo=%2Fsaved"
                className="button button--bright"
              >
                Sign in
              </Link>
            ) : null}
            <Link to="/places" className="button">
              Browse places
            </Link>
          </div>
        </section>
      </div>
    </div>
  );
}
