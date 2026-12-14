import { useMemo, useRef, useState } from "react";
import { OBJECTIVES } from "../data/places";

/**
 * Add several places to one list in a row. The field stays open and keeps the
 * cursor, so a reader can tap one result after another; a place already in the
 * list shows a tick and takes no further tap.
 */
export default function AddPlaces({
  existing,
  onAdd,
}: {
  /** Slugs already in the list. */
  existing: string[];
  onAdd: (slug: string) => void;
}) {
  const [query, setQuery] = useState("");
  const field = useRef<HTMLInputElement>(null);
  const needle = query.trim().toLowerCase();
  const results = useMemo(() => {
    if (!needle) return [];
    return OBJECTIVES.filter((objective) =>
      objective.name.toLowerCase().includes(needle),
    ).slice(0, 6);
  }, [needle]);

  return (
    <div className="quick-add">
      <input
        ref={field}
        type="search"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder="Find a place to add"
        aria-label="Find places to add to this list"
        autoComplete="off"
      />
      {results.length ? (
        <ul className="quick-add__results">
          {results.map((objective) => {
            const added = existing.includes(objective.slug);
            return (
              <li key={objective.slug}>
                <button
                  type="button"
                  disabled={added}
                  aria-pressed={added}
                  onClick={() => {
                    onAdd(objective.slug);
                    field.current?.focus();
                  }}
                >
                  <span>{objective.name}</span>
                  <span className="quick-add__mark" aria-hidden="true">
                    {added ? "✓" : "+"}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      ) : needle ? (
        <p className="quick-add__note">No match.</p>
      ) : null}
    </div>
  );
}
