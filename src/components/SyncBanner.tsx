import { Link, useLocation } from "react-router-dom";
import { useRecord } from "../state/RecordContext";

export default function SyncBanner() {
  const { mode, syncState, syncError, retrySync, signOut } = useRecord();
  const { pathname, search } = useLocation();
  if (mode !== "account" || syncState !== "error" || !syncError) return null;

  const expired = syncError.includes("session expired");
  const returnTo = encodeURIComponent(`${pathname}${search}`);

  return (
    <div className="sync-banner" role="alert">
      <span>{syncError}</span>
      <div className="sync-banner__actions">
        {expired ? (
          <Link to={`/signin?returnTo=${returnTo}`} className="text-button">
            Sign in
          </Link>
        ) : (
          <button type="button" className="text-button" onClick={retrySync}>
            Retry
          </button>
        )}
        <button type="button" className="text-button" onClick={signOut}>
          Sign out
        </button>
      </div>
    </div>
  );
}
