/**
 * The source registry and doability policy for the public catalogue.
 *
 * A record is doability-verified only when a live, exact outbound page says
 * this is a place where the activity happens. Identity pages are deliberately
 * not enough:
 *
 * - Wikipedia, Wikidata and OpenStreetMap prove that a feature exists or that a
 *   contributor mapped it; they do not prove that a visitor can go and do the
 *   activity today.
 * - A search URL ("search Mountain Project for ...") is a planning aid, not an
 *   exact record. It never verifies a POI.
 * - A 404, a login wall, a bot wall or a server error is a failed check, not a
 *   silent pass.
 *
 * The accepted classes are:
 *
 * - `land_manager` — a government/land-manager or official destination page.
 * - `project_exact` — an exact Adventure Projects page (area/trail/ski-area),
 *   used only as an outbound link. Terrane never fetches or stores its data.
 * - `specialist_exact` — an exact record on a specialist database for that
 *   activity (for example a flight-site log or a sledding run register).
 * - `operator_exact` — an exact venue/operator/land-manager website, such as
 *   the website tag attached to a named place.
 *
 * Source registry versioning is separate from the data/audit version. A change
 * here invalidates every verdict through `DOABILITY_REGISTRY_VERSION`.
 */

export const DOABILITY_REGISTRY_VERSION = 3;

export const DOABILITY_DEFINITION =
  "A POI is doability-verified only when at least one exact, live outbound source from the source registry responds successfully and establishes that the named place is a place for the recorded activity. Wikipedia, Wikidata, OpenStreetMap, generic search links, identity-only references and client-rendered map shells never verify doability.";

const PROJECT_PATTERNS = [
  {
    id: "mountain-project",
    label: "Mountain Project",
    groups: ["climbing"],
    pattern: /^https?:\/\/(?:www\.)?mountainproject\.com\/(?:area|route)\/\d+(?:\/|$)/i,
  },
  {
    id: "hiking-project",
    label: "Hiking Project",
    groups: ["mountains-trails"],
    pattern: /^https?:\/\/(?:www\.)?hikingproject\.com\/trail\/\d+(?:\/|$)/i,
  },
  {
    id: "mtb-project",
    label: "MTB Project",
    groups: ["cycling-riding"],
    pattern: /^https?:\/\/(?:www\.)?mtbproject\.com\/trail\/\d+(?:\/|$)/i,
  },
  {
    id: "trail-run-project",
    label: "Trail Run Project",
    groups: ["mountains-trails"],
    pattern: /^https?:\/\/(?:www\.)?trailrunproject\.com\/trail\/\d+(?:\/|$)/i,
  },
  {
    id: "powder-project",
    label: "Powder Project",
    groups: ["snow-ice"],
    pattern: /^https?:\/\/(?:www\.)?powderproject\.com\/(?:ski-area|trail)\/\d+(?:\/|$)/i,
  },
];

