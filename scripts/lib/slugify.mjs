/**
 * The URL slug rule for generated activity records.
 *
 * Accents are folded, apostrophes dropped and every other run of punctuation
 * becomes one hyphen. An empty result stays empty so each caller can choose its
 * own fallback (a source hash or a country suffix).
 */
export function slugify(value) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80)
    .replace(/-+$/g, "");
}
