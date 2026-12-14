import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { listHasTarget, listToggledTarget } from "../lib/savedLocations";
import { useRecord } from "../state/RecordContext";
import type { SaveTarget } from "../types/record";
import Icon from "./Icon";

function countIn(list: { objectiveSlugs: string[]; locations?: unknown[] }): number {
  return list.objectiveSlugs.length + (list.locations?.length ?? 0);
}

/**
 * Save a place in one tap, wherever it appears: a place page or a map card. A
 * tap on an unsaved place writes it to the first list, and starts "Want to go"
 * when no list exists. No account is needed.
 *
 * A tap on a saved place depends on the variant. "solid" (a place page) opens
 * the list picker, where one tap on a ticked list moves or removes the place.
 * "quiet" (a map card) is a plain toggle: the next tap removes the place from
 * every list, so nothing opens over the map.
 */
export default function SaveButton({
  target,
  variant = "solid",
}: {
  target: SaveTarget;
  /** "quiet" fits a card and toggles on the spot. */
  variant?: "solid" | "quiet";
}) {
  const { userLists, createUserList, updateUserList } = useRecord();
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

  /** The one tap: write the target to the first list. */
  function saveNow() {
    const first = userLists[0];
    if (!first) {
      createUserList(
        "Want to go",
        target.kind === "peak" ? [target.slug] : [],
        undefined,
        target.kind === "peak"
          ? []
          : [{ kind: target.kind, slug: target.slug, name: target.name }],
      );
      return;
    }
    updateUserList(first.id, listToggledTarget(first, target));
  }

  /** The quiet variant's second tap: take the place out of every list. */
  function removeNow() {
    for (const list of userLists) {
      if (listHasTarget(list, target)) {
        updateUserList(list.id, listToggledTarget(list, target));
      }
    }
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
  }

  return (
    <div className={`save${variant === "quiet" ? " save--quiet" : ""}`} ref={wrap}>
      <button
        type="button"
        className={`button save-button${saved ? " is-saved" : ""}`}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={
          saved
            ? variant === "quiet"
              ? `Remove ${target.name} from saved places`
              : "Saved. Open the lists to change where this is saved."
            : `Save ${target.name} to a list`
        }
        onClick={() => {
          if (!saved) {
            saveNow();
          } else if (variant === "quiet") {
            removeNow();
          } else {
            setOpen((current) => !current);
          }
        }}
      >
        <Icon name="star" size={15} fill={saved ? "currentColor" : "none"} />
        {saved ? "Saved" : "Save"}
      </button>

      {open ? (
        <div className="save-panel" role="dialog" aria-label="Save to a list">
          <p className="save-panel__title">Saved in</p>
          <ul className="save-panel__lists">
            {userLists.map((list) => {
              const inside = listHasTarget(list, target);
              return (
                <li key={list.id}>
                  <button
                    type="button"
                    className={`save-panel__list${inside ? " is-inside" : ""}`}
                    aria-pressed={inside}
                    onClick={() =>
                      updateUserList(list.id, listToggledTarget(list, target))
                    }
                  >
                    <span className="save-panel__mark" aria-hidden="true">
                      {inside ? "✓" : ""}
                    </span>
                    <span className="save-panel__name">{list.title}</span>
                    <span className="save-panel__count">{countIn(list)}</span>
                  </button>
                </li>
              );
            })}
          </ul>
          <form
            className="save-panel__new"
            onSubmit={(event) => {
              event.preventDefault();
              saveToNewList(draft);
            }}
          >
            <input
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              placeholder="New list"
              aria-label="New list name"
              maxLength={120}
            />
            <button type="submit" disabled={!draft.trim()}>
              Add
            </button>
          </form>
          <Link
            className="save-panel__manage"
            to="/saved"
            onClick={() => setOpen(false)}
          >
            Open lists
          </Link>
        </div>
      ) : null}
    </div>
  );
}
