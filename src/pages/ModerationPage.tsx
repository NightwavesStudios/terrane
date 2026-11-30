import { useEffect, useState } from "react";
import { Link, Navigate } from "react-router-dom";
import PageHeader from "../components/PageHeader";
import {
  fetchApprovedPlaceRecords,
  fetchModerationQueue,
  promoteApprovedPlace,
  reviewContribution,
} from "../lib/api";
import { useRecord } from "../state/RecordContext";
import type { ApprovedPlace, Contribution } from "../types/contribution";

function placeLabel(contribution: Contribution): string {
  if (contribution.kind === "place") return contribution.name ?? "Unnamed place";
  return contribution.targetSlug ?? "Unknown place";
}

export default function ModerationPage() {
  const { profile, hydrated, isModerator } = useRecord();
  const [queue, setQueue] = useState<Contribution[]>([]);
  const [approved, setApproved] = useState<ApprovedPlace[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [promotionBusy, setPromotionBusy] = useState<string | null>(null);
  const [promotionSources, setPromotionSources] = useState<Record<string, string>>({});
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (!profile || !isModerator) {
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    Promise.all([fetchModerationQueue(), fetchApprovedPlaceRecords()])
      .then(([contributions, places]) => {
        if (cancelled) return;
        setQueue(contributions);
        setApproved(places);
      })
      .catch((caught) => {
        if (!cancelled)
          setError(caught instanceof Error ? caught.message : "The queue could not be loaded.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [profile, isModerator]);

  if (!hydrated) return <div className="content-page" aria-busy="true" />;
  if (!profile) {
    return <Navigate to={`/signin?returnTo=${encodeURIComponent("/moderation")}`} replace />;
  }

  async function promote(slug: string) {
    const sourceUrl = promotionSources[slug]?.trim() ?? "";
    if (!sourceUrl) {
      setError("Add an official https source before promoting.");
      return;
    }
    setPromotionBusy(slug);
    setMessage("");
    setError("");
    try {
      const place = await promoteApprovedPlace(slug, sourceUrl);
      setApproved((current) =>
        current.map((item) => (item.slug === slug ? place : item)),
      );
      setMessage(`${place.name} is now verified.`);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "The promotion was not saved.");
    } finally {
      setPromotionBusy(null);
    }
  }

  async function review(id: string, status: "approved" | "rejected") {
    setBusy(id);
    setMessage("");
    setError("");
    try {
      await reviewContribution(id, status);
      setQueue((current) => current.filter((item) => item.id !== id));
      if (status === "approved") {
        try {
          setApproved(await fetchApprovedPlaceRecords());
        } catch {
          // The approval succeeded; the promotion list can refresh next visit.
        }
      }
      setMessage(status === "approved" ? "Approved and published." : "Rejected.");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "The review was not saved.");
    } finally {
      setBusy(null);
    }
  }

  if (!isModerator) {
    return (
      <div className="content-page">
        <PageHeader
          eyebrow="Moderation"
          title={
            <>
              Moderator <span className="display-italic">only.</span>
            </>
          }
          description="This account cannot review contributions."
        />
        <Link to="/places" className="text-link">
          Back to places <span aria-hidden="true">→</span>
        </Link>
      </div>
    );
  }

  return (
    <div className="content-page">
      <PageHeader
        eyebrow="Moderation"
        title={
          <>
            The review <span className="display-italic">queue.</span>
          </>
        }
        description="Approve sourced places and corrections. Nothing is public until it is approved here."
        aside={
          <div className="status-card">
            <span className="status-card__label">Queue</span>
            <strong>{queue.length} pending</strong>
            <span>Signed in as {profile.displayName}</span>
          </div>
        }
      />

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

      {loading ? (
        <p className="detail-copy">Loading the queue…</p>
      ) : queue.length ? (
        <div className="list-index">
          {queue.map((contribution) => (
            <article className="data-card" key={contribution.id}>
              <p className="eyebrow">
                {contribution.kind} · {contribution.authorName} ·{" "}
                {contribution.createdAt.slice(0, 10)}
              </p>
              <h2>{placeLabel(contribution)}</h2>
              {contribution.kind === "place" ? (
                <p>
                  {contribution.region ?? "Region not given"} ·{" "}
                  {contribution.lat}, {contribution.lon}
                </p>
              ) : (
                <p>Target: {contribution.targetSlug}</p>
              )}
              <p>{contribution.notes}</p>
              <p>
                <a href={contribution.sourceUrl} target="_blank" rel="noreferrer">
                  {contribution.sourceUrl}
                </a>
              </p>
              <p className="page-footnote">
                {contribution.license} · submitted for review
              </p>
              <div className="form-actions">
                <button
                  type="button"
                  className="button button--bright"
                  onClick={() => void review(contribution.id, "approved")}
                  disabled={busy !== null}
                >
                  {busy === contribution.id ? "Saving…" : "Approve"}
                </button>
                <button
                  type="button"
                  className="button button--danger"
                  onClick={() => void review(contribution.id, "rejected")}
                  disabled={busy !== null}
                >
                  Reject
                </button>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <section className="data-card">
          <p className="eyebrow">Empty</p>
          <h2>No contributions are waiting.</h2>
          <p>Approved places appear in the place index immediately.</p>
        </section>
      )}

      {approved.length ? (
        <section className="data-card" aria-labelledby="promotion-title">
          <p className="eyebrow">Promotion</p>
          <h2 id="promotion-title">Approved community places.</h2>
          <p>
            A community place can be promoted to verified only when a moderator
            adds an official source. Promotion does not erase the contributor
            source or the original review date.
          </p>
          <div className="list-index">
            {approved.map((place) => (
              <article className="data-card" key={place.slug}>
                <p className="eyebrow">
                  {place.coverage === "verified" ? "Verified" : "Community"} ·{" "}
                  {place.slug}
                </p>
                <h3>{place.name}</h3>
                <p>
                  {place.region ?? "Region not given"} · {place.lat}, {place.lon}
                </p>
                <p>
                  <a href={place.sourceUrl} target="_blank" rel="noreferrer">
                    Contributor source
                  </a>
                  {place.promotionSourceUrl ? (
                    <>
                      {" · "}
                      <a
                        href={place.promotionSourceUrl}
                        target="_blank"
                        rel="noreferrer"
                      >
                        Official source
                      </a>
                    </>
                  ) : null}
                </p>
                {place.coverage === "verified" ? (
                  <p className="page-footnote">
                    Verified{place.verifiedAt ? ` · ${place.verifiedAt.slice(0, 10)}` : ""}
                  </p>
                ) : (
                  <>
                    <label className="form-field">
                      <span>Official source URL</span>
                      <input
                        type="url"
                        value={promotionSources[place.slug] ?? ""}
                        onChange={(event) =>
                          setPromotionSources((current) => ({
                            ...current,
                            [place.slug]: event.target.value,
                          }))
                        }
                        placeholder="https://"
                      />
                    </label>
                    <div className="form-actions">
                      <button
                        type="button"
                        className="button"
                        onClick={() => void promote(place.slug)}
                        disabled={promotionBusy !== null}
                      >
                        {promotionBusy === place.slug ? "Promoting…" : "Promote to verified"}
                      </button>
                    </div>
                  </>
                )}
              </article>
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}
