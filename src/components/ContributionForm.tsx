import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { submitContribution } from "../lib/api";
import { useRecord } from "../state/RecordContext";

type Props =
  | { mode: "place" }
  | { mode: "correction"; targetSlug: string; targetName: string };

export default function ContributionForm(props: Props) {
  const { profile, accountsAvailable } = useRecord();
  const [kind, setKind] = useState<"correction" | "access">("correction");
  const [name, setName] = useState("");
  const [region, setRegion] = useState("");
  const [lat, setLat] = useState("");
  const [lon, setLon] = useState("");
  const [sourceUrl, setSourceUrl] = useState("");
  const [notes, setNotes] = useState("");
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const isPlace = props.mode === "place";
  const returnTo =
    typeof window === "undefined" ? "/places" : window.location.pathname;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    setError("");

    if (!agreed) {
      setError("Confirm that you can publish this under CC0.");
      return;
    }
    if (isPlace && (!name.trim() || !lat.trim() || !lon.trim())) {
      setError("A new place needs a name and coordinates.");
      return;
    }

    setBusy(true);
    try {
      await submitContribution({
        kind: isPlace ? "place" : kind,
        targetSlug: isPlace ? undefined : props.targetSlug,
        name: isPlace ? name.trim() : undefined,
        region: isPlace ? region.trim() || undefined : undefined,
        lat: isPlace ? Number(lat) : undefined,
        lon: isPlace ? Number(lon) : undefined,
        sourceUrl: sourceUrl.trim(),
        notes: notes.trim(),
        license: "CC0-1.0",
      });
      setMessage("Submitted for review. Nothing is published until a moderator approves it.");
      setName("");
      setRegion("");
      setLat("");
      setLon("");
      setSourceUrl("");
      setNotes("");
      setAgreed(false);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "The contribution was not submitted.");
    } finally {
      setBusy(false);
    }
  }

  if (!profile) {
    /* The signed-out card only offers sign-in, so a site with no account
       service shows nothing here. */
    if (!accountsAvailable) return null;
    return (
      <section className="data-card" aria-labelledby="contribution-title">
        <p className="eyebrow">Contribute</p>
        <h2 id="contribution-title">
          {isPlace ? "Add a missing place." : "Suggest a correction."}
        </h2>
        <p>
          Sign in with a passkey to submit a sourced place or correction. Every
          submission is reviewed before publication.
        </p>
        <div className="form-actions">
          <Link
            to={`/signin?returnTo=${encodeURIComponent(returnTo)}`}
            className="button"
          >
            Sign in to contribute
          </Link>
        </div>
      </section>
    );
  }

  return (
    <section className="data-card" aria-labelledby="contribution-title">
      <p className="eyebrow">Contribute</p>
      <h2 id="contribution-title">
        {isPlace ? "Add a missing place." : `Suggest a correction to ${props.targetName}.`}
      </h2>
      <p>
        Add a public source. A moderator reviews every submission before it
        appears. Do not submit exact locations for sensitive sites.
      </p>

      <form onSubmit={submit}>
        {!isPlace ? (
          <label className="form-field">
            <span>What needs changing?</span>
            <select
              value={kind}
              onChange={(event) => setKind(event.target.value as "correction" | "access")}
            >
              <option value="correction">Place or name correction</option>
              <option value="access">Access note</option>
            </select>
          </label>
        ) : (
          <>
            <label className="form-field">
              <span>Place name</span>
              <input
                value={name}
                onChange={(event) => setName(event.target.value)}
                maxLength={120}
                required
              />
            </label>
            <label className="form-field">
              <span>Region</span>
              <input
                value={region}
                onChange={(event) => setRegion(event.target.value)}
                maxLength={160}
                placeholder="State, range or nearest town"
              />
            </label>
            <div className="place-filters">
              <label className="form-field">
                <span>Latitude</span>
                <input
                  type="number"
                  step="any"
                  min="-90"
                  max="90"
                  value={lat}
                  onChange={(event) => setLat(event.target.value)}
                  required
                />
              </label>
              <label className="form-field">
                <span>Longitude</span>
                <input
                  type="number"
                  step="any"
                  min="-180"
                  max="180"
                  value={lon}
                  onChange={(event) => setLon(event.target.value)}
                  required
                />
              </label>
            </div>
          </>
        )}

        <label className="form-field">
          <span>Public source URL</span>
          <input
            type="url"
            value={sourceUrl}
            onChange={(event) => setSourceUrl(event.target.value)}
            placeholder="https://"
            maxLength={500}
            required
          />
        </label>
        <label className="form-field">
          <span>What should be published?</span>
          <textarea
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
            rows={5}
            minLength={10}
            maxLength={2000}
            required
          />
          <small className="form-hint form-hint--start">
            {notes.length}/2000 · Give the sourced fact or access detail, not a
            route description.
          </small>
        </label>

        <label className="checkbox-field">
          <input
            type="checkbox"
            checked={agreed}
            onChange={(event) => setAgreed(event.target.checked)}
          />
          <span>
            I can publish this under{" "}
            <a href="https://creativecommons.org/publicdomain/zero/1.0/" target="_blank" rel="noreferrer">
              CC0 1.0
            </a>
            .
          </span>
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
          <button type="submit" className="button button--bright" disabled={busy}>
            {busy ? "Submitting…" : "Submit for review"}
          </button>
        </div>
      </form>
    </section>
  );
}