const SPECIALIST_PATTERNS = [
  {
    id: "flightlog",
    label: "Flightlog paragliding site",
    groups: ["air"],
    pattern: /^https?:\/\/(?:www\.)?flightlog\.org\/(?:site|flight)\//i,
  },
  {
    id: "winterrodeln",
    label: "Winterrodeln run register",
    groups: ["snow-ice"],
    pattern: /^https?:\/\/(?:www\.)?winterrodeln\.org\//i,
  },
  {
    id: "dive-links",
    label: "Dive Links site record",
    groups: ["water"],
    pattern: /^https?:\/\/(?:www\.)?dive-links\.com\//i,
  },
  {
    id: "bergsteigen",
    label: "Bergsteigen route/summit record",
    groups: ["mountains-trails", "climbing"],
    pattern: /^https?:\/\/(?:www\.)?bergsteigen\.com\//i,
  },
  {
    id: "peakbagger",
    label: "Peakbagger summit record",
    groups: ["mountains-trails"],
    pattern: /^https?:\/\/(?:www\.)?peakbagger\.com\/peak\.aspx\?pid=\d+/i,
  },
  {
    id: "summitpost",
    label: "SummitPost summit record",
    groups: ["mountains-trails"],
    pattern: /^https?:\/\/(?:www\.)?summitpost\.org\/[^/?#]+\/\d+(?:\/|$)/i,
  },
  {
    id: "parkrun",
    label: "parkrun event",
    groups: ["mountains-trails"],
    pattern: /^https?:\/\/(?:www\.)?parkrun\.org\.uk\//i,
  },
  {
    id: "schweizmobil",
    label: "SchweizMobil official route",
    groups: ["mountains-trails", "cycling-riding"],
    pattern: /^https?:\/\/(?:www\.)?schweizmobil\.ch\//i,
  },
  {
    id: "radrouting-tirol",
    label: "Land Tirol cycling route",
    groups: ["cycling-riding"],
    pattern: /^https?:\/\/(?:www\.)?radrouting\.tirol\//i,
  },
  {
    id: "ravel-wallonie",
    label: "Ravel Wallonie official route",
    groups: ["cycling-riding"],
    pattern: /^https?:\/\/(?:www\.)?ravel\.wallonie\.be\//i,
  },
  {
    id: "fietssnelwegen",
    label: "Fietssnelwegen official route",
    groups: ["cycling-riding"],
    pattern: /^https?:\/\/(?:www\.)?fietssnelwegen\.be\//i,
  },
  {
    id: "polish-ski-register",
    label: "Polish ski register",
    groups: ["snow-ice"],
    pattern: /^https?:\/\/(?:sk\.)?gis\.gov\.pl\//i,
  },
];

const LAND_MANAGER_HOSTS = [
  /(^|\.)nps\.gov$/i,
  /(^|\.)fs\.usda\.gov$/i,
  /(^|\.)blm\.gov$/i,
  /(^|\.)recreation\.gov$/i,
  /(^|\.)usgs\.gov$/i,
  /(^|\.)fws\.gov$/i,
  /(^|\.)nifc\.gov$/i,
  /(^|\.)parks\.(?:wa|ca|or|co|ut|vt|ny|nj|pa|md|va|nc|tn|mi|mn|wi|mo|tx|az|nm|id|mt|wy|ak|hi)\.gov$/i,
  /(^|\.)dcnr\.pa\.gov$/i,
  /(^|\.)gov$/i,
  /(^|\.)gov\.pl$/i,
  /(^|\.)admin\.ch$/i,
  /(^|\.)tirol\.gv\.at$/i,
];

const IDENTITY_HOSTS = [
  /(^|\.)wikipedia\.org$/i,
  /(^|\.)wikidata\.org$/i,
  /(^|\.)openstreetmap\.org$/i,
  /(^|\.)openskimap\.org$/i,
];

const SOCIAL_OR_AGGREGATOR_HOSTS = [
  /(^|\.)facebook\.com$/i,
  /(^|\.)instagram\.com$/i,
  /(^|\.)twitter\.com$/i,
  /(^|\.)x\.com$/i,
  /(^|\.)youtube\.com$/i,
  /(^|\.)tiktok\.com$/i,
  /(^|\.)tripadvisor\./i,
  /(^|\.)yelp\./i,
  /(^|\.)google\./i,
  /(^|\.)bing\.com$/i,
  /(^|\.)mapcarta\.com$/i,
  /(^|\.)komoot\.com$/i,
  /(^|\.)wikiloc\.com$/i,
  /(^|\.)alltrails\.com$/i,
  /(^|\.)outdooractive\.com$/i,
  /(^|\.)bergfex\.(?:com|at|ch|it|si)$/i,
  /(^|\.)strava\.com$/i,
  /(^|\.)garmin\.com$/i,
  /(^|\.)reddit\.com$/i,
  /(^|\.)pinterest\.com$/i,
  /(^|\.)foursquare\.com$/i,
  /(^|\.)booking\.com$/i,
  /(^|\.)airbnb\.com$/i,
];

const SEARCH_MARKERS =
  /(?:\/search(?:\/|$)|[?&](?:q|query|search|s|term)=|\/results(?:\/|$))/i;

function hostOf(url) {
  try {
    return new URL(url).hostname.toLowerCase();
  } catch {
    return "";
  }
}

function isExactHttpUrl(url) {
  if (typeof url !== "string") return false;
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    return false;
  }
  return (
    (parsed.protocol === "http:" || parsed.protocol === "https:") &&
    !SEARCH_MARKERS.test(`${parsed.pathname}${parsed.search}`)
  );
}

