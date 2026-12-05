/**
 * Build the outbound links shown on an activity place.
 *
 * Only record-specific destinations are emitted: the source's own website, an
 * OpenSkiMap object, the exact Wikipedia article or the exact Wikidata item.
 * Generic "search this guide site" URLs are deliberately not invented for a
 * record that has no destination link. OpenStreetMap is kept as an audit
 * source only; it is not rendered as a destination link.
 */

function webUrl(value) {
  if (typeof value !== "string") return null;
  const text = value.trim();
  if (!/^https?:\/\//i.test(text)) return null;
  try {
    const url = new URL(text);
    return url.protocol === "http:" || url.protocol === "https:"
      ? url.toString()
      : null;
  } catch {
    return null;
  }
}

function wikipediaUrl(value) {
  if (typeof value !== "string" || !value.trim()) return null;
  const text = value.trim();
  if (/^https?:\/\//i.test(text)) return webUrl(text);
  const separator = text.indexOf(":");
  const language = separator > 0 ? text.slice(0, separator) : "en";
  const title = separator > 0 ? text.slice(separator + 1) : text;
  if (!/^[a-z][a-z-]{1,11}$/i.test(language) || !title) return null;
  return `https://${language.toLowerCase()}.wikipedia.org/wiki/${encodeURIComponent(
    title.replace(/ /g, "_"),
  )}`;
}

function wikidataUrl(value) {
  return typeof value === "string" && /^Q\d+$/.test(value.trim())
    ? `https://www.wikidata.org/wiki/${value.trim()}`
    : null;
}

function sourceWikipediaUrl(sources) {
  for (const source of sources ?? []) {
    if (/wikipedia\.org\/wiki\//i.test(source?.url ?? "")) {
      return webUrl(source.url);
    }
  }
  return null;
}

function sourceWikidataUrl(sources) {
  for (const source of sources ?? []) {
    if (/wikidata\.org\/wiki\/Q\d+/i.test(source?.url ?? "")) {
      return webUrl(source.url);
    }
  }
  return null;
}

function sourceOfficialUrl(sources) {
  for (const source of sources ?? []) {
    if (source?.kind === "official") return webUrl(source.url);
  }
  return null;
}

/** A maximum of five links keeps the plan block readable on a phone. */
export function buildActivityLinks(place) {
  const external = place.external ?? {};
  const links = [];
  const seen = new Set();
  const add = (link) => {
    if (!link?.url || seen.has(link.url)) return;
    seen.add(link.url);
    links.push(link);
  };

  const official =
    webUrl(external.website) ??
    webUrl(external["contact:website"]) ??
    webUrl(external.url) ??
    sourceOfficialUrl(place.sources);
  if (official) {
    add({
      label: "Official website",
      url: official,
      kind: "official",
      note: "The operator or source's own page",
    });
  }

  /* OpenSkiMap's object page is the exact run or park record, not a generic
     search. It is a specialist database link and is kept separate from the
     OpenStreetMap audit URL. */
  const openskimap = (place.sources ?? []).find((source) =>
    /^https:\/\/openskimap\.org\/\?obj=[0-9a-f]+$/i.test(source?.url ?? ""),
  );
  if (openskimap) {
    add({
      label: "Open this run on OpenSkiMap",
      url: webUrl(openskimap.url),
      kind: "reference",
      note: "The run, lift and ski-area record from OpenSkiMap",
    });
  }

  const wikipedia =
    wikipediaUrl(external.wikipedia) ??
    sourceWikipediaUrl(place.sources);
  if (wikipedia) {
    add({
      label: "Read on Wikipedia",
      url: wikipedia,
      kind: "reference",
      note: "Background and context from the encyclopaedia",
    });
  }

  const wikidata =
    wikidataUrl(external.wikidata) ??
    sourceWikidataUrl(place.sources);
  if (wikidata) {
    add({
      label: "Open on Wikidata",
      url: wikidata,
      kind: "reference",
      note: "Structured facts and linked identifiers",
    });
  }

  return links.slice(0, 5);
}
