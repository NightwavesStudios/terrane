import { useEffect, useState, type FormEvent } from "react";
import { Link, Navigate } from "react-router-dom";
import PageHeader from "../components/PageHeader";
import { addPasskey, rotateRecoveryKey } from "../lib/api";
import { useRecord } from "../state/RecordContext";

export default function SettingsPage() {
  const {
    profile,
    units,
    hydrated,
    isModerator,
    userLists,
    syncState,
    syncError,
    updateProfile,
    setUnits,
    signOut,
    deleteRecord,
    retrySync,
  } = useRecord();
  const [name, setName] = useState(profile?.displayName ?? "");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [securityBusy, setSecurityBusy] = useState<"passkey" | "recovery" | null>(null);
  const [securityMessage, setSecurityMessage] = useState("");
  const [securityError, setSecurityError] = useState("");
  const [newRecovery, setNewRecovery] = useState("");

  useEffect(() => {
    if (!profile) return;
    setName(profile.displayName);
  }, [profile]);

  if (!hydrated) return <div className="content-page" aria-busy="true" />;
  if (!profile) {
    return <Navigate to={`/signin?returnTo=${encodeURIComponent("/settings")}`} replace />;
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    try {
      await updateProfile(name, units);
      setMessage("Profile saved to your account.");
    } catch (caught) {
      setMessage("");
      setError(caught instanceof Error ? caught.message : "The profile could not be saved.");
    }
  }

  function changeUnits(next: typeof units) {
    setMessage("");
    setError("");
    void setUnits(next)
      .then(() => setMessage("Elevation units updated."))
      .catch((caught) => {
        setError(
          caught instanceof Error ? caught.message : "The units could not be saved.",
        );
      });
  }

  function removeRecord() {
    if (
      !window.confirm(
        "Delete this account, including saved lists, passkeys and recovery key? This cannot be undone.",
      )
    ) {
      return;
    }
    void deleteRecord();
  }

  async function addAnotherPasskey() {
    setSecurityError("");
    setSecurityMessage("");
    setSecurityBusy("passkey");
    try {
      await addPasskey();
      setSecurityMessage("This device can now sign in with a passkey.");
    } catch (caught) {
      setSecurityError(
        caught instanceof Error ? caught.message : "The passkey was not added.",
      );
    } finally {
      setSecurityBusy(null);
    }
  }

  async function rotateRecovery() {
    setSecurityError("");
    setSecurityMessage("");
    setSecurityBusy("recovery");
    try {
      const code = await rotateRecoveryKey();
      setNewRecovery(code);
      setSecurityMessage("A new recovery key replaced the old one.");
    } catch (caught) {
      setSecurityError(
        caught instanceof Error ? caught.message : "The recovery key was not replaced.",
      );
    } finally {
      setSecurityBusy(null);
    }
  }

  return (
    <div className="content-page">
      <PageHeader
        eyebrow="Settings"
        title={
          <>
            Account <span className="display-italic">settings.</span>
          </>
        }
        description="Profile, saved lists and security."
        aside={
          <div className="status-card">
            <span className="status-card__label">Storage</span>
            <strong>Cloud account</strong>
            <span>
              {userLists.length} saved {userLists.length === 1 ? "list" : "lists"}
            </span>
          </div>
        }
      />

      <div className="settings-layout">
        <form className="settings-card" onSubmit={save}>
          <p className="eyebrow">Profile</p>
          <h2>How your account reads.</h2>
          <label className="form-field">
            <span>Name</span>
            <input
              value={name}
              onChange={(event) => {
                setName(event.target.value);
                setMessage("");
                setError("");
              }}
              required
            />
          </label>
          <label className="form-field">
            <span>Email</span>
            <input value={profile.email || "No email on this account"} readOnly disabled />
          </label>
          <label className="form-field">
            <span>Elevation units</span>
            <select
              value={units}
              onChange={(event) => changeUnits(event.target.value as typeof units)}
            >
              <option value="imperial">Feet (ft)</option>
              <option value="metric">Metres (m)</option>
            </select>
            <small className="form-hint form-hint--start">
              Used across the globe, lists and peak pages.
            </small>
          </label>
          {message ? (
            <p className="form-success" role="status">
              {message}
            </p>
          ) : null}
          {error ? (
            <p className="form-error" role="alert">
              {error}
            </p>
          ) : null}
          <div className="form-actions">
            <button type="submit" className="button button--bright">
              Save profile
            </button>
            <Link to="/collections" className="button">
              Back to saved lists
            </Link>
          </div>
        </form>

        <aside className="settings-aside">
          <section className="settings-block">
            <div className="settings-block__head">
              <div>
                <p className="eyebrow">Account</p>
                <h2>Synced to this account.</h2>
              </div>
              <span className={`sync-dot sync-dot--${syncState}`} aria-hidden="true" />
            </div>
            <p>
              {syncState === "saving"
                ? "Saving the latest change…"
                : syncState === "error"
                  ? "A change has not reached the server yet."
                  : "Every saved list change is saved."}
            </p>
            {syncError ? (
              <p className="form-error" role="alert">
                {syncError}
              </p>
            ) : null}
            {syncState === "error" ? (
              <div className="form-actions">
                <button type="button" className="button" onClick={retrySync}>
                  Retry sync
                </button>
              </div>
            ) : null}
          </section>

          <section className="settings-block">
            <p className="eyebrow">Security</p>
            <h2>Passkeys, not passwords.</h2>
            <p>
              Sign in with Face ID, Touch ID, Windows Hello or a security key. Add another device
              here, or replace the recovery key if it may have been seen.
            </p>
            {securityMessage ? (
              <p className="form-success" role="status">
                {securityMessage}
              </p>
            ) : null}
            {securityError ? (
              <p className="form-error" role="alert">
                {securityError}
              </p>
            ) : null}
            {newRecovery ? (
              <div className="recovery-panel">
                <span className="eyebrow">New recovery key</span>
                <code className="recovery-code">{newRecovery}</code>
                <small>Shown once. Store it somewhere safe.</small>
              </div>
            ) : null}
            <div className="form-actions">
              <button
                type="button"
                className="button button--bright"
                onClick={() => void addAnotherPasskey()}
                disabled={securityBusy !== null}
              >
                {securityBusy === "passkey" ? "Waiting for your device…" : "Add a passkey"}
              </button>
              <button
                type="button"
                className="button"
                onClick={() => void rotateRecovery()}
                disabled={securityBusy !== null}
              >
                {securityBusy === "recovery" ? "Creating…" : "New recovery key"}
              </button>
            </div>
          </section>

          <section className="settings-block">
            <p className="eyebrow">Collections</p>
            <h2>Saved lists.</h2>
            <p>
              Build a wishlist of peaks, places and route objectives. It stays
              with your account and never changes public data.
            </p>
            <div className="form-actions">
              <Link to="/collections" className="button">
                Open collections
              </Link>
            </div>
          </section>

          {isModerator ? (
            <section className="settings-block">
              <p className="eyebrow">Moderation</p>
              <h2>Review contributions.</h2>
              <p>
                Approve sourced places and corrections. Nothing becomes public
                until it is approved.
              </p>
              <div className="form-actions">
                <Link to="/moderation" className="button">
                  Open the queue
                </Link>
              </div>
            </section>
          ) : null}

          <section className="settings-block settings-block--danger">
            <p className="eyebrow">Leaving / erasing</p>
            <h2>No hidden retention.</h2>
            <p>Signing out ends the browser session. Deleting removes the account, saved lists, passkeys and recovery key.</p>
            <div className="form-actions">
              <button type="button" className="button" onClick={signOut}>
                Sign out
              </button>
              <button type="button" className="button button--danger" onClick={removeRecord}>
                Delete account
              </button>
            </div>
          </section>

          <p className="muted-note">
            <Link to="/about/data" className="text-link">
              Data and sources
            </Link>
          </p>
        </aside>
      </div>
    </div>
  );
}