function isBareHomepage(url) {
  try {
    const parsed = new URL(url);
    const pathname = parsed.pathname.replace(/\/+$/, "");
    return (
      !parsed.search &&
      (pathname === "" || /^\/index\.(?:html?|php|aspx)$/i.test(pathname))
    );
  } catch {
    return false;
  }
}

function groupMatches(entry, group) {
  return !group || entry.groups.includes(group);
}

/**
 * Classify one outbound source. The returned class is descriptive; `accepted`
 * is true only for a class that can verify doability after a live check.
 */
export function classifyDoabilitySource(url, { kind = "", group = "", label = "" } = {}) {
  if (!isExactHttpUrl(url)) {
    return {
      accepted: false,
      class: "identity_or_search",
      reason: SEARCH_MARKERS.test(String(url)) ? "search_url" : "invalid_url",
      registryId: null,
    };
  }

  const host = hostOf(url);
  if (!host) {
    return {
      accepted: false,
      class: "identity_or_search",
      reason: "invalid_url",
      registryId: null,
    };
  }

  if (IDENTITY_HOSTS.some((pattern) => pattern.test(host))) {
    return {
      accepted: false,
      class: "identity",
      reason: "identity_source_is_not_doability_proof",
      registryId: null,
    };
  }

  if (isBareHomepage(url)) {
    return {
      accepted: false,
      class: "identity_or_search",
      reason: "generic_homepage",
      registryId: null,
    };
  }

  const project = PROJECT_PATTERNS.find(
    (entry) => entry.pattern.test(url) && groupMatches(entry, group),
  );
  if (project) {
    return {
      accepted: true,
      class: "project_exact",
      reason: `${project.id}_exact_page`,
      registryId: project.id,
      label: project.label,
    };
  }

  const specialist = SPECIALIST_PATTERNS.find(
    (entry) => entry.pattern.test(url) && groupMatches(entry, group),
  );
  if (specialist) {
    return {
      accepted: true,
      class: "specialist_exact",
      reason: `${specialist.id}_exact_page`,
      registryId: specialist.id,
      label: specialist.label,
    };
  }

  if (LAND_MANAGER_HOSTS.some((pattern) => pattern.test(host))) {
    if (host.endsWith("recreation.gov") && /\/search(?:\/|$)/i.test(url)) {
      return {
        accepted: false,
        class: "identity_or_search",
        reason: "search_url",
        registryId: null,
      };
    }
    return {
      accepted: true,
      class: "land_manager",
      reason: "land_manager_page",
      registryId: "land-manager",
      label: label || "Land manager page",
    };
  }

  if (SOCIAL_OR_AGGREGATOR_HOSTS.some((pattern) => pattern.test(host))) {
    return {
      accepted: false,
      class: "social_or_aggregator",
      reason: "social_or_aggregator_page",
      registryId: null,
    };
  }

  if (kind === "official") {
    return {
      accepted: true,
      class: "operator_exact",
      reason: "official_source_page",
      registryId: "official-source",
      label: label || "Official source",
    };
  }

  if (kind === "website") {
    return {
      accepted: true,
      class: "operator_exact",
      reason: "operator_website",
      registryId: "operator-website",
      label: label || "Operator website",
    };
  }

  if (kind === "reference") {
    return {
      accepted: false,
      class: "identity",
      reason: "reference_is_not_doability_proof",
      registryId: null,
    };
  }

  return {
    accepted: false,
    class: "identity",
    reason: "source_class_not_doability_proof",
    registryId: null,
  };
}

