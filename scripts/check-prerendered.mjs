#!/usr/bin/env node
/**
 * The build wrote the eight fixed pages as real HTML files, and each one holds
 * one title, one description and one canonical link.
 *
 * This is the gate that keeps a later change from dropping the files, from
 * writing the shell fallback back into them, or from shipping two titles. The
 * root file is checked as well: it must carry the home page's tags and no
 * canonical link, because every deep link without its own file is served from
 * it.
 */
import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import process from "node:process";

const DIST = path.resolve("dist");

/** Every fixed page the prerender writes, with the file that holds it. */
const PAGES = [
  { pagePath: "/", file: "index.html", canonical: null },
  { pagePath: "/explore", file: "explore/index.html", canonical: "https://terrane-r2d2.vercel.app/explore" },
  { pagePath: "/places", file: "places/index.html", canonical: "https://terrane-r2d2.vercel.app/places" },
  { pagePath: "/climbing", file: "climbing/index.html", canonical: "https://terrane-r2d2.vercel.app/climbing" },
  { pagePath: "/caving", file: "caving/index.html", canonical: "https://terrane-r2d2.vercel.app/caving" },
  { pagePath: "/cycling", file: "cycling/index.html", canonical: "https://terrane-r2d2.vercel.app/cycling" },
  { pagePath: "/water", file: "water/index.html", canonical: "https://terrane-r2d2.vercel.app/water" },
  { pagePath: "/about/data", file: "about/data/index.html", canonical: "https://terrane-r2d2.vercel.app/about/data" },
];

const countOf = (text, pattern) => (text.match(pattern) ?? []).length;
const problems = [];

for (const page of PAGES) {
  const file = path.join(DIST, page.file);
  let html;
  try {
    const info = await stat(file);
    if (info.size === 0) throw new Error("empty file");
    html = await readFile(file, "utf8");
  } catch (error) {
    problems.push(`${page.file}: ${error.message}`);
    continue;
  }
  const titles = countOf(html, /<title\b/gi);
  const descriptions = countOf(html, /<meta\b[^>]*name="description"/gi);
  const canonicals = countOf(html, /<link\b[^>]*rel="canonical"/gi);
  if (titles !== 1) problems.push(`${page.file}: ${titles} title tags`);
  if (descriptions !== 1) problems.push(`${page.file}: ${descriptions} description tags`);
  if (!html.includes("<title data-fallback>")) {
    problems.push(`${page.file}: the title is not marked as the fallback`);
  }
  if (page.canonical) {
    if (canonicals !== 1) problems.push(`${page.file}: ${canonicals} canonical links`);
    if (!html.includes(`href="${page.canonical}"`)) {
      problems.push(`${page.file}: no canonical link to ${page.canonical}`);
    }
  } else {
    if (canonicals !== 0) problems.push(`${page.file}: a canonical link on the root file`);
    if (countOf(html, /property="og:url"/gi) !== 0) {
      problems.push(`${page.file}: an og:url on the root file`);
    }
  }
}

if (problems.length) {
  console.error(`The prerendered pages are wrong:\n  ${problems.join("\n  ")}`);
  process.exit(1);
}
console.log(`Prerendered pages present and single-headed: ${PAGES.map((page) => page.file).join(", ")}`);
