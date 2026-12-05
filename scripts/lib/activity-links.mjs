/**
 * Build the outbound links shown on an activity place.
 *
 * A verified record can carry an official website, a Wikipedia article or a
 * Wikidata item in its source tags. Those are the strongest links and come
 * first. When a record has none, the page still needs somewhere useful to go:
 * the specialist guide for that activity, or a Wikipedia search as the last
 * resort. OpenStreetMap is deliberately never rendered as a destination link;
 * the element URL stays in the record only so the weekly audit can re-fetch it.
 */

const WIKIPEDIA_SEARCH = (name) =>
  `https://en.wikipedia.org/w/index.php?search=${encodeURIComponent(name)}`;

const WEB_SEARCH = (base, name) => `${base}${encodeURIComponent(name)}`;

const GUIDES = {
  hiking: {
    label: "Search Hiking Project",
    url: (name) => WEB_SEARCH("https://www.hikingproject.com/search?q=", name),
    note: "Trail maps, photos and trip reports on Hiking Project",
  },
  backpacking: {
    label: "Search Hiking Project",
    url: (name) => WEB_SEARCH("https://www.hikingproject.com/search?q=", name),
    note: "Multi-day trail maps and reports on Hiking Project",
  },
  snowshoeing: {
    label: "Search Hiking Project",
    url: (name) => WEB_SEARCH("https://www.hikingproject.com/search?q=", name),
    note: "Winter route maps and reports on Hiking Project",
  },
  "mountain-biking": {
    label: "Search MTB Project",
    url: (name) => WEB_SEARCH("https://www.mtbproject.com/search?q=", name),
    note: "Trail maps, photos and reports on MTB Project",
  },
  cycling: {
    label: "Search Trailforks",
    url: (name) => WEB_SEARCH("https://www.trailforks.com/search/?q=", name),
    note: "Route maps and trail reports on Trailforks",
  },
  surfing: {
    label: "Search Surfline",
    url: (name) => WEB_SEARCH("https://www.surfline.com/search?q=", name),
    note: "Break guides and forecasts on Surfline",
  },
  "scuba-diving": {
    label: "Search DiveBuddy",
    url: (name) => WEB_SEARCH("https://www.divebuddy.com/divesite/?search=", name),
    note: "Dive-site maps, reviews and local dive shops",
  },
  kayaking: {
    label: "Search Paddling.com",
    url: (name) => WEB_SEARCH("https://paddling.com/search?q=", name),
    note: "Paddling routes, launches and trip reports",
  },
  whitewater: {
    label: "Search Paddling.com",
    url: (name) => WEB_SEARCH("https://paddling.com/search?q=", name),
    note: "River guides and paddling reports",
  },
  "horse-riding": {
    label: "Search Equitrekking",
    url: (name) => WEB_SEARCH("https://www.equitrekking.com/search?q=", name),
    note: "Riding routes and equestrian travel guides",
  },
  "via-ferrata": {
    label: "Explore via ferrata",
    url: () => "https://www.viaferrata.com/",
    note: "A worldwide via-ferrata directory",
  },
  tubing: {
    label: "Search Wikipedia",
    url: (name) => WIKIPEDIA_SEARCH(name),
    note: "An encyclopaedia search; a dedicated article may not exist",
  },
};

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

/** A maximum of four links keeps the plan block readable on a phone. */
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

  const activity = place.activities?.[0];
  const guide = GUIDES[activity];
  if (guide) {
    add({
      label: guide.label,
      url: guide.url(place.name),
      kind: "guide",
      note: guide.note,
    });
  }

  if (!links.length) {
    add({
      label: "Search Wikipedia",
      url: WIKIPEDIA_SEARCH(place.name),
      kind: "reference",
      note: "An encyclopaedia search; a dedicated article may not exist",
    });
  }

  return links.slice(0, 4);
}
