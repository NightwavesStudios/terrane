/**
 * Discover global mountain candidates from Wikidata.
 *
 * This is a discovery and qualification pass, not an import. It queries a
 * bounded set of mountains with >= 1,000 m recorded prominence, rejects invalid
 * claims and existing peak identities, deduplicates the source and writes a
 * review shortlist. Nothing here is public and nothing is published.
 *
 * Usage:
 *   node scripts/discover-mountains.mjs
 *   node scripts/discover-mountains.mjs --input /path/to/raw-wikidata.json
 *
 * The raw JSON is the SPARQL response with format=json. The script uses Vite's
 * SSR loader to read the existing peak catalogue without duplicating it.
 */
import { readFile, writeFile } from "node:fs/promises";
import process from "node:process";
import { createServer } from "vite";

const QUERY = `SELECT ?item ?itemLabel ?coord
  (MAX(?promM) AS ?prom)
  (MAX(?elevM) AS ?elev)
  (SAMPLE(?countryLabel) AS ?country)
  (SAMPLE(?countryCode) AS ?cc)
  (SAMPLE(?article) AS ?article)
WHERE {
  ?item wdt:P31/wdt:P279* wd:Q8502 ; wdt:P625 ?coord .
  ?item p:P2660 ?promStmt .
  ?promStmt psv:P2660 ?promValue .
  ?promValue wikibase:quantityAmount ?promAmount ;
             wikibase:quantityUnit ?promUnit .
  FILTER(?promUnit IN (wd:Q11573, wd:Q3710))
  BIND(IF(?promUnit = wd:Q3710, ?promAmount * 0.3048, ?promAmount) AS ?promM)
  FILTER(?promM >= 1000)
  OPTIONAL {
    ?item p:P2044 ?elevStmt .
    ?elevStmt psv:P2044 ?elevValue .
    ?elevValue wikibase:quantityAmount ?elevAmount ;
               wikibase:quantityUnit ?elevUnit .
    FILTER(?elevUnit IN (wd:Q11573, wd:Q3710))
    BIND(IF(?elevUnit = wd:Q3710, ?elevAmount * 0.3048, ?elevAmount) AS ?elevM)
  }
  OPTIONAL {
    ?item wdt:P17 ?countryItem .
    ?countryItem rdfs:label ?countryLabel .
    FILTER(LANG(?countryLabel) = "en")
    OPTIONAL { ?countryItem wdt:P297 ?countryCode }
  }
  OPTIONAL {
    ?article schema:about ?item ;
             schema:isPartOf <https://en.wikipedia.org/> .
  }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "en". }
}
GROUP BY ?item ?itemLabel ?coord
ORDER BY DESC(?prom)
LIMIT 3000`;

const SOURCE_DATE = "2026-11-30";
const GLOBAL_LIMIT = 250;
const TOTAL_LIMIT = 350;
const CANDIDATE_FILE = "data/mountain-candidates.json";
const REPORT_FILE = "data/mountain-discovery-report.json";
const WIKIDATA_ENDPOINT = "https://query.wikidata.org/sparql";

function argument(name) {
  const index = process.argv.indexOf(name);
  return index >= 0 ? process.argv[index + 1] : null;
}

function value(binding) {
  return binding ? Number(binding.value) : NaN;
}

function qidOf(binding) {
  return binding?.value?.split("/").pop() ?? "";
}

function wikidataRecord(binding, parsePoint) {
  return {
    qid: qidOf(binding.item),
    name: binding.itemLabel?.value ?? "",
    country: binding.country?.value ?? "",
    countryCode: binding.cc?.value?.trim().toUpperCase() || undefined,
    ...(parsePoint(binding.coord?.value ?? "") ?? { lat: NaN, lon: NaN }),
    elevationM: value(binding.elev),
    prominenceM: value(binding.prom),
    article: binding.article?.value ?? null,
  };
}

async function fetchWikidata() {
  let lastError;
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    try {
      const response = await fetch(
        `${WIKIDATA_ENDPOINT}?format=json&query=${encodeURIComponent(QUERY)}`,
        {
          headers: {
            "user-agent":
              "Terrane/0.1 (global mountain candidate research; contact via project repository)",
            accept: "application/sparql-results+json",
          },
          signal: AbortSignal.timeout(180_000),
        },
      );
      if (!response.ok) {
        throw new Error(`Wikidata returned HTTP ${response.status}`);
      }
      const payload = await response.json();
      if (!Array.isArray(payload.results?.bindings)) {
        throw new Error("Wikidata response is not a SPARQL JSON result");
      }
      return payload;
    } catch (error) {
      lastError = error;
      console.warn(
        `Wikidata query failed (attempt ${attempt}/3): ${error.message}`,
      );
      if (attempt < 3) {
        await new Promise((resolve) => setTimeout(resolve, attempt * 5_000));
      }
    }
  }
  throw lastError;
}

async function loadProjectModules() {
  const server = await createServer({
    server: { middlewareMode: true },
    appType: "custom",
    logLevel: "silent",
  });
  try {
    const [catalogue, discovery, pipeline] = await Promise.all([
      server.ssrLoadModule("/src/data/catalogue.ts"),
      server.ssrLoadModule("/src/lib/mountainDiscovery.ts"),
      server.ssrLoadModule("/src/lib/candidatePipeline.ts"),
    ]);
    return {
      PEAKS: catalogue.PEAKS,
      discovery,
      pipeline,
    };
  } finally {
    await server.close();
  }
}

