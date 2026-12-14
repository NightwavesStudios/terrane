import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import AddPlaces from "../components/AddPlaces";
import EmptyState from "../components/EmptyState";
import PageHeader from "../components/PageHeader";
import { OBJECTIVE_BY_SLUG } from "../data/places";
import { savedLocationHref } from "../lib/savedLocations";
import { useRecord } from "../state/RecordContext";
import type { SavedLocation, UserList } from "../types/record";

function objectiveHref(slug: string): string {
  const objective = OBJECTIVE_BY_SLUG.get(slug);
  return objective ? `/places/${objective.placeSlug}` : "/places";
}

function placeCount(list: UserList): number {
  return list.objectiveSlugs.length + (list.locations?.length ?? 0);
}

interface UndoStep {
  message: string;
  run: () => void;
}

/** How long an undo stays offered. */
const UNDO_MS = 8000;

/**
 * The saved page: one card per list, the places in it, and one action each to
 * add or remove. A remove is undone in one tap rather than confirmed first.
 */
export default function CollectionsPage() {
  const {
    hydrated,
    storage,
    userLists,
    createUserList,
    updateUserList,
    deleteUserList,
    restoreUserList,
  } = useRecord();
  const [renaming, setRenaming] = useState<string | null>(null);
  const [titleDraft, setTitleDraft] = useState("");
  const [adding, setAdding] = useState<string | null>(null);
  const [undo, setUndo] = useState<UndoStep | null>(null);
  const undoTimer = useRef<number | undefined>(undefined);

  useEffect(
    () => () => {
      window.clearTimeout(undoTimer.current);
    },
    [],
  );

  if (!hydrated) return <div className="content-page" aria-busy="true" />;

  const storageNote =
    storage === "ready"
      ? "Kept in this browser"
      : storage === "full"
        ? "This browser is full"
        : "This browser is not keeping saves";

  function offerUndo(message: string, run: () => void) {
    window.clearTimeout(undoTimer.current);
    setUndo({ message, run });
    undoTimer.current = window.setTimeout(() => setUndo(null), UNDO_MS);
  }

  function startList() {
    const list = createUserList("Untitled list", []);
    setTitleDraft(list.title);
    setRenaming(list.id);
    setAdding(null);
  }

  function startRename(list: UserList) {
    setTitleDraft(list.title);
    setRenaming(list.id);
    setAdding(null);
  }

  function finishRename(list: UserList) {
    const next = titleDraft.trim();
    if (next && next !== list.title) updateUserList(list.id, { title: next });
    setRenaming(null);
  }

  function removeObjective(list: UserList, slug: string, name: string) {
    const before = list;
    const index = userLists.findIndex((entry) => entry.id === list.id);
    updateUserList(list.id, {
      objectiveSlugs: list.objectiveSlugs.filter((value) => value !== slug),
    });
    offerUndo(`Removed ${name}.`, () => restoreUserList(before, index));
  }

  function removeLocation(list: UserList, place: SavedLocation) {
    const before = list;
    const index = userLists.findIndex((entry) => entry.id === list.id);
    updateUserList(list.id, {
      locations: (list.locations ?? []).filter(
        (value) =>
          !(value.kind === place.kind && value.slug === place.slug),
      ),
    });
    offerUndo(`Removed ${place.name}.`, () => restoreUserList(before, index));
  }

  function removeList(list: UserList) {
    const index = userLists.findIndex((entry) => entry.id === list.id);
    deleteUserList(list.id);
    if (renaming === list.id) setRenaming(null);
    if (adding === list.id) setAdding(null);
    offerUndo(`Deleted “${list.title}”.`, () =>
      restoreUserList(list, index),
    );
  }

  return (
    /* While the undo bar shows, the page keeps room under the last row so the
       bar never hides it. */
    <div className={`content-page${undo ? " content-page--undo" : ""}`}>
      <PageHeader
        eyebrow="Saved"
        title={
          <>
            Your <span className="display-italic">lists.</span>
          </>
        }
        actions={
          <button type="button" className="button button--bright" onClick={startList}>
            New list
          </button>
        }
        aside={
          <div className="status-card">
            <span className="status-card__label">Lists</span>
            <strong>{userLists.length}</strong>
            <span>{storageNote}</span>
          </div>
        }
      />

      <p className="page-footnote saved-storage">
        {storage === "ready"
          ? "Clearing browser data erases saved lists."
          : "Allow site data to keep saves past this tab."}
      </p>

      {userLists.length ? (
        <div className="saved-lists">
          {userLists.map((list) => {
            const total = placeCount(list);
            return (
              <article className="data-card saved-list" key={list.id}>
                <div className="saved-list__head">
                  {renaming === list.id ? (
                    <form
                      className="saved-list__rename"
                      onSubmit={(event) => {
                        event.preventDefault();
                        finishRename(list);
                      }}
                    >
                      <input
                        value={titleDraft}
                        onChange={(event) => setTitleDraft(event.target.value)}
                        aria-label="List name"
                        maxLength={120}
                        autoFocus
                      />
                      <button
                        type="submit"
                        className="button button--small button--bright"
                      >
                        Done
                      </button>
                    </form>
                  ) : (
                    <>
                      <button
                        type="button"
                        className="saved-list__title"
                        onClick={() => startRename(list)}
                        title="Rename this list"
                      >
                        {list.title}
                      </button>
                      <span className="saved-list__count">
                        {total} {total === 1 ? "place" : "places"}
                      </span>
                    </>
                  )}
                </div>

                {list.description ? (
                  <p className="saved-list__note">{list.description}</p>
                ) : null}

                {total ? (
                  <ul className="saved-items">
                    {list.objectiveSlugs.map((slug) => {
                      const name = OBJECTIVE_BY_SLUG.get(slug)?.name ?? slug;
                      return (
                        <li className="saved-item" key={`objective:${slug}`}>
                          <Link
                            className="saved-item__name"
                            to={objectiveHref(slug)}
                          >
                            {name}
                          </Link>
                          <span className="saved-item__kind">Objective</span>
                          <button
                            type="button"
                            className="saved-item__remove"
                            aria-label={`Remove ${name}`}
                            title={`Remove ${name}`}
                            onClick={() => removeObjective(list, slug, name)}
                          >
                            ×
                          </button>
                        </li>
                      );
                    })}
                    {(list.locations ?? []).map((place) => (
                      <li
                        className="saved-item"
                        key={`${place.kind}:${place.slug}`}
                      >
                        <Link
                          className="saved-item__name"
                          to={savedLocationHref(place)}
                        >
                          {place.name}
                        </Link>
                        <span className="saved-item__kind">Place</span>
                        <button
                          type="button"
                          className="saved-item__remove"
                          aria-label={`Remove ${place.name}`}
                          title={`Remove ${place.name}`}
                          onClick={() => removeLocation(list, place)}
                        >
                          ×
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="saved-list__note">
                    Nothing here yet. Add a place below.
                  </p>
                )}

                <div className="saved-list__actions">
                  <button
                    type="button"
                    className="button button--small"
                    onClick={() =>
                      setAdding(adding === list.id ? null : list.id)
                    }
                  >
                    {adding === list.id ? "Done" : "Add places"}
                  </button>
                  <button
                    type="button"
                    className="button button--small button--quiet"
                    onClick={() => startRename(list)}
                  >
                    Rename
                  </button>
                  <button
                    type="button"
                    className="button button--small button--quiet saved-list__delete"
                    onClick={() => removeList(list)}
                  >
                    Delete
                  </button>
                </div>

                {adding === list.id ? (
                  <AddPlaces
                    existing={list.objectiveSlugs}
                    onAdd={(slug) =>
                      updateUserList(list.id, {
                        objectiveSlugs: [...list.objectiveSlugs, slug],
                      })
                    }
                  />
                ) : null}
              </article>
            );
          })}
        </div>
      ) : (
        <EmptyState
          icon="star"
          eyebrow="Nothing saved"
          title="Save a place from its page."
          description="It lands in a list here."
        >
          <Link className="button button--bright" to="/places">
            Browse places
          </Link>
        </EmptyState>
      )}

      {undo ? (
        <div className="undo-bar" role="status" aria-live="polite">
          <span className="undo-bar__text">{undo.message}</span>
          <button
            type="button"
            className="undo-bar__action"
            onClick={() => {
              undo.run();
              window.clearTimeout(undoTimer.current);
              setUndo(null);
            }}
          >
            Undo
          </button>
        </div>
      ) : null}
    </div>
  );
}
