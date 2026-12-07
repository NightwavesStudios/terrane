#!/usr/bin/env node
/**
 * Resolve every photograph the published detail pages can serve.
 *
 * A URL string in a generated snapshot is not evidence that an image exists.
 * This asks the Commons API for the imageinfo of every stored file title,
 * rejects missing files and non-image MIME types, checks local `/photos/`
 * assets on disk, and optionally HEAD-checks a small live sample. A full
 * catalogue audit should not hammer upload.wikimedia.org for five thousand
 * thumbnails; the Commons imageinfo is the authoritative existence check.
 *
 * Usage:
 *   node scripts/check-photo-integrity.mjs
 *   node scripts/check-photo-integrity.mjs --head-sample 24
 *   node scripts/check-photo-integrity.mjs --json
 */
import { readFile, readdir, stat } from "node:fs/promises";
import process from "node:process";
import { resolveImages } from "./lib/photo-source.mjs";

const args = process.argv.slice(2);
const headSampleArg = args.indexOf("--head-sample");
const headSample =
  headSampleArg >= 0
    ? Math.max(0, Number(args[headSampleArg + 1]) || 0)
    : 0;

async function publishedActivitySlugs() {
  const groups = [
    "climbing",
    "mountains-trails",
    "caving",
    "paddling",
    "water",
    "cycling-riding",
    "snow-ice",
    "air",
  ];
  const slugs = new Set();
  for (const group of groups) {
    for (let chunk = 0; chunk < 4; chunk += 1) {
      const bundle = JSON.parse(
        await readFile(
          `public/data/activity/${group}/${chunk}.json`,
          "utf8",
        ),
      );
      for (const place of bundle.places ?? []) slugs.add(place.slug);
    }
  }
  return slugs;
}

async function loadPhotoRecords() {
  const [activity, cave, climbing, place] = await Promise.all([
    readFile("data/activity-photos.json", "utf8").then(JSON.parse),
    readFile("data/cave-photos.json", "utf8").then(JSON.parse),
    readFile("data/climbing-photos.json", "utf8").then(JSON.parse),
    readFile("data/place-photos.json", "utf8").then(JSON.parse),
  ]);
  const activityPublished = await publishedActivitySlugs();
  return [
    {
      kind: "activity",
      records: (activity.records ?? []).filter((row) =>
        activityPublished.has(row.slug),
      ),
    },
    { kind: "cave", records: cave.records ?? [] },
    { kind: "climbing", records: climbing.records ?? [] },
    { kind: "place", records: place.records ?? [] },
  ];
}

async function localPhotos() {
  const names = await readdir("public/photos");
  const files = [];
  for (const name of names) {
    if (!/\.(?:jpe?g|png|gif|webp|avif|svg)$/i.test(name)) continue;
    const path = `public/photos/${name}`;
    const info = await stat(path);
    files.push({ path, bytes: info.size });
  }
  return files;
}

async function checkHead(url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 25_000);
  try {
    const response = await fetch(url, {
      method: "HEAD",
      headers: {
        "User-Agent":
          "TerranePhotoAudit/1.0 (catalogue image integrity; https://github.com/NightwavesStudios/terrane)",
        Accept: "image/*",
      },
      redirect: "follow",
      signal: controller.signal,
    });
    return {
      url,
      ok: response.ok && /^image\//i.test(response.headers.get("content-type") ?? ""),
      status: response.status,
      type: response.headers.get("content-type") ?? "",
    };
  } catch (error) {
    return { url, ok: false, status: 0, error: String(error) };
  } finally {
    clearTimeout(timer);
  }
}

async function main() {
  const groups = await loadPhotoRecords();
  const titles = [
    ...new Set(
      groups.flatMap((group) =>
        group.records
          .map((record) => record.title)
          .filter((title) => typeof title === "string" && title.trim()),
      ),
    ),
  ];
  console.log(
    `Photo records: ${groups.map((group) => `${group.kind} ${group.records.length}`).join(", ")}.`,
  );
  console.log(`Unique Commons file titles: ${titles.length}.`);

  const resolved = titles.length ? await resolveImages(titles) : new Map();
  const broken = [];
  let recordCount = 0;
  let resolvedRecords = 0;
  for (const group of groups) {
    for (const record of group.records) {
      recordCount += 1;
      if (!record.title) {
        broken.push({ kind: group.kind, record, reason: "no file title" });
      } else if (!resolved.has(record.title)) {
        broken.push({
          kind: group.kind,
          record,
          reason: "Commons file missing or not an image",
        });
      } else if (!record.thumbnailUrl || !record.width || !record.height) {
        broken.push({
          kind: group.kind,
          record,
          reason: "incomplete generated photo record",
        });
      }
    }
  }

  const local = await localPhotos();
  const localBroken = local.filter((file) => file.bytes === 0);
  const perKind = headSample
    ? Math.max(1, Math.ceil(headSample / groups.length))
    : 0;
  const sampleRecords = groups
    .flatMap((group) =>
      group.records
        .filter((record) => record.thumbnailUrl)
        .slice(0, perKind)
        .map((record) => ({ kind: group.kind, record })),
    )
    .slice(0, headSample);
  const headResults = [];
  for (const entry of sampleRecords) {
    headResults.push({
      kind: entry.kind,
      title: entry.record.title,
      ...(await checkHead(entry.record.thumbnailUrl)),
    });
  }
  const headBroken = headResults.filter((result) => !result.ok);

  for (const group of groups) {
    for (const record of group.records) {
      if (record.title && resolved.has(record.title)) resolvedRecords += 1;
    }
  }
  console.log(`Resolved through Commons: ${resolvedRecords}/${recordCount} records.`);
  console.log(`Broken or incomplete records: ${broken.length}.`);
  for (const item of broken.slice(0, 40)) {
    console.log(
      `  ${item.kind}:${item.record.slug ?? item.record.key ?? item.record.name} — ${item.reason} — ${item.record.title ?? "(no title)"}`,
    );
  }
  if (broken.length > 40) console.log(`  … ${broken.length - 40} more`);
  console.log(`Local photos: ${local.length}; empty local files: ${localBroken.length}.`);
  for (const file of localBroken) console.log(`  empty local photo: ${file.path}`);
  if (headSample) {
    console.log(
      `HEAD sample: ${headResults.length} checked, ${headBroken.length} failed.`,
    );
    for (const result of headBroken) {
      console.log(`  ${result.status || "ERR"} ${result.type || result.error || ""} ${result.url}`);
    }
  }
  if (args.includes("--json")) {
    console.log(JSON.stringify({ broken, localBroken, headResults }, null, 2));
  }
  process.exitCode =
    broken.length || localBroken.length || headBroken.length ? 1 : 0;
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
