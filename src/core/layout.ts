/** Logical stage: 360 units wide; the height follows the space left by the controls. */
export const STAGE_WIDTH = 360;
export const STAGE_MIN_HEIGHT = 368;
export const STAGE_MAX_HEIGHT = 640;

const PORTRAIT_STAGE_SHARE = 0.58;
const DESKTOP_MARGIN = 20;
const HINTS_WIDTH = 210;

export type LayoutMode = 'portrait-deck' | 'landscape-deck' | 'desktop';

export interface StageLayout {
  mode: LayoutMode;
  /** Logical canvas height. */
  height: number;
  cssWidth: number;
  cssHeight: number;
  showHints: boolean;
}

/** Pure layout rule, so every device class can be checked without a browser. */
export function computeLayout(w: number, h: number, deck: boolean, dpr = 1): StageLayout {
  if (deck && h > w) return fit('portrait-deck', w, Math.round(h * PORTRAIT_STAGE_SHARE));
  if (deck) return fit('landscape-deck', w * 0.56, h);

  const availH = h - DESKTOP_MARGIN * 2;
  const availW = w - DESKTOP_MARGIN * 2;
  const layout = integerFit(availW, availH, dpr) ?? fit('desktop', availW, availH, 480);
  layout.showHints = (w - layout.cssWidth) / 2 >= HINTS_WIDTH;
  return layout;
}

function fit(mode: LayoutMode, w: number, h: number, maxHeight = STAGE_MAX_HEIGHT): StageLayout {
  const height = Math.floor(Math.min(maxHeight, Math.max(STAGE_MIN_HEIGHT, (h / w) * STAGE_WIDTH)));
  const scale = Math.min(w / STAGE_WIDTH, h / height);
  return { mode, height, cssWidth: Math.floor(STAGE_WIDTH * scale), cssHeight: Math.floor(height * scale), showHints: false };
}

/** Whole device pixels per art pixel keep pixel art even; null when no such scale fits well. */
function integerFit(w: number, h: number, dpr: number): StageLayout | null {
  for (let device = Math.ceil(1.3 * dpr); device <= 12; device++) {
    const scale = device / dpr;
    const height = Math.min(STAGE_MAX_HEIGHT, Math.floor(h / scale));
    if (height < 400 || STAGE_WIDTH * scale > w) return null;
    // A larger scale is better as long as the stage keeps a tall, portrait shape.
    const next = (device + 1) / dpr;
    if (h / next >= 440 && STAGE_WIDTH * next <= w) continue;
    return { mode: 'desktop', height, cssWidth: STAGE_WIDTH * scale, cssHeight: height * scale, showHints: false };
  }
  return null;
}
