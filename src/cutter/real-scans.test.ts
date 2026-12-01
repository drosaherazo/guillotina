/// <reference types="node" />
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, extname, join } from 'node:path';
import { decode, encode } from 'jpeg-js';
import { describe, expect, it } from 'vitest';
import type { Pixels, Rect } from '../core/types';
import { detectFrames } from './detect-frames';

/**
 * Real half-frame Scans from a lab, in `tests/fixtures/real/`, each with what a
 * person sees in it in `expected.json`. Run with `CROPS=1` to write every cut
 * Frame to `.scratch/crops/` and check the cuts by eye.
 */

interface Expectation {
  /** Frames a person counts in the Scan. */
  frames: number;
  /** Rough true Frames, if measured: each found Frame must sit inside one, losing little. */
  rects?: Rect[];
}

const folder = join(import.meta.dirname, '../../tests/fixtures/real');
const expectations: Record<string, Expectation> = existsSync(join(folder, 'expected.json'))
  ? JSON.parse(readFileSync(join(folder, 'expected.json'), 'utf8'))
  : {};
const scans = existsSync(folder)
  ? readdirSync(folder).filter((name) => /\.jpe?g$/i.test(name))
  : [];

describe.runIf(scans.length > 0)('detectFrames on real Scans', () => {
  for (const name of scans) {
    it(`cuts ${name}`, () => {
      const jpeg = decode(readFileSync(join(folder, name)), { useTArray: true, maxMemoryUsageInMB: 2048 });
      const scan: Pixels = { width: jpeg.width, height: jpeg.height, data: new Uint8ClampedArray(jpeg.data.buffer) };
      const detection = detectFrames(scan);

      if (process.env.CROPS) writeCrops(name, scan, detection.frames);

      const expected = expectations[name];
      expect(expected, `${name} needs an entry in expected.json`).toBeDefined();
      expect(detection.method).toBe('gaps');
      expect(detection.frames).toHaveLength(expected!.frames);
      expected!.rects?.forEach((truth, i) => {
        const found = detection.frames[i] as Rect;
        const slack = Math.round(Math.min(truth.width, truth.height) * 0.03);
        expect(found.x).toBeGreaterThanOrEqual(truth.x);
        expect(found.y).toBeGreaterThanOrEqual(truth.y);
        expect(found.x + found.width).toBeLessThanOrEqual(truth.x + truth.width);
        expect(found.y + found.height).toBeLessThanOrEqual(truth.y + truth.height);
        expect(found.x - truth.x).toBeLessThanOrEqual(slack);
        expect(found.y - truth.y).toBeLessThanOrEqual(slack);
        expect(truth.x + truth.width - found.x - found.width).toBeLessThanOrEqual(slack);
        expect(truth.y + truth.height - found.y - found.height).toBeLessThanOrEqual(slack);
      });
    }, 30_000);
  }
});

function writeCrops(name: string, scan: Pixels, frames: Rect[]) {
  const out = join(import.meta.dirname, '../../.scratch/crops');
  mkdirSync(out, { recursive: true });
  const stem = basename(name, extname(name));
  frames.forEach((rect, i) => {
    const data = Buffer.alloc(rect.width * rect.height * 4);
    for (let y = 0; y < rect.height; y++) {
      const from = ((rect.y + y) * scan.width + rect.x) * 4;
      data.set(scan.data.subarray(from, from + rect.width * 4), y * rect.width * 4);
    }
    const side = String.fromCharCode(65 + i);
    const jpeg = encode({ width: rect.width, height: rect.height, data }, 90);
    writeFileSync(join(out, `${stem}_${side}.jpg`), jpeg.data);
  });
  console.log(name, JSON.stringify(frames));
}
