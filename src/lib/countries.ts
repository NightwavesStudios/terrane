/**
 * Display names for the country strings the open sources publish.
 *
 * The snapshot keeps the source value verbatim; this map only decides how the
 * catalogue presents it. A missing entry is shown unchanged rather than
 * guessed, so a new source country still appears instead of disappearing.
 */
const COUNTRY_NAMES: Record<string, string> = {
  USA: "United States",
  "United States of America": "United States",
  "Virgin Islands, U.S.": "U.S. Virgin Islands",
  "Lao People's Democratic Republic": "Laos",
  "People's Republic of China": "China",
  "Czech Republic": "Czechia",
  "East Timor": "Timor-Leste",
  "The Bahamas": "Bahamas",
  "United Republic of Tanzania": "Tanzania",
  "Hong Kong S.A.R.": "Hong Kong",
  "Macao S.A.R": "Macao",
  "Republic of Serbia": "Serbia",
  "Republic of the Congo": "Congo",
  eSwatini: "Eswatini",
  "Aland": "Åland",
  "Saint Barthelemy": "Saint Barthélemy",
};

/** The common English name for a source country label. */
export function countryName(source: string): string {
  return COUNTRY_NAMES[source] ?? source;
}