async function main() {
  const inputPath = argument("--input");
  const payload = inputPath
    ? JSON.parse(await readFile(inputPath, "utf8"))
    : await fetchWikidata();
  const rows = payload.results?.bindings;
  if (!Array.isArray(rows)) throw new Error("No SPARQL bindings found");

  const { PEAKS, discovery, pipeline } = await loadProjectModules();
  const records = rows.map((binding) =>
    wikidataRecord(binding, discovery.parseWikidataPoint),
  );
  const result = discovery.qualifyMountainRecords(records, PEAKS);
  const deduped = discovery.dedupeMountains(result.qualified);
  const selection = discovery.selectMountainCandidates(deduped, {
    globalLimit: GLOBAL_LIMIT,
    totalLimit: TOTAL_LIMIT,
  });

  // Build candidate-pipeline records and keep the input + deterministic audit
  // summary. Nothing is published; every candidate is awaiting human review.
  const known = PEAKS.map((peak) => ({
    id: peak.slug,
    name: peak.name,
    lat: peak.lat,
    lon: peak.lon,
    sourceKeys: [],
  }));

  const candidates = [];
  const checkFailures = [];
  for (const discovered of selection.selected) {
    const input = discovery.mountainCandidateInput(discovered, SOURCE_DATE);
    const built = pipeline.buildCandidate(
      input,
      `mountain-${discovered.qid.toLowerCase()}`,
      new Date(`${SOURCE_DATE}T00:00:00.000Z`),
    );
    const normalized = pipeline.normalizeCandidate(built);
    const checked = pipeline.runCandidateChecks(normalized, known);
    if (checked.status === "rejected") {
      checkFailures.push({
        qid: discovered.qid,
        name: discovered.name,
        reasons: checked.rejectionReasons,
      });
      continue;
    }
    const queued = pipeline.queueCandidate(checked);
    candidates.push({
      qid: discovered.qid,
      name: discovered.name,
      country: discovered.country,
      countryCode: discovered.countryCode,
      latitude: discovered.lat,
      longitude: discovered.lon,
      elevationM: discovered.elevationM,
      prominenceM: discovered.prominenceM,
      article: discovered.article,
      significanceScore: Number(discovered.significance.toFixed(1)),
      reviewPriority: discovery.mountainReviewPriority(discovered),
      status: queued.status,
      proposedId: queued.proposedId,
      duplicateStatus: queued.duplicateStatus,
      checks: queued.checks.map((entry) => ({
        id: entry.id,
        status: entry.status,
        detail: entry.detail,
      })),
      sourceIds: queued.sources.map((source) => source.id),
      input,
    });
  }

  const generatedAt = new Date().toISOString().slice(0, 10);
  await writeFile(
    CANDIDATE_FILE,
    `${JSON.stringify(
      {
        generatedAt,
        source: "Wikidata Query Service",
        sourceUrl: `${WIKIDATA_ENDPOINT}?format=json`,
        license: "CC0-1.0",
        qualification: {
          minimumProminenceM: 1000,
          maximumElevationM: 9000,
          requiresCountry: true,
          requiresElevation: true,
          requiresValidCoordinates: true,
          rejectsProminenceOverElevation: true,
        },
        review: {
          status: "awaiting_review",
          published: 0,
          note: "Human review is required before any candidate can be approved or published.",
        },
        candidates,
      },
      null,
      2,
    )}\n`,
    "utf8",
  );

  const countries = [
    ...new Set(candidates.map((candidate) => candidate.country)),
  ];
  const report = {
    generatedAt,
    source: "Wikidata Query Service",
    query: QUERY,
    sourceUrl: WIKIDATA_ENDPOINT,
    license: "CC0-1.0",
    fetchedRows: rows.length,
    qualified: result.qualified.length,
    deduped: deduped.length,
    selected: candidates.length,
    published: 0,
    countriesSelected: countries.length,
    rejected: {
      ...result.rejected,
      slugCollision: selection.slugCollisions,
      checksFailed: checkFailures.length,
    },
    checkFailures,
    problems: result.problems,
    selection: {
      globalLimit: GLOBAL_LIMIT,
      totalLimit: TOTAL_LIMIT,
      countries,
      priorities: candidates.reduce((counts, candidate) => {
        counts[candidate.reviewPriority] =
          (counts[candidate.reviewPriority] ?? 0) + 1;
        return counts;
      }, {}),
      top: candidates.slice(0, 25).map((candidate) => ({
        name: candidate.name,
        country: candidate.country,
        elevationM: candidate.elevationM,
        prominenceM: candidate.prominenceM,
        reviewPriority: candidate.reviewPriority,
      })),
    },
    limitations: [
      "Wikidata is a discovery index, not an authoritative survey. Prominence and elevation can be unsourced, stale, in mixed units or inconsistent.",
      "One source lineage (Wikidata; Wikipedia links share the same item) is not independent confirmation.",
      "The query is bounded to items with a recorded prominence of at least 1,000 m and does not represent every mountain on Earth.",
      "ISO country and English labels are used for search; border peaks can receive one country.",
      "Access, closures, protection and sensitivity were not assessed.",
      "No candidate was published. Human review, and a separate supporting source, are still required.",
    ],
  };
  await writeFile(REPORT_FILE, `${JSON.stringify(report, null, 2)}\n`, "utf8");

  console.log(
    `Fetched ${rows.length} rows; ${result.qualified.length} qualified, ${deduped.length} after identity dedupe; staged ${candidates.length} candidates.`,
  );
  console.log(
    `Rejected: ${JSON.stringify(report.rejected)}. Published: 0. No candidate is public.`,
  );
  console.log(`Wrote ${CANDIDATE_FILE} and ${REPORT_FILE}.`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
