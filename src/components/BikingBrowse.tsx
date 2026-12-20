import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import Icon from "./Icon";
import {
  RIDING_CATEGORIES,
  TRAILS,
  TRAIL_STATUS_LABELS,
  difficultyLabel,
  trailAccessLabel,
  trailLengthLabel,
  trailsByArea,
  type BikingActivity,
  type BikeTrail,
} from "../lib/biking";

/**
 * The Cycling & Riding group: Mountain Biking, Gravel Cycling and Road
 * Cycling. This piece collects mountain biking only; the other two categories
 * keep their place on the group and say plainly that they hold no records yet.
 *
 * One row is one whole trail. The list groups the trails by the riding area the
 * source names, and a trail with no stated area sits in its own final group
 * rather than in a guessed one.
 */

/** Rows drawn at first, and added each time the list nears the bottom. */
const PAGE_SIZE = 24;

function categoryFromParam(value: string | null): BikingActivity {
  const found = RIDING_CATEGORIES.find(
    (category) => category.id === value || category.id.startsWith(`${value}-`),
  );
  return found?.id ?? "mountain-biking";
}

/* The area and the region, said once. A trail with no named system keeps the
   region as its area, so the two values are the same string; it reads once. */
function rowMeta(trail: BikeTrail): string {
  const area = (trail.parentArea ?? "").trim();
  const region = (trail.region ?? "").trim();
  if (area && region && area.toLowerCase() !== region.toLowerCase()) {
    return `${area} · ${region}`;
  }
  return region || area || "Riding area not published";
}

/* Every row states its access: a verified land-manager page, or map data only.
   The badge sits on the row's own line, so it never reads as a second row. */
function AccessBadge({ trail }: { trail: BikeTrail }) {
  const official = trail.accessKind === "official";
  return (
    <span className={`poi-badge${official ? "" : " poi-badge--quiet"}`}>
      {trailAccessLabel(trail)}
    </span>
  );
}

function TrailRow({ trail }: { trail: BikeTrail }) {
  return (
    <Link to={`/cycling/${trail.slug}`} className="list-index__row">
      <div className="list-index__main">
        <h2>{trail.name}</h2>
        <p className="list-index__where">
          <span>{rowMeta(trail)}</span>
          <AccessBadge trail={trail} />
        </p>
      </div>
      <div className="list-index__progress">
        <span className="list-index__meta">{difficultyLabel(trail)}</span>
        <span className="list-index__meta">{trailLengthLabel(trail)}</span>
        <span className="list-index__meta">{TRAIL_STATUS_LABELS[trail.status]}</span>
      </div>
      <Icon name="arrow" size={18} />
    </Link>
  );
}

export default function BikingBrowse() {
  const [params, setParams] = useSearchParams();
  const category = categoryFromParam(params.get("riding"));
  const [visible, setVisible] = useState(PAGE_SIZE);
  const sentinelRef = useRef<HTMLDivElement | null>(null);

  function select(next: BikingActivity) {
    const updated = new URLSearchParams(params);
    updated.set("riding", next.replace("mountain-biking", "mountain"));
    setParams(updated, { replace: true });
  }

  /* The catalogue is large. The category filter, the tab totals and the area
     groups are worked out once per category, not again for every page that
     scrolls into view. */
  const tabTotals = useMemo(
    () =>
      RIDING_CATEGORIES.map(
        (entry) =>
          TRAILS.filter((trail) => trail.activities.includes(entry.id)).length,
      ),
    [],
  );
  const listed = useMemo(
    () => TRAILS.filter((trail) => trail.activities.includes(category)),
    [category],
  );
  const officialListed = useMemo(
    () => listed.filter((trail) => trail.accessKind === "official").length,
    [listed],
  );
  const groups = useMemo(() => trailsByArea(listed), [listed]);
  const hasMore = visible < listed.length;
  const shown = useMemo(() => {
    const out: { group: (typeof groups)[number]; trails: BikeTrail[] }[] = [];
    let remaining = visible;
    for (const group of groups) {
      if (remaining <= 0) break;
      const trails = group.trails.slice(0, remaining);
      if (trails.length) out.push({ group, trails });
      remaining -= trails.length;
    }
    return out;
  }, [groups, visible]);

  useEffect(() => {
    setVisible(PAGE_SIZE);
  }, [category]);

  const loadMore = useCallback(() => {
    setVisible((current) => Math.min(current + PAGE_SIZE, listed.length));
  }, [listed.length]);

  /* Add the next page when the end of the list comes near the viewport. The
     button below is the fallback when the browser has no observer. */
  useEffect(() => {
    if (!hasMore) return;
    const sentinel = sentinelRef.current;
    if (!sentinel || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) loadMore();
      },
      { rootMargin: "200px 0px" },
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [hasMore, visible, loadMore]);

  return (
    <>
      <div className="place-styles" role="tablist" aria-label="Riding category">
        {RIDING_CATEGORIES.map((entry, index) => {
          return (
            <button
              key={entry.id}
              type="button"
              role="tab"
              aria-selected={category === entry.id}
              className={`type-tab${category === entry.id ? " type-tab--active" : ""}`}
              onClick={() => select(entry.id)}
            >
              {entry.label} <small>{tabTotals[index]}</small>
            </button>
          );
        })}
      </div>

      <p className="place-tabs__note">
        One record is one whole trail. A riding area and a bike park are separate
        places.
      </p>

      <div className="results-meta">
        <span>
          {listed.length} {listed.length === 1 ? "trail" : "trails"}
        </span>
        <span>
          {officialListed} with an official page · {listed.length - officialListed} map data only
        </span>
      </div>

      {listed.length ? (
        <>
          {shown.map(({ group, trails }, index) => (
            <section key={group.area} aria-labelledby={`riding-area-${index}`}>
              <div className="poi-section-head">
                <h2 id={`riding-area-${index}`}>{group.area}</h2>
                <span className="poi-badge poi-badge--quiet">
                  {group.trails.length}{" "}
                  {group.trails.length === 1 ? "trail" : "trails"}
                </span>
              </div>
              <div className="list-index place-list">
                {trails.map((trail) => (
                  <TrailRow key={trail.id} trail={trail} />
                ))}
              </div>
            </section>
          ))}
          {hasMore ? (
            <div className="form-actions" ref={sentinelRef}>
              <button type="button" className="button" onClick={loadMore}>
                Show {Math.min(PAGE_SIZE, listed.length - visible)} more trails
              </button>
            </div>
          ) : null}
        </>
      ) : (
        <p className="place-status">
          No {RIDING_CATEGORIES.find((entry) => entry.id === category)?.label}{" "}
          record is collected yet. The data model keeps the category open.
        </p>
      )}
    </>
  );
}
