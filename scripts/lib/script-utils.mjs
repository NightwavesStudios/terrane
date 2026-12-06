/**
 * Small helpers shared by the verification scripts.
 *
 * These runs happen in CI and by hand; keeping JSON formatting, number
 * formatting, count merging and the esbuild bridge in one place stops the
 * catalogue, doability and exposure reports from drifting apart.
 */
import { mkdirSync, readFileSync, unlinkSync, writeFileSync } from "node:fs";
import path from "node:path";
import process from "node:process";
import { pathToFileURL } from "node:url";
import { build } from "esbuild";

export function readJson(file) {
  return JSON.parse(readFileSync(file, "utf8"));
}

export function writeJson(file, value) {
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`, "utf8");
}

export function formatNumber(value) {
  return Number(value).toLocaleString("en-US");
}

/** Merge reason/count maps, largest first. */
export function mergeCounts(...parts) {
  const merged = {};
  for (const part of parts) {
    for (const [key, count] of Object.entries(part)) {
      merged[key] = (merged[key] ?? 0) + count;
    }
  }
  return Object.fromEntries(
    Object.entries(merged).sort((left, right) => right[1] - left[1]),
  );
}

/**
 * Bundle a tiny TypeScript entry so a Node script reads the same static data
 * the client imports. The entry and bundle are temporary files in the
 * repository root, where relative imports such as ./src/data/catalogue.ts
 * resolve, and are removed even when the build fails.
 */
export async function importBundledModule(root, name, source) {
  const entryFile = path.join(root, `.${name}-entry-${process.pid}.ts`);
  const outputFile = path.join(root, `.${name}-bundle-${process.pid}.mjs`);
  writeFileSync(entryFile, source, "utf8");
  try {
    await build({
      entryPoints: [entryFile],
      outfile: outputFile,
      bundle: true,
      platform: "node",
      format: "esm",
      target: "node20",
      logLevel: "silent",
    });
    return await import(`${pathToFileURL(outputFile).href}?v=${Date.now()}`);
  } finally {
    for (const file of [entryFile, outputFile]) {
      try {
        unlinkSync(file);
      } catch {
        // best effort
      }
    }
  }
}
