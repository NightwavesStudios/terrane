/**
 * Outbound destinations that are useful for nearly every record type. These
 * are name searches, not claims that the linked site has an exact page; the
 * caller labels them accordingly. Recreation.gov is the U.S. federal
 * recreation portal and is only offered for U.S. records.
 */
export function wikipediaSearchUrl(name: string): string | null {
  const query = name.trim();
  return query
    ? `https://en.wikipedia.org/w/index.php?search=${encodeURIComponent(query)}`
    : null;
}

export function mountainProjectSearchUrl(name: string): string | null {
  const query = name.trim();
  return query
    ? `https://www.mountainproject.com/search?q=${encodeURIComponent(query)}`
    : null;
}

const UNITED_STATES =
  /^(?:united states(?: of america)?|u\.?s\.?a?\.?|usa)$/i;

export function recreationSearchUrl(
  name: string,
  country: string | null | undefined,
): string | null {
  const query = name.trim();
  if (!query || !country || !UNITED_STATES.test(country.trim())) {
    return null;
  }
  return `https://www.recreation.gov/search?q=${encodeURIComponent(query)}`;
}
