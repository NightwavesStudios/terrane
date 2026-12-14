import { Link } from "react-router-dom";
import PageHeader from "../components/PageHeader";

/**
 * The old account URL. Saving needs no account and no session now, so this
 * page never shows a sign-in form: it opens the saved lists instead.
 */
export default function SignInPage() {
  return (
    <div className="content-page">
      <PageHeader
        eyebrow="Saved"
        title={
          <>
            Saved on this <span className="display-italic">device.</span>
          </>
        }
      />
      <p>Save a place with the star on its page. Lists stay in this browser.</p>
      <div className="page-header__actions">
        <Link to="/saved" className="button button--bright">
          Open saved lists
        </Link>
        <Link to="/places" className="button">
          Browse places
        </Link>
      </div>
    </div>
  );
}
