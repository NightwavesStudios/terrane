import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import Icon from "./Icon";
import {
  CAVE_TAB_LABELS,
  caveAccessSummary,
  cavesForActivity,
  loadCaves,
  type Cave,
  type CaveActivity,
} from "../lib/caving";

/**
 * The Caving group: Show Caves and Guided Caves.
 *
 * A cave with both activities is one record and appears under both tabs. The
 * tab lives in the URL, so a shared link and a Back step land on the same
 * list.
 */
function activityFromParam(value: string | null): CaveActivity {
  return value === "guided" ? "guided-cave" : "show-cave";
}

function paramForActivity(activity: CaveActivity): string {
  return activity === "guided-cave" ? "guided" : "show";
}

function CaveRow({ cave }: { cave: Cave }) {
  return (
    <Link to={`/caving/${cave.slug}`} className="list-index__row">
      <div className="list-index__main">
        <h2>{cave.name}</h2>
        <p>
          {cave.country} · {cave.region}
        </p>
      </div>
      <div className="list-index__progress">
        <span className="list-index__meta">{caveAccessSummary(cave)}</span>
        <span className="list-index__meta">{cave.operator}</span>
      </div>
      <Icon name="arrow" size={18} />
    </Link>
  );
}

export default function CavingBrowse() {
  const [params, setParams] = useSearchParams();
  const activity = activityFromParam(params.get("cave"));
  /* The cave records load as their own chunk, so the list starts empty and
     fills once the catalogue has arrived. */
  const [caves, setCaves] = useState<Cave[] | null>(null);

  useEffect(() => {
    let cancelled = false;
    loadCaves()
      .then((rows) => {
        if (!cancelled) setCaves(rows);
      })
      .catch(() => {
        if (!cancelled) setCaves([]);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const lists = useMemo(
    () => ({
      "show-cave": cavesForActivity(caves ?? [], "show-cave"),
      "guided-cave": cavesForActivity(caves ?? [], "guided-cave"),
    }),
    [caves],
  );
  const listed = lists[activity];

  function select(next: CaveActivity) {
    const updated = new URLSearchParams(params);
    updated.set("cave", paramForActivity(next));
    setParams(updated, { replace: true });
  }

  return (
    <>
      <div className="place-styles" role="tablist" aria-label="Cave activity">
        {(["show-cave", "guided-cave"] as CaveActivity[]).map((id) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={activity === id}
            className={`type-tab${activity === id ? " type-tab--active" : ""}`}
            onClick={() => select(id)}
          >
            {CAVE_TAB_LABELS[id]}{" "}
            <small>{caves ? lists[id].length : "…"}</small>
          </button>
        ))}
      </div>

      <p className="place-tabs__note">
        {activity === "show-cave"
          ? "A cave you can walk on your own, or a public cave with a set route."
          : "A cave that only opens with an official guide or operator."}{" "}
        A cave with both appears in both tabs. Each cave has one page.
      </p>

      <div className="results-meta">
        <span>
          {caves === null
            ? "Loading caves…"
            : `${listed.length} ${listed.length === 1 ? "cave" : "caves"}`}
        </span>
      </div>

      {caves === null ? null : listed.length ? (
        <div className="list-index place-list">
          {listed.map((cave) => (
            <CaveRow key={cave.id} cave={cave} />
          ))}
        </div>
      ) : (
        <p className="place-status">No cave is published for this activity yet.</p>
      )}

      <p className="place-tabs__note">
        Every cave is checked against its own operator or park authority.{" "}
        <Link to="/explore?category=caving">Show caves on the globe</Link>.
      </p>
    </>
  );
}
