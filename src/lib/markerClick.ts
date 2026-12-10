/**
 * The one click rule for every place marker.
 *
 * The first click on a marker is a discovery gesture: it zooms to the place or
 * opens its card, depending on the zoom. It never opens the page. A second
 * click on that same marker opens the page, and so does the link in the card.
 * The rule is the same at every zoom and for every kind of place, so a reader
 * cannot be thrown onto a page by a single click on a small dot.
 */

/** What a click does, and which marker waits for its second click. */
export interface MarkerClick {
  action: "select" | "open";
  /** The marker now waiting for its second click, or null after a page opens. */
  next: string | null;
}

/** Two clicks are on the same marker only when kind and slug both match. */
export function markerKey(kind: string, slug: string): string {
  return `${kind}:${slug}`;
}

export function markerClick(
  lastKey: string | null,
  kind: string,
  slug: string,
): MarkerClick {
  const key = markerKey(kind, slug);
  if (lastKey === key) return { action: "open", next: null };
  return { action: "select", next: key };
}
