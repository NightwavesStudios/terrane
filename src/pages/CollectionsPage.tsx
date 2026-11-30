import { useMemo, useState, type FormEvent } from "react";
import { Link, Navigate } from "react-router-dom";
import PageHeader from "../components/PageHeader";
import { CATALOGUE, OBJECTIVE_BY_SLUG } from "../data/catalogue";
import { completedRouteSlugs } from "../lib/progress";
import { savedLocationHref } from "../lib/savedLocations";
import { useRecord } from "../state/RecordContext";
import type { UserList } from "../types/record";

function objectiveHref(slug: string): string {
  const objective = OBJECTIVE_BY_SLUG.get(slug);
  if (!objective) return "/places";
  return objective.kind === "summit"
    ? `/peaks/${objective.slug}`
    : `/places/${objective.placeSlug}`;
}

export default function CollectionsPage() {
  const {
    profile,
    hydrated,
    trips,
    completedSlugs,
    userLists,
    createUserList,
    updateUserList,
    deleteUserList,
  } = useRecord();
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const [query, setQuery] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const completed = useMemo(() => {
    const set = new Set(completedSlugs);
    for (const slug of completedRouteSlugs(trips)) set.add(slug);
    return set;
  }, [completedSlugs, trips]);

  const results = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return [];
    return CATALOGUE.objectives
      .filter(
        (objective) =>
          !selected.includes(objective.slug) &&
          objective.name.toLowerCase().includes(needle),
      )
      .slice(0, 12);
  }, [query, selected]);

  if (!hydrated) return <div className="content-page" aria-busy="true" />;
  if (!profile) {
    return (
      <Navigate
        to={`/signin?returnTo=${encodeURIComponent("/collections")}`}
        replace
      />
    );
  }

  function reset() {
    setTitle("");
    setDescription("");
    setSelected([]);
    setQuery("");
    setEditingId(null);
    setMessage("");
    setError("");
  }

  function edit(list: UserList) {
    setEditingId(list.id);
    setTitle(list.title);
    setDescription(list.description ?? "");
    setSelected(list.objectiveSlugs);
    setQuery("");
    setMessage("");
    setError("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    setError("");
    if (!title.trim()) {
      setError("Give the list a title.");
      return;
    }
    if (editingId) {
      updateUserList(editingId, {
        title,
        description,
        objectiveSlugs: selected,
      });
      setMessage("List updated.");
      reset();
      return;
    }
    const created = createUserList(title, selected, description);
    if (!created) {
      setError("Sign in again to create a list.");
      return;
    }
    setMessage("Private list created.");
    reset();
  }

  return (
    <div className="content-page">
      <PageHeader
        eyebrow="Saved"
        title={
          <>
            Your private <span className="display-italic">lists.</span>
          </>
        }
        description="A private wishlist or plan of catalogue objectives, climbing spots, caves and places. User lists never change publisher-list progress and are never public."
        aside={
          <div className="status-card">
            <span className="status-card__label">Your lists</span>
            <strong>{userLists.length}</strong>
            <span>Private to this account</span>
          </div>
        }
      />

      <section className="data-card" aria-labelledby="collection-form-title">
        <p className="eyebrow">{editingId ? "Edit list" : "New list"}</p>
        <h2 id="collection-form-title">
          {editingId ? "Change the collection." : "Build a collection."}
        </h2>
        <form onSubmit={submit}>
          <label className="form-field">
            <span>Title</span>
            <input
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              maxLength={120}
              required
            />
          </label>
          <label className="form-field">
            <span>Description</span>
            <input
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              maxLength={500}
              placeholder="Optional"
            />
          </label>
          <label className="form-field">
            <span>Find objectives</span>
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search peaks and routes"
            />
          </label>
          {results.length ? (
            <div className="form-actions">
              {results.map((objective) => (
                <button
                  type="button"
                  className="button"
                  key={objective.slug}
                  onClick={() => {
                    setSelected((current) => [...current, objective.slug]);
                    setQuery("");
                  }}
                >
                  {objective.name}
                </button>
              ))}
            </div>
          ) : null}
          {selected.length ? (
            <div className="selected-peaks">
              {selected.map((slug) => {
                const objective = OBJECTIVE_BY_SLUG.get(slug);
                return (
                  <span className="selected-peak" key={slug}>
                    {objective?.name ?? slug}
                    <button
                      type="button"
                      aria-label={`Remove ${objective?.name ?? slug}`}
                      onClick={() =>
                        setSelected((current) =>
                          current.filter((value) => value !== slug),
                        )
                      }
                    >
                      ×
                    </button>
                  </span>
                );
              })}
            </div>
          ) : (
            <p className="page-footnote">
              No objectives selected. A list can be empty and filled later.
            </p>
          )}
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
              {editingId ? "Save list" : "Create list"}
            </button>
            {editingId ? (
              <button type="button" className="button" onClick={reset}>
                Cancel
              </button>
            ) : null}
          </div>
        </form>
      </section>

      {userLists.length ? (
        <div className="list-index">
          {userLists.map((list) => {
            const done = list.objectiveSlugs.filter((slug) =>
              completed.has(slug),
            ).length;
            return (
              <article className="data-card" key={list.id}>
                <p className="eyebrow">
                  Private · {done} of {list.objectiveSlugs.length} climbed
                  {list.locations?.length
                    ? ` · ${list.locations.length} saved`
                    : ""}
                </p>
                <h2>{list.title}</h2>
                {list.description ? <p>{list.description}</p> : null}
                {list.objectiveSlugs.length || list.locations?.length ? (
                  <div className="selected-peaks">
                    {list.objectiveSlugs.map((slug) => (
                      <Link
                        to={objectiveHref(slug)}
                        className="selected-peak"
                        key={slug}
                      >
                        {OBJECTIVE_BY_SLUG.get(slug)?.name ?? slug}
                        {completed.has(slug) ? " ✓" : ""}
                      </Link>
                    ))}
                    {(list.locations ?? []).map((location) => (
                      <Link
                        to={savedLocationHref(location)}
                        className="selected-peak"
                        key={`${location.kind}:${location.slug}`}
                      >
                        {location.name}
                      </Link>
                    ))}
                  </div>
                ) : (
                  <p className="detail-copy">No objectives yet.</p>
                )}
                <div className="form-actions">
                  <button
                    type="button"
                    className="button"
                    onClick={() => edit(list)}
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    className="button button--danger"
                    onClick={() => {
                      if (window.confirm(`Delete “${list.title}”?`)) {
                        deleteUserList(list.id);
                        if (editingId === list.id) reset();
                      }
                    }}
                  >
                    Delete
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <section className="data-card">
          <p className="eyebrow">Nothing yet</p>
          <h2>Build the first private list.</h2>
          <p>
            Search for a peak or route above, or save a climbing spot, cave or
            place from its page, and give the collection a title.
          </p>
        </section>
      )}

      <p className="page-footnote">
        Private lists are part of your exported record. Publisher lists keep
        their own rules and progress.{" "}
        <Link to="/lists">Browse discovery collections and publisher lists</Link>{" "}
        · <Link to="/progress">Peak-bagging progress</Link>.
      </p>
    </div>
  );
}
