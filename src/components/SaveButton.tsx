import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { listHasTarget, listToggledTarget } from "../lib/savedLocations";
import { useRecord } from "../state/RecordContext";
import type { SaveTarget } from "../types/record";
import Icon from "./Icon";

/**
 * Add a peak, climbing spot, cave or place to a private list. Signed-in
 * climbers choose a list; a first-time save creates "Want to go". Peaks are
 * stored as objective slugs so the saved membership stays stable.
 */
export default function SaveButton({ target }: { target: SaveTarget }) {
  const {
    profile,
    hydrated,
    accountsAvailable,
    userLists,
    createUserList,
    updateUserList,
  } = useRecord();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const wrap = useRef<HTMLDivElement>(null);
  const saved = userLists.some((list) => listHasTarget(list, target));

  useEffect(() => {
    if (!open) return;
    const onDown = (event: MouseEvent) => {
      if (wrap.current && !wrap.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  if (!hydrated) {
    return (
      <button type="button" className="button save-button" disabled>
        <Icon name="star" size={15} />
        Save
      </button>
    );
  }

  /* No account service means no save action to offer. */
  if (!accountsAvailable) return null;

  if (!profile) {
    const returnTo = `${window.location.pathname}${window.location.search}`;
    return (
      <Link
        className="button save-button"
        to={`/signin?returnTo=${encodeURIComponent(returnTo)}`}
      >
        <Icon name="star" size={15} />
        Sign in to save
      </Link>
    );
  }

  function saveToNewList(title: string) {
    const name = title.trim();
    if (!name) return;
    createUserList(
      name,
      target.kind === "peak" ? [target.slug] : [],
      undefined,
      target.kind === "peak"
        ? []
        : [{ kind: target.kind, slug: target.slug, name: target.name }],
    );
    setDraft("");
    setOpen(false);
  }

  function onToggle() {
    if (!userLists.length) {
      saveToNewList("Want to go");
      return;
    }
    setOpen((current) => !current);
  }

  return (
    <div className="save" ref={wrap}>
      <button
        type="button"
        className={`button save-button${saved ? " is-saved" : ""}`}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={onToggle}
      >
        <Icon
          name="star"
          size={15}
          fill={saved ? "currentColor" : "none"}
        />
        {saved ? "Saved" : "Save"}
      </button>

      {open ? (
        <div className="save-pop" role="dialog" aria-label="Save to a list">
          <p className="save-pop__title">Save to</p>
          <ul>
            {userLists.map((list) => {
              const inside = listHasTarget(list, target);
              return (
                <li key={list.id}>
                  <button
                    type="button"
                    className={inside ? "is-inside" : ""}
                    onClick={() =>
                      updateUserList(list.id, listToggledTarget(list, target))
                    }
                  >
                    <span className="save-pop__box" aria-hidden="true">
                      {inside ? "✓" : ""}
                    </span>
                    <span className="save-pop__name">{list.title}</span>
                    <span className="save-pop__count">
                      {list.objectiveSlugs.length +
                        (list.locations?.length ?? 0)}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
          <form
            className="save-pop__new"
            onSubmit={(event) => {
              event.preventDefault();
              saveToNewList(draft);
            }}
          >
            <input
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              placeholder="New list…"
              aria-label="New list name"
              maxLength={120}
            />
            <button type="submit" disabled={!draft.trim()}>
              Add
            </button>
          </form>
          <Link
            className="save-pop__manage"
            to="/saved"
            onClick={() => setOpen(false)}
          >
            Manage lists
          </Link>
        </div>
      ) : null}
    </div>
  );
}
