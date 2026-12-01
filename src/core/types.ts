/**
 * Contracts shared by the three modules (see GLOSSARY.md for the terms):
 *
 *   ui ──processBatch()──▶ pipeline ──detectFrames()──▶ cutter
 *
 * Change these only in a backwards-compatible way, or coordinate the change
 * across the cutter, pipeline and ui branches.
 */

/** A rectangle in the pixel coordinates of a Scan. */
export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * The decoded pixels of a Scan: RGBA, 4 bytes per pixel, row by row.
 * Structurally compatible with the browser's `ImageData`, so the cutter can be
 * tested in Node without a canvas.
 */
export interface Pixels {
  readonly width: number;
  readonly height: number;
  readonly data: Uint8ClampedArray;
}

/** Where the Frames of one Scan are. */
export interface Detection {
  /** One rectangle per Frame, in reading order, Gaps and Borders already trimmed. */
  frames: Rect[];
  /** `gaps` when Gaps were found; `ratio` when the Scan was given a Ratio cut. */
  method: 'gaps' | 'ratio';
}

/** Why a file in a Batch produced no Frames. The ui translates each code. */
export type SkipReason = 'unsupported-format' | 'unreadable-image' | 'unreadable-zip';

export interface SkippedFile {
  /** Path of the file inside the Batch, including folders of the zip it came from. */
  path: string;
  reason: SkipReason;
}

export interface BatchProgress {
  /** Scans finished so far, cut or skipped. */
  done: number;
  /** Scans found in the Batch, once known. */
  total: number;
}

export interface BatchResult {
  /** The Bundle: a zip with every Frame. */
  bundle: Blob;
  /** Frames in the Bundle. */
  frameCount: number;
  /** Scans that yielded Frames; Skipped files are not counted. */
  scanCount: number;
  skipped: SkippedFile[];
}

/** Image types Guillotina reads and writes. */
export const SUPPORTED_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
export type SupportedType = (typeof SUPPORTED_TYPES)[number];
