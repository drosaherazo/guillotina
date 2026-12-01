import type { Pixels, Rect } from '../../src/core/types';

/**
 * Synthetic Scans for the cutter's tests: Frames of textured, noisy content laid
 * along the long side with Gaps between them, optionally wrapped in a Border with
 * sprocket holes. Each Scan comes with the true position of its Frames.
 */

type Colour = readonly [number, number, number];

export interface SyntheticScanOptions {
  /** Number of Frames in the Scan. */
  frames: number;
  /** Frame size along the Scan's long side, in pixels. */
  frameLength?: number;
  /** Frame size across the Scan (its short side, without Border), in pixels. */
  frameHeight?: number;
  /** Width of each Gap; 0 makes the Frames touch (overlapping exposures). */
  gap?: number;
  /** Colour of the unexposed film in Gaps and Borders. */
  filmColour?: Colour;
  /** Border at both ends of the long side, in pixels. */
  borderEnds?: number;
  /** Border along both long edges, in pixels. */
  borderEdges?: number;
  /** Draws light sprocket holes in the edge Borders. */
  sprockets?: boolean;
  /** Stacks the Frames top to bottom instead of left to right. */
  portrait?: boolean;
  /** Darkens each Frame towards its edges, almost to the film colour. */
  darkEdges?: boolean;
  /** Frames to leave unexposed, which look exactly like the film around them. */
  blankFrames?: number[];
  seed?: number;
}

export interface SyntheticScan {
  scan: Pixels;
  /** True Frames, in Reading order. */
  frames: Rect[];
}

const PALETTE: Colour[] = [
  [170, 120, 90],
  [90, 140, 170],
  [150, 160, 90],
  [190, 150, 160],
  [110, 110, 130],
  [200, 170, 110],
];

export function syntheticScan(options: SyntheticScanOptions): SyntheticScan {
  const {
    frames: count,
    frameLength = 300,
    frameHeight = Math.round((frameLength * 4) / 3),
    gap = Math.round(frameLength * 0.06),
    filmColour = [12, 10, 10],
    borderEnds = 0,
    borderEdges = 0,
    sprockets = false,
    portrait = false,
    darkEdges = false,
    blankFrames = [],
    seed = 1,
  } = options;
  const random = mulberry32(seed);

  const long = 2 * borderEnds + count * frameLength + (count - 1) * gap;
  const short = 2 * borderEdges + frameHeight;
  const width = portrait ? short : long;
  const height = portrait ? long : short;
  const data = new Uint8ClampedArray(width * height * 4);

  const put = (u: number, v: number, colour: Colour) => {
    const x = portrait ? v : u;
    const y = portrait ? u : v;
    const i = (y * width + x) * 4;
    data[i] = colour[0] + (random() - 0.5) * 8;
    data[i + 1] = colour[1] + (random() - 0.5) * 8;
    data[i + 2] = colour[2] + (random() - 0.5) * 8;
    data[i + 3] = 255;
  };

  // Unexposed film everywhere, then sprocket holes, then the Frames on top.
  for (let v = 0; v < short; v++) for (let u = 0; u < long; u++) put(u, v, filmColour);

  if (sprockets && borderEdges > 0) {
    const holeLength = Math.max(4, Math.round(frameLength * 0.2));
    const holeHeight = Math.max(2, Math.round(borderEdges * 0.5));
    const top = Math.round((borderEdges - holeHeight) / 2);
    for (let start = holeLength / 2; start + holeLength < long; start += holeLength * 2) {
      for (let u = Math.round(start); u < start + holeLength; u++) {
        for (let dv = 0; dv < holeHeight; dv++) {
          put(u, top + dv, [235, 230, 225]);
          put(u, short - 1 - top - dv, [235, 230, 225]);
        }
      }
    }
  }

  const truth: Rect[] = [];
  for (let f = 0; f < count; f++) {
    const u0 = borderEnds + f * (frameLength + gap);
    const v0 = borderEdges;
    truth.push(
      portrait
        ? { x: v0, y: u0, width: frameHeight, height: frameLength }
        : { x: u0, y: v0, width: frameLength, height: frameHeight },
    );
    if (blankFrames.includes(f)) continue;

    const base = PALETTE[f % PALETTE.length] as Colour;
    const phase = random() * Math.PI * 2;
    const fu = 0.05 + random() * 0.08;
    const fv = 0.04 + random() * 0.08;
    for (let dv = 0; dv < frameHeight; dv++) {
      for (let du = 0; du < frameLength; du++) {
        const wave =
          45 * Math.sin(du * fu + dv * fv * 0.3 + phase) +
          30 * Math.sin(dv * fv - du * fu * 0.5 + phase * 2) +
          (random() - 0.5) * 50;
        let shade = 1;
        if (darkEdges) {
          // Falls to a quarter of the light within the outer 15% of the Frame.
          const edge = Math.min(du, frameLength - 1 - du, dv, frameHeight - 1 - dv);
          const ramp = Math.min(1, edge / (frameLength * 0.15));
          shade = 0.25 + 0.75 * ramp;
        }
        put(u0 + du, v0 + dv, [
          (base[0] + wave) * shade,
          (base[1] + wave * 0.8) * shade,
          (base[2] + wave * 0.6) * shade,
        ]);
      }
    }
  }

  return { scan: { width, height, data }, frames: truth };
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
