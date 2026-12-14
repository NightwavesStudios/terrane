// @vitest-environment jsdom
/**
 * The head tags reach the document head in a DOM, and a page change replaces
 * them.
 *
 * The static-markup test proves each page renders its tags; this one proves
 * React moves them into `<head>`, which is what a browser and a crawler that
 * runs JavaScript see. It runs in jsdom, not a real browser.
 */
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";
import PageMetaTags from "./PageMetaTags";
import { fixedPageMeta, SITE_ORIGIN } from "../lib/siteMeta";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement | null = null;
let root: Root | null = null;

function mount(pagePath: string) {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => {
    root!.render(<PageMetaTags meta={fixedPageMeta(pagePath)} />);
  });
}

afterEach(() => {
  act(() => {
    root?.unmount();
  });
  container?.remove();
  container = null;
  root = null;
});

describe("PageMetaTags", () => {
  it("puts the title, description, canonical link and social cards in the head", () => {
    mount("/places");
    expect(document.title).toBe("Climbing places — Terrane");
    expect(
      document.head
        .querySelector('meta[name="description"]')
        ?.getAttribute("content"),
    ).toBeTruthy();
    expect(
      document.head
        .querySelector('link[rel="canonical"]')
        ?.getAttribute("href"),
    ).toBe(`${SITE_ORIGIN}/places`);
    expect(
      document.head
        .querySelector('meta[property="og:image"]')
        ?.getAttribute("content"),
    ).toContain("/icon-180.png");
    expect(
      document.head
        .querySelector('meta[name="robots"]')
        ?.getAttribute("content"),
    ).toBe("index, follow");
  });

  it("replaces the head tags when the page changes", () => {
    mount("/places");
    act(() => {
      root!.render(<PageMetaTags meta={fixedPageMeta("/caving")} />);
    });
    expect(document.title).toBe("Caving places — Terrane");
    expect(document.head.querySelectorAll("title").length).toBe(1);
    expect(
      document.head.querySelector('link[rel="canonical"]')?.getAttribute("href"),
    ).toBe(`${SITE_ORIGIN}/caving`);
  });

  it("keeps a private page out of the index", () => {
    mount("/settings");
    expect(document.title).toBe("Settings — Terrane");
    expect(
      document.head
        .querySelector('meta[name="robots"]')
        ?.getAttribute("content"),
    ).toBe("noindex, nofollow");
  });
});
