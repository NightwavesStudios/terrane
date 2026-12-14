/* The map layers panel is one floating panel. On a laptop the owner can drag
   its edge, and both the chosen width and the open state survive a reload. On
   a phone the panel is full width, so the drag is not offered. */

export const LAYERS_PANEL_MIN_WIDTH = 248;
export const LAYERS_PANEL_MAX_WIDTH = 560;
export const LAYERS_PANEL_DEFAULT_WIDTH = 300;
/* At or below this viewport width the panel fills the tool column. */
export const LAYERS_PANEL_COMPACT_WIDTH = 820;

const WIDTH_KEY = "terrane.mapLayers.width";
const OPEN_KEY = "terrane.mapLayers.open";

/** Keep a dragged width between the panel limits and inside the viewport. */
export function clampLayersWidth(
  width: number,
  viewportWidth: number,
): number {
  if (!Number.isFinite(width)) return LAYERS_PANEL_DEFAULT_WIDTH;
  const room = viewportWidth > 0 ? viewportWidth - 88 : LAYERS_PANEL_DEFAULT_WIDTH;
  const ceiling = Math.max(
    LAYERS_PANEL_MIN_WIDTH,
    Math.min(LAYERS_PANEL_MAX_WIDTH, room),
  );
  return Math.round(Math.min(Math.max(width, LAYERS_PANEL_MIN_WIDTH), ceiling));
}

function storage(): Storage | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function viewportWidth(): number {
  return typeof window === "undefined" ? LAYERS_PANEL_DEFAULT_WIDTH : window.innerWidth;
}

/** A phone shows the panel only after a tap, so a small screen starts closed. */
export function isCompactViewport(): boolean {
  if (typeof window === "undefined") return false;
  if (typeof window.matchMedia === "function") {
    return window.matchMedia(`(max-width: ${LAYERS_PANEL_COMPACT_WIDTH}px)`).matches;
  }
  return viewportWidth() <= LAYERS_PANEL_COMPACT_WIDTH;
}

export function readLayersWidth(): number {
  const stored = Number(storage()?.getItem(WIDTH_KEY));
  return clampLayersWidth(
    Number.isFinite(stored) && stored > 0 ? stored : LAYERS_PANEL_DEFAULT_WIDTH,
    viewportWidth(),
  );
}

export function storeLayersWidth(width: number): void {
  try {
    storage()?.setItem(WIDTH_KEY, String(Math.round(width)));
  } catch {
    // A blocked storage quota should not stop the current drag.
  }
}

export function readLayersOpen(): boolean {
  const stored = storage()?.getItem(OPEN_KEY);
  if (stored === "open") return true;
  if (stored === "closed") return false;
  return !isCompactViewport();
}

export function storeLayersOpen(open: boolean): void {
  try {
    storage()?.setItem(OPEN_KEY, open ? "open" : "closed");
  } catch {
    // A blocked storage quota should not stop the panel from opening.
  }
}
