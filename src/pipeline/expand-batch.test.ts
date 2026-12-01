import { zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { cleanPath, isJunk, planBatch, readScans, sniffType, type ScanRead } from './expand-batch';

// The first bytes of each format, enough for Guillotina to recognise it.
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 4, 5]);
const WEBP = new Uint8Array([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50, 6]);
const TEXT = new TextEncoder().encode('not a picture');

const file = (name: string, bytes: Uint8Array) => new File([bytes as BlobPart], name);
const zip = (name: string, entries: Record<string, Uint8Array>) => file(name, zipSync(entries));

async function expand(files: File[]) {
  const plan = await planBatch(files);
  const reads: ScanRead[] = [];
  for await (const read of readScans(plan.scans)) reads.push(read);
  return { plan, reads };
}

/** What came out of each Scan, in a form that is easy to compare. */
const summary = (reads: ScanRead[]) =>
  reads.map((read) => ('skip' in read ? [read.path, read.skip] : [read.path, read.type, read.bytes.length]));

describe('sniffType', () => {
  it('recognises each format by its first bytes', () => {
    expect(sniffType(JPEG)).toBe('image/jpeg');
    expect(sniffType(PNG)).toBe('image/png');
    expect(sniffType(WEBP)).toBe('image/webp');
    expect(sniffType(zipSync({}))).toBe('zip');
    expect(sniffType(zipSync({ 'a.jpg': JPEG }))).toBe('zip');
    expect(sniffType(TEXT)).toBeNull();
    expect(sniffType(new Uint8Array())).toBeNull();
  });
});

describe('isJunk', () => {
  it('drops what operating systems add to folders and zips', () => {
    for (const path of ['roll/', '__MACOSX/roll/._scan.jpg', '.DS_Store', 'roll/.DS_Store', 'Thumbs.db', 'roll/thumbs.db', 'desktop.ini', '._scan.jpg', '']) {
      expect(isJunk(path), path).toBe(true);
    }
  });

  it('keeps Scans', () => {
    for (const path of ['scan.jpg', 'roll/scan.jpg', 'MACOSX/scan.jpg', 'scan', '.scan.jpg']) {
      expect(isJunk(path), path).toBe(false);
    }
  });
});

describe('cleanPath', () => {
  it('keeps ordinary paths as they are', () => {
    expect(cleanPath('roll 1/scan.jpg')).toBe('roll 1/scan.jpg');
    expect(cleanPath('roll/')).toBe('roll/');
  });

  it('cannot point outside the Bundle', () => {
    expect(cleanPath('../../etc/scan.jpg')).toBe('etc/scan.jpg');
    expect(cleanPath('/roll/./scan.jpg')).toBe('roll/scan.jpg');
    expect(cleanPath('C:\\roll\\scan.jpg')).toBe('roll/scan.jpg');
    expect(cleanPath('roll//scan.jpg')).toBe('roll/scan.jpg');
  });
});

