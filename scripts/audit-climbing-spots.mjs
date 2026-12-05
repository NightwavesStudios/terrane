/**
 * Re-run the climbing activity and verification audit without fetching.
 *
 * This is the recovery path after a manual edit or a failed sync. The daily
 * OpenBeta sync runs the same rules in-process, so a normal refresh already
 * writes audited shards.
 *
 * Usage:
 *   node scripts/audit-climbing-spots.mjs
 */
import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import process from "node:process";
import {
  auditClimbingRows,
  writeClimbingOutputs,
} from "./lib/climbing-audit.mjs";

const DATA_DIR = "data/climbing-spots";
const VERIFICATION = "data/climbing-verification.json";

async function main() {
  let verification;
  try {
    verification = JSON.parse(await readFile(VERIFICATION, "utf8"));
  } catch {
    throw new Error(
      `${VERIFICATION} is missing. Run npm run sync:climbing-verification first.`,
    );
  }

  const files = (await readdir(DATA_DIR))
    .filter((file) => file.endsWith(".json"))
    .sort();
  const rows = [];
  for (const file of files) {
    rows.push(
      ...JSON.parse(await readFile(path.join(DATA_DIR, file), "utf8")),
    );
  }

  const result = auditClimbingRows(rows, verification);
  if (result.failedChecks.length) {
    throw new Error(
      `The climbing audit failed: ${result.failedChecks
        .map(([check, count]) => `${check}=${count}`)
        .join(", ")}`,
    );
  }

  await writeClimbingOutputs(result);
  const { counts, report } = result;
  const admission = report.admission;
  console.log(
    `Audited ${counts.total.toLocaleString("en-US")} source rows: ` +
      `${counts.published.toLocaleString("en-US")} published ` +
      `(${counts.verified.toLocaleString("en-US")} verified, ` +
      `${counts.recorded.toLocaleString("en-US")} with recorded climbs, ` +
      `${counts.sourceOnly.toLocaleString("en-US")} source-only, ` +
      `${counts.activityContainers.toLocaleString("en-US")} activity containers), ` +
      `${counts.suppressed.toLocaleString("en-US")} blocked.`,
  );
  console.log(
    `Admission: ${admission.knownClosureOrNoAccessBlocked.toLocaleString("en-US")} known closure/private/no-access, ` +
      `${admission.facilityOrTourBlocked.toLocaleString("en-US")} facility/tour ` +
      `(${counts.facilityContainersBlocked.toLocaleString("en-US")} empty facility containers, ` +
      `${counts.reparentedChildren.toLocaleString("en-US")} newly reparented); ` +
      `${admission.facilityOrTourPublished} facility/tour and ` +
      `${admission.knownClosureOrNoAccessPublished} closure/private/no-access still published; ` +
      `${counts.activityUnresolved.toLocaleString("en-US")} activity-unresolved kept source-only; ` +
      `${counts.facilityContainersRetained.toLocaleString("en-US")} facility-named containers retained; ` +
      `${counts.unresolvedFacilityNames.toLocaleString("en-US")} facility-like names unresolved; ` +
      `${counts.accessWordingReview.toLocaleString("en-US")} access-word reviews.`,
  );
  console.log(
    `Published coordinates: ${counts.mappedCoordinates.toLocaleString("en-US")} mapped, ` +
      `${counts.coarseCoordinates.toLocaleString("en-US")} coarse, ` +
      `${counts.missingCoordinates.toLocaleString("en-US")} missing; ` +
      `${counts.countries} countries.`,
  );
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
