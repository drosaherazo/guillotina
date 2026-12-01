import type { Rect } from '../core/types';

/**
 * The most pixels Guillotina hands to `detectFrames` at once: 4096 × 4096, the
 * largest canvas iOS Safari allows. Bigger Scans are looked at scaled down; their
 * Frames are still cropped from the full-size Scan.
 */
export const MAX_DETECTION_PIXELS = 4096 * 4096;

/** How much to shrink a Scan before looking for its Frames: 1 when it fits. */
export function detectionScale(width: number, height: number, budget = MAX_DETECTION_PIXELS): number {
  const pixels = width * height;
  return pixels <= budget ? 1 : Math.sqrt(budget / pixels);
}

/**
 * Turns the Frames found at `scale` into whole-pixel crops of the full-size Scan.
 * Edges are rounded inwards, so scaling never brings back a sliver of Gap or Border,
 * and crops are kept inside the Scan. Empty crops are dropped; if none is left, the
 * whole Scan is one Frame, so a Scan is never lost.
 */
export function cropRects(frames: readonly Rect[], scale: number, width: number, height: number): Rect[] {
  const crops: Rect[] = [];
  for (const frame of frames) {
    const left = Math.max(0, Math.ceil(frame.x / scale - 1e-6));
    const top = Math.max(0, Math.ceil(frame.y / scale - 1e-6));
    const right = Math.min(width, Math.floor((frame.x + frame.width) / scale + 1e-6));
    const bottom = Math.min(height, Math.floor((frame.y + frame.height) / scale + 1e-6));
    if (right > left && bottom > top) crops.push({ x: left, y: top, width: right - left, height: bottom - top });
  }
  return crops.length > 0 ? crops : [{ x: 0, y: 0, width, height }];
}
