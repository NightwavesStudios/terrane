/**
 * Shared name rules for activity places.
 *
 * The generated and curated layers use the same definition of a business or
 * facility name so a record cannot pass one check and fail the other. The
 * rules target business words and activity businesses, not ordinary place
 * names that happen to contain a word such as "Center", "Harbour" or "Tours".
 */

/** Accommodation or a facility that is not an activity destination. */
const ACCOMMODATION =
  /\b(lodge|hotel|motel|hostel|resort|campground|camp site|guesthouse|guest house|guest cent(?:er|re)|b&b|bed and breakfast|chalet|apartment|accommodation|holiday cent(?:er|re)|vacation cent(?:er|re)|centre de vacances|hut|haus|inn)\b/i;

/** An activity business: surf school, dive centre, horse stable, bike shop. */
const ACTIVITY_BUSINESS =
  /\b(?:surf\w*|dive|diving|scuba|tauch\w*|plong\w*|escafandr\w*|riding|reit\w*|pferde\w*|equestrian|kite\w*|paddle\w*|canoe\w*|kayak\w*|bike\w*|cycle\w*|climb\w*|hike\w*|hiking|paraglid\w*|hang[- ]?glid\w*|freediv\w*|free[- ]?div\w*|apnea|raft\w*|canyon\w*|snorkel\w*|sup)\b.{0,40}\b(?:club|school|academy|centre|center|shop|store|stables?|guides?|tours?|rentals?|resort)\b/i;

/** A business word used as the head of the name. */
const BUSINESS_END =
  /\b(?:club|school|academy|stables?|shop|store|outfitter|charter|guided tours|guide service)\s*$/i;

/** Compound non-English facility names, plus named rescue/retail sites. */
const FACILITY_COMPOUND =
  /(?:tauchsport|tauchclub|tauchschule|tauchstation|duikclub|plong[eé]e|escafandrisme|escafandrismo|reitverein|pferdeverein|reitschule|reitstall|pferdehof|wasserwacht)/i;

/** A Russian/Ukrainian activity venue: dive school, kayak rental, bike shop. */
const ACTIVITY_VENUE_CYRILLIC =
  /(?:дайв|фридайв|каяк|рафт|параплан|дельтаплан|скалолаз|вело|конн)\w*.{0,30}(?:школ|клуб|центр|магазин|прокат)|(?:школ|клуб|центр|магазин|прокат)\w*.{0,30}(?:дайв|фридайв|каяк|рафт|параплан|дельтаплан|скалолаз|вело|конн)/i;

/**
 * A retail or rescue label joined to an activity word without the usual
 * "school/shop/centre" suffix. These are businesses, not destinations.
 */
const ACTIVITY_RETAIL =
  /\b(?:surf|dive|tauch|kite|paddle|canoe|kayak|bike)\w*\s*(?:&|and)\s*(?:glisse|sport|sports|shop|store)\b/i;

/** Wikidata item id used as a name instead of a place name. */
const WIKIDATA_ID = /^Q\d+$/i;

/** A placeholder or editorial test row rather than a place. */
const PLACEHOLDER =
  /^(?:test|todo|tbd|n\/a|na|unknown|unnamed|no name|name|placeholder|proposed|construction|closed)$/i;

export function facilityNameReason(name) {
  const value = String(name ?? "");
  if (ACCOMMODATION.test(value)) return "accommodation/facility name";
  if (ACTIVITY_BUSINESS.test(value)) return "activity business name";
  if (BUSINESS_END.test(value)) return "business name";
  if (FACILITY_COMPOUND.test(value)) return "non-English facility name";
  if (ACTIVITY_VENUE_CYRILLIC.test(value)) return "non-English activity venue name";
  if (ACTIVITY_RETAIL.test(value)) return "activity retail or rescue name";
  return null;
}

export function malformedNameReason(name) {
  const value = String(name ?? "").trim();
  if (WIKIDATA_ID.test(value)) return "Wikidata id used as a name";
  if (PLACEHOLDER.test(value)) return "placeholder name";
  if (!value || value.length < 3 || !/\p{L}{2}/u.test(value)) return "no usable name text";
  if (/https?:\/\/|www\.|<[a-z!/][^>]*>|[\u0000-\u001f]|\n|\t/i.test(value)) {
    return "markup or control text in name";
  }
  if (/^[\d\s.,;:!?()[\]{}+\-–—_/\\|]+$/u.test(value)) return "punctuation-only name";
  return null;
}

export const ACTIVITY_NAME_RULES_VERSION = 1;
