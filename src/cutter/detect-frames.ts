import type { Detection, Pixels, Rect } from '../core/types';

/** Width : height of a half frame held as a portrait (18 × 24 mm). */
const FRAME_RATIO = 3 / 4;
/** Long side : short side below which a Scan is a single Frame (between 4:3 and 3:2). */
const LONE_FRAME_LIMIT = (4 / 3 + 3 / 2) / 2;

/**
 * Finds the Frames in a Scan.
 *
 * PLACEHOLDER: always gives a Ratio cut. The `cutter` branch replaces it with
 * Gap and Border detection, falling back to `ratioCut` when no Gaps are found.
 */
export function detectFrames(scan: Pixels): Detection {
  return { frames: ratioCut(scan), method: 'ratio' };
}

/**
 * Cuts a Scan into equal Frames along its long side, in reading order:
 * left to right when landscape, top to bottom when portrait.
 */
export function ratioCut({ width, height }: Pick<Pixels, 'width' | 'height'>): Rect[] {
  const landscape = width >= height;
  const long = landscape ? width : height;
  const short = landscape ? height : width;
  // A lone Frame is 4:3 (1.33) on its own; a Pair is already 3:2 (1.5).
  const loneFrame = long / short < LONE_FRAME_LIMIT;
  const count = loneFrame ? 1 : Math.max(1, Math.round(long / (short * FRAME_RATIO)));

  return Array.from({ length: count }, (_, i) => {
    const start = Math.round((i * long) / count);
    const end = Math.round(((i + 1) * long) / count);
    return landscape
      ? { x: start, y: 0, width: end - start, height }
      : { x: 0, y: start, width, height: end - start };
  });
}
