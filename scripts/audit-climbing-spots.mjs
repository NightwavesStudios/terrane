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
import { readFile, readdir, writeFile } from "node:fs/promises";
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
    .filter((file) => /^\d+\.json$/.test(file))
    .sort((left, right) => Number(left.split(".")[0]) - Number(right.split(".")[0]));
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
  /* The verification snapshot supplies the independent identity set; its
     catalogue totals must follow an admission change so the checked snapshot
     and the generated shards cannot disagree. */
  verification.counts = {
    ...verification.counts,
    published: counts.published,
    verified: counts.verified,
    recorded: counts.recorded,
    activityContainers: counts.activityContainers,
    sourceOnly: counts.sourceOnly,
    blocked: counts.suppressed,
  };
  await writeFile(
    VERIFICATION,
    `${JSON.stringify(verification, null, 2)}\n`,
  );
  /* The catalogue-wide report keeps its climbing totals beside the same
     published/quarantined split. A merge changes both, so both follow. */
  const poiReportFile = "data/poi-verification-report.json";
  try {
    const poiReport = JSON.parse(await readFile(poiReportFile, "utf8"));
    const climbing = poiReport.categories?.climbing;
    if (climbing) {
      poiReport.categories.climbing = {
        ...climbing,
        published: counts.published,
        quarantined: counts.suppressed,
        seen: counts.published + counts.suppressed,
      };
      await writeFile(
        poiReportFile,
        `${JSON.stringify(poiReport, null, 2)}\n`,
      );
    }
  } catch {
    /* A first sync may not have written the catalogue-wide report yet. */
  }
  const verificationReport = "data/climbing-verification-report.json";
  try {
    const report = JSON.parse(await readFile(verificationReport, "utf8"));
    report.counts = {
      ...report.counts,
      published: counts.published,
      verified: counts.verified,
      recorded: counts.recorded,
      activityContainers: counts.activityContainers,
      sourceOnly: counts.sourceOnly,
      blocked: counts.suppressed,
    };
    await writeFile(
      verificationReport,
      `${JSON.stringify(report, null, 2)}\n`,
    );
  } catch {
    /* A first sync may not have written the human-readable report yet. */
  }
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