/** The compact source classes used in the report and in the UI badge. */
export const SOURCE_CLASS_LABELS = {
  land_manager: "Government / land manager",
  project_exact: "Exact Adventure Projects page",
  specialist_exact: "Exact specialist record",
  operator_exact: "Operator / destination website",
  identity: "Identity only (not doability proof)",
  identity_or_search: "Identity or search only",
  social_or_aggregator: "Social or aggregator page",
};

/**
 * Per-discipline source policy. The classifier applies the same accepted
 * classes everywhere; this table records which concrete publisher is expected
 * for each activity family, and is included in the operator report so a
 * failure can be read as “the right kind of source is missing”, not as an
 * unexplained dead link.
 */
export const DISCIPLINE_SOURCE_POLICY = {
  climbing: {
    accepted: ["project_exact", "land_manager", "specialist_exact", "operator_exact"],
    preferred: ["Mountain Project exact area/route", "official crag or access fund", "land-manager page"],
  },
  mountains: {
    accepted: ["project_exact", "land_manager", "specialist_exact", "operator_exact"],
    preferred: ["Hiking Project exact trail", "Trail Run Project exact trail", "NPS/USFS/BLM/state park page"],
  },
  caving: {
    accepted: ["land_manager", "operator_exact"],
    preferred: ["official show-cave operator", "national/state cave register"],
  },
  paddling: {
    accepted: ["land_manager", "operator_exact", "specialist_exact"],
    preferred: ["official river/lake access page", "state or federal waterway page"],
  },
  water: {
    accepted: ["land_manager", "operator_exact", "specialist_exact"],
    preferred: ["official swim/dive/surf site", "coastal or marine-management page"],
  },
  cycling: {
    accepted: ["project_exact", "land_manager", "specialist_exact", "operator_exact"],
    preferred: ["MTB Project exact trail", "official cycling route", "land-manager trail page"],
  },
  snow: {
    accepted: ["project_exact", "land_manager", "specialist_exact", "operator_exact"],
    preferred: ["Powder Project exact ski area/trail", "official ski-area or winter-access page"],
  },
  air: {
    accepted: ["land_manager", "specialist_exact", "operator_exact"],
    preferred: ["official launch-site page", "Flightlog exact site", "land-manager page"],
  },
};

export const DISCIPLINE_POLICY_BY_GROUP = {
  climbing: DISCIPLINE_SOURCE_POLICY.climbing,
  "mountains-trails": DISCIPLINE_SOURCE_POLICY.mountains,
  caving: DISCIPLINE_SOURCE_POLICY.caving,
  paddling: DISCIPLINE_SOURCE_POLICY.paddling,
  water: DISCIPLINE_SOURCE_POLICY.water,
  "cycling-riding": DISCIPLINE_SOURCE_POLICY.cycling,
  "snow-ice": DISCIPLINE_SOURCE_POLICY.snow,
  air: DISCIPLINE_SOURCE_POLICY.air,
};

export const SOURCE_REGISTRY = {
  version: DOABILITY_REGISTRY_VERSION,
  definition: DOABILITY_DEFINITION,
  classes: SOURCE_CLASS_LABELS,
  projects: PROJECT_PATTERNS.map(({ id, label, groups }) => ({ id, label, groups })),
  specialists: SPECIALIST_PATTERNS.map(({ id, label, groups }) => ({
    id,
    label,
    groups,
  })),
  disciplines: DISCIPLINE_SOURCE_POLICY,
  landManagerHosts: LAND_MANAGER_HOSTS.map((pattern) => pattern.source),
};
