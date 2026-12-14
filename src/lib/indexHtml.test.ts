/**
 * `index.html` holds one title and one description.
 *
 * Vite copies this file to `dist/index.html` for every route, so a second
 * `<title>` here would follow every page into the build. Each static tag is
 * marked `data-fallback`, because the page removes it once React has added its
 * own tags; an unmarked tag would stay and make a duplicate pair in the head.
 */
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = process.cwd();

/** The source file, and the build output when a build has run. */
const FILES = ["index.html", "dist/index.html"].filter((file) =>
  existsSync(path.join(ROOT, file)),
);

function countOf(html: string, pattern: RegExp): number {
  return (html.match(pattern) ?? []).length;
}

describe("index.html head", () => {
  for (const file of FILES) {
    const html = readFileSync(path.join(ROOT, file), "utf8");

    it(`${file} has one title and one description`, () => {
      expect(countOf(html, /<title\b/gi), "title tags").toBe(1);
      expect(
        countOf(html, /<meta[^>]*\bname=["']description["']/gi),
        "description tags",
      ).toBe(1);
      expect(
        countOf(html, /<meta[^>]*\bname=["']robots["']/gi),
        "robots tags",
      ).toBeLessThanOrEqual(1);
    });

    it(`${file} marks every static head tag as a fallback`, () => {
      expect(html).toMatch(/<title[^>]*\bdata-fallback\b/);
      expect(html).toMatch(/<meta[^>]*\bname=["']description["'][^>]*\bdata-fallback\b|<meta[^>]*\bdata-fallback\b[^>]*\bname=["']description["']/);
    });
  }
});
