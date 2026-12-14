/**
 * One title, one description, one canonical link and one copy of each social
 * tag per page.
 *
 * `index.html` carries a static title, description and robots line for a
 * crawler that does not run JavaScript. React adds the page's own tags beside
 * them, so a head left alone holds two of each. The tags in `index.html` are
 * marked with `data-fallback`, and this removes them. It then keeps the last
 * copy of any tag a page rendered more than once, because the page's own tags
 * come after the fallback and after any earlier page.
 *
 * It touches only the document head, and only tags a page can own: the icons,
 * the font preloads, the stylesheet links and the scripts stay as they are.
 */

/** The attribute that marks a static head tag in `index.html`. */
export const FALLBACK_ATTRIBUTE = "data-fallback";

const FALLBACK_SELECTOR = `[${FALLBACK_ATTRIBUTE}]`;

/** The key that makes two head tags the same tag, or null for an unrelated one. */
function headTagKey(tag: Element): string | null {
  const name = tag.tagName.toLowerCase();
  if (name === "title") return "title";
  if (name === "link") {
    return tag.getAttribute("rel")?.toLowerCase() === "canonical"
      ? "link:canonical"
      : null;
  }
  if (name === "meta") {
    const metaName = tag.getAttribute("name");
    if (metaName) return `meta:name=${metaName.toLowerCase()}`;
    const property = tag.getAttribute("property");
    if (property) return `meta:property=${property.toLowerCase()}`;
  }
  return null;
}

/**
 * Remove the static fallback tags and any earlier duplicate, and report how
 * many tags went. It is safe to call more than once.
 */
export function enforceSingleHeadTags(doc: Document = document): number {
  const head = doc.head;
  if (!head) return 0;

  let removed = 0;
  for (const tag of Array.from(head.querySelectorAll(FALLBACK_SELECTOR))) {
    tag.remove();
    removed += 1;
  }

  /* Each key keeps the last tag in the head, because React appends the page's
     own tags after the ones already there. */
  const kept = new Map<string, Element>();
  for (const tag of Array.from(
    head.querySelectorAll("title, meta, link[rel='canonical']"),
  )) {
    const key = headTagKey(tag);
    if (key === null) continue;
    const earlier = kept.get(key);
    if (earlier) {
      earlier.remove();
      removed += 1;
    }
    kept.set(key, tag);
  }
  return removed;
}
