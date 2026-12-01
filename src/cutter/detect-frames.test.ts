import { describe, expect, it } from 'vitest';
import type { Rect } from '../core/types';
import { syntheticScan, type SyntheticScanOptions } from '../../tests/fixtures/synthetic';
import { detectFrames, ratioCut } from './detect-frames';

/**
 * Every found Frame must lie inside its true Frame (no Gap or Border left over)
 * and lose no more than a thin strip on each side to the safety margin.
 */
function expectFramesMatch(found: Rect[], truth: Rect[]) {
  expect(found).toHaveLength(truth.length);
  found.forEach((f, i) => {
    const t = truth[i] as Rect;
    const slackX = Math.max(4, Math.round(t.width * 0.025));
    const slackY = Math.max(4, Math.round(t.height * 0.025));
    expect(f.x, `Frame ${i} left`).toBeGreaterThanOrEqual(t.x);
    expect(f.y, `Frame ${i} top`).toBeGreaterThanOrEqual(t.y);
    expect(f.x + f.width, `Frame ${i} right`).toBeLessThanOrEqual(t.x + t.width);
    expect(f.y + f.height, `Frame ${i} bottom`).toBeLessThanOrEqual(t.y + t.height);
    expect(f.x - t.x, `Frame ${i} left`).toBeLessThanOrEqual(slackX);
    expect(f.y - t.y, `Frame ${i} top`).toBeLessThanOrEqual(slackY);
    expect(t.x + t.width - (f.x + f.width), `Frame ${i} right`).toBeLessThanOrEqual(slackX);
    expect(t.y + t.height - (f.y + f.height), `Frame ${i} bottom`).toBeLessThanOrEqual(slackY);
  });
}

function expectGapCut(options: SyntheticScanOptions) {
  const { scan, frames } = syntheticScan(options);
  const detection = detectFrames(scan);
  expect(detection.method).toBe('gaps');
  expectFramesMatch(detection.frames, frames);
}

describe('detectFrames', () => {
  it('cuts a Pair at a dark Gap', () => {
    expectGapCut({ frames: 2 });
  });

  it('cuts a Pair at a light Gap', () => {
    expectGapCut({ frames: 2, filmColour: [235, 228, 215], seed: 2 });
  });

  it('cuts Strips of four and six Frames', () => {
    expectGapCut({ frames: 4, seed: 3 });
    expectGapCut({ frames: 6, seed: 4 });
  });

  it('cuts portrait Scans top to bottom', () => {
    expectGapCut({ frames: 2, portrait: true, seed: 5 });
    expectGapCut({ frames: 4, portrait: true, seed: 6 });
  });

  it('trims outer Borders, sprocket holes included', () => {
    expectGapCut({ frames: 2, borderEnds: 25, borderEdges: 40, seed: 7 });
    expectGapCut({ frames: 4, borderEnds: 15, borderEdges: 60, sprockets: true, seed: 8 });
    expectGapCut({ frames: 2, borderEdges: 50, sprockets: true, portrait: true, seed: 9 });
  });

  it('keeps pictures that darken almost to black at their edges', () => {
    expectGapCut({ frames: 2, darkEdges: true, seed: 10 });
    expectGapCut({ frames: 4, darkEdges: true, borderEdges: 30, seed: 11 });
  });

  it('copes with narrow and wide Gaps', () => {
    expectGapCut({ frames: 2, gap: 4, seed: 12 });
    expectGapCut({ frames: 3, gap: 45, seed: 13 });
  });

  it('keeps the place of dark or blank Frames that look like the film', () => {
    expectGapCut({ frames: 2, blankFrames: [1], seed: 19 });
    expectGapCut({ frames: 4, blankFrames: [1], seed: 20 });
    expectGapCut({ frames: 4, blankFrames: [0], borderEdges: 40, seed: 21 });
  });

  it('keeps a lone Frame whole, trimming only its Border', () => {
    expectGapCut({ frames: 1, seed: 14 });
    expectGapCut({ frames: 1, portrait: true, seed: 15 });
    expectGapCut({ frames: 1, borderEnds: 20, borderEdges: 20, seed: 16 });
  });

  it('gives a Ratio cut when the Frames overlap without a Gap', () => {
    const { scan } = syntheticScan({ frames: 2, gap: 0, seed: 17 });
    expect(detectFrames(scan)).toEqual({ frames: ratioCut(scan), method: 'ratio' });
  });

  it('returns rectangles in full resolution for a large Scan, quickly', () => {
    const { scan, frames } = syntheticScan({ frames: 2, frameLength: 2000, borderEdges: 80, seed: 18 });
    const started = performance.now();
    const detection = detectFrames(scan);
    const elapsed = performance.now() - started;
    expect(detection.method).toBe('gaps');
    expectFramesMatch(detection.frames, frames);
    expect(elapsed).toBeLessThan(1500);
  });
});

describe('ratioCut', () => {
  it('cuts a landscape Pair into two Frames, left to right', () => {
    expect(ratioCut({ width: 3000, height: 2000 })).toEqual([
      { x: 0, y: 0, width: 1500, height: 2000 },
      { x: 1500, y: 0, width: 1500, height: 2000 },
    ]);
  });

  it('cuts a portrait Pair into two Frames, top to bottom', () => {
    expect(ratioCut({ width: 2000, height: 3000 })).toEqual([
      { x: 0, y: 0, width: 2000, height: 1500 },
      { x: 0, y: 1500, width: 2000, height: 1500 },
    ]);
  });

  it('cuts a Strip of four Frames', () => {
    expect(ratioCut({ width: 6000, height: 2000 })).toHaveLength(4);
  });

  it('keeps a lone Frame whole, portrait or landscape', () => {
    expect(ratioCut({ width: 1500, height: 2000 })).toEqual([
      { x: 0, y: 0, width: 1500, height: 2000 },
    ]);
    expect(ratioCut({ width: 2000, height: 1500 })).toHaveLength(1);
  });
});