describe('planBatch and readScans', () => {
  it('reads loose Scans of every supported type', async () => {
    const { plan, reads } = await expand([file('a.jpg', JPEG), file('b.png', PNG), file('c.webp', WEBP)]);
    expect(plan.skipped).toEqual([]);
    expect(summary(reads)).toEqual([
      ['a.jpg', 'image/jpeg', JPEG.length],
      ['b.png', 'image/png', PNG.length],
      ['c.webp', 'image/webp', WEBP.length],
    ]);
  });

  it('goes by the bytes, not the name', async () => {
    const { reads } = await expand([file('scan', JPEG), file('scan.png', JPEG)]);
    expect(summary(reads)).toEqual([
      ['scan', 'image/jpeg', JPEG.length],
      ['scan.png', 'image/jpeg', JPEG.length],
    ]);
  });

  it('opens zips and keeps their folders', async () => {
    const batch = zip('roll.zip', { 'roll 7/day one/a.jpg': JPEG, 'roll 7/b.png': PNG, 'c.webp': WEBP });
    const { plan, reads } = await expand([batch]);
    expect(plan.scans.map((scan) => scan.path)).toEqual(['roll 7/day one/a.jpg', 'roll 7/b.png', 'c.webp']);
    expect(summary(reads)).toEqual([
      ['roll 7/day one/a.jpg', 'image/jpeg', JPEG.length],
      ['roll 7/b.png', 'image/png', PNG.length],
      ['c.webp', 'image/webp', WEBP.length],
    ]);
  });

  it('mixes loose files and zips in one Batch, in the order given', async () => {
    const { reads } = await expand([
      file('first.jpg', JPEG),
      zip('one.zip', { 'x.jpg': JPEG, 'y.jpg': JPEG }),
      file('middle.png', PNG),
      zip('two.zip', { 'z.webp': WEBP }),
    ]);
    expect(reads.map((read) => read.path)).toEqual(['first.jpg', 'x.jpg', 'y.jpg', 'middle.png', 'z.webp']);
  });

  it('drops junk silently, loose or zipped', async () => {
    const batch = zip('roll.zip', {
      'roll/': new Uint8Array(),
      'roll/a.jpg': JPEG,
      'roll/.DS_Store': TEXT,
      '__MACOSX/roll/._a.jpg': TEXT,
      'Thumbs.db': TEXT,
    });
    const { plan, reads } = await expand([batch, file('.DS_Store', TEXT), file('Thumbs.db', TEXT)]);
    expect(plan.skipped).toEqual([]);
    expect(summary(reads)).toEqual([['roll/a.jpg', 'image/jpeg', JPEG.length]]);
  });

  it('skips loose files that are not Scans before reading them', async () => {
    const { plan, reads } = await expand([file('notes.txt', TEXT), file('scan.tif', new Uint8Array([0x49, 0x49, 0x2a, 0]))]);
    expect(plan.skipped).toEqual([
      { path: 'notes.txt', reason: 'unsupported-format' },
      { path: 'scan.tif', reason: 'unsupported-format' },
    ]);
    expect(reads).toEqual([]);
  });

  it('skips zipped files that are not Scans, nested zips included', async () => {
    const batch = zip('roll.zip', { 'a.jpg': JPEG, 'roll/notes.txt': TEXT, 'more.zip': zipSync({ 'b.jpg': JPEG }) });
    const { reads } = await expand([batch]);
    expect(summary(reads)).toEqual([
      ['a.jpg', 'image/jpeg', JPEG.length],
      ['roll/notes.txt', 'unsupported-format'],
      ['more.zip', 'unsupported-format'],
    ]);
  });

  it('skips a corrupt zip and carries on', async () => {
    const corrupt = zipSync({ 'a.jpg': JPEG }).slice(0, 20);
    const { plan, reads } = await expand([file('broken.zip', corrupt), file('notes.zip', TEXT), file('ok.jpg', JPEG)]);
    expect(plan.skipped).toEqual([
      { path: 'broken.zip', reason: 'unreadable-zip' },
      { path: 'notes.zip', reason: 'unreadable-zip' },
    ]);
    expect(summary(reads)).toEqual([['ok.jpg', 'image/jpeg', JPEG.length]]);
  });

  it('recognises a zip whatever its name', async () => {
    const { reads } = await expand([zip('roll.download', { 'a.jpg': JPEG })]);
    expect(summary(reads)).toEqual([['a.jpg', 'image/jpeg', JPEG.length]]);
  });

  it('skips an entry whose data is damaged', async () => {
    const bytes = zipSync({ 'a.jpg': JPEG, 'b.jpg': JPEG }, { level: 9 });
    // Damage the compressed data of the first entry, after its 30-byte header and name.
    const data = 30 + 'a.jpg'.length;
    bytes.set([bytes[data]! ^ 0xff, bytes[data + 1]! ^ 0xff], data);
    const { reads } = await expand([file('roll.zip', bytes)]);
    expect(reads[0]).toEqual({ path: 'a.jpg', skip: 'unreadable-zip' });
  });

  it('makes zip paths safe to unzip', async () => {
    const { reads } = await expand([zip('evil.zip', { '../../escape.jpg': JPEG })]);
    expect(reads.map((read) => read.path)).toEqual(['escape.jpg']);
  });

  it('accepts an empty zip', async () => {
    const { plan, reads } = await expand([zip('empty.zip', {})]);
    expect(plan).toEqual({ scans: [], skipped: [] });
    expect(reads).toEqual([]);
  });
});
