import { unzipSync, zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import type { BatchProgress } from '../core/types';
import { runBatch, type CutScan } from './run-batch';

const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1]);
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 2]);
const WEBP = new Uint8Array([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50, 3]);
const BROKEN = new Uint8Array([0xff, 0xd8, 0xff, 0x00]);
const TEXT = new TextEncoder().encode('not a picture');

const file = (name: string, bytes: Uint8Array) => new File([bytes as BlobPart], name);

/** Cuts every Scan into two Frames whose bytes say which Side they are. */
const pairs: CutScan = async ({ bytes, type }) => {
  if (bytes[3] === 0x00) throw new Error('cannot decode');
  return ['A', 'B'].map((side) => ({ bytes: new TextEncoder().encode(side), type }));
};

async function run(files: File[], cut: CutScan = pairs) {
  const progress: BatchProgress[] = [];
  const result = await runBatch(files, (p) => progress.push(p), cut);
  const entries = unzipSync(new Uint8Array(await result.bundle.arrayBuffer()));
  const bundle = Object.fromEntries(Object.entries(entries).map(([path, bytes]) => [path, new TextDecoder().decode(bytes)]));
  return { result, progress, bundle };
}

describe('runBatch', () => {
  it('names each Frame by its Side, under the folders of its zip', async () => {
    const { result, bundle } = await run([
      file('loose.jpg', JPEG),
      file('roll.zip', zipSync({ 'roll 3/0001.png': PNG, 'roll 3/0002.webp': WEBP })),
    ]);
    expect(bundle).toEqual({
      'loose_A.jpg': 'A',
      'loose_B.jpg': 'B',
      'roll 3/0001_A.png': 'A',
      'roll 3/0001_B.png': 'B',
      'roll 3/0002_A.webp': 'A',
      'roll 3/0002_B.webp': 'B',
    });
    expect(result).toMatchObject({ frameCount: 6, scanCount: 3, skipped: [] });
    expect(result.bundle.type).toBe('application/zip');
  });

  it('names Frames by the type they were written in', async () => {
    const safari: CutScan = async ({ type }) => [{ bytes: JPEG, type: type === 'image/webp' ? 'image/png' : type }];
    const { bundle } = await run([file('scan.webp', WEBP), file('scan.png', PNG)], safari);
    expect(Object.keys(bundle)).toEqual(['scan_A.png', 'scan_A (2).png']);
  });

  it('keeps every Frame when two Scans share a name', async () => {
    const { bundle } = await run([file('scan.jpg', JPEG), file('roll.zip', zipSync({ 'scan.jpg': JPEG }))]);
    expect(Object.keys(bundle)).toEqual(['scan_A.jpg', 'scan_B.jpg', 'scan_A (2).jpg', 'scan_B (2).jpg']);
  });

  it('lists Skipped files with their reasons and cuts the rest', async () => {
    const { result, bundle } = await run([
      file('notes.txt', TEXT),
      file('broken.jpg', BROKEN),
      file('broken.zip', TEXT),
      file('roll.zip', zipSync({ 'readme.md': TEXT, 'ok.jpg': JPEG })),
    ]);
    expect(result.skipped).toEqual([
      { path: 'notes.txt', reason: 'unsupported-format' },
      { path: 'broken.zip', reason: 'unreadable-zip' },
      { path: 'broken.jpg', reason: 'unreadable-image' },
      { path: 'readme.md', reason: 'unsupported-format' },
    ]);
    expect(Object.keys(bundle)).toEqual(['ok_A.jpg', 'ok_B.jpg']);
    expect(result).toMatchObject({ frameCount: 2, scanCount: 1 });
  });

  it('skips a Scan the cutter finds no Frames in', async () => {
    const { result } = await run([file('blank.jpg', JPEG)], async () => []);
    expect(result).toMatchObject({ frameCount: 0, scanCount: 0, skipped: [{ path: 'blank.jpg', reason: 'unreadable-image' }] });
  });

  it('reports progress before starting and after each Scan', async () => {
    const { progress } = await run([
      file('a.jpg', JPEG),
      file('notes.txt', TEXT),
      file('roll.zip', zipSync({ 'b.jpg': JPEG, 'c.txt': TEXT })),
    ]);
    expect(progress).toEqual([
      { done: 0, total: 3 },
      { done: 1, total: 3 },
      { done: 2, total: 3 },
      { done: 3, total: 3 },
    ]);
  });

  it('cuts one Scan at a time', async () => {
    let running = 0;
    let most = 0;
    const slow: CutScan = async (scan) => {
      most = Math.max(most, ++running);
      await new Promise((resolve) => setTimeout(resolve, 5));
      running--;
      return pairs(scan);
    };
    await run([file('a.jpg', JPEG), file('b.jpg', JPEG), file('c.jpg', JPEG)], slow);
    expect(most).toBe(1);
  });

  it('returns a valid, empty Bundle for an empty Batch', async () => {
    const { result, progress, bundle } = await run([]);
    expect(bundle).toEqual({});
    expect(result).toMatchObject({ frameCount: 0, scanCount: 0, skipped: [] });
    expect(progress).toEqual([{ done: 0, total: 0 }]);
  });
});
