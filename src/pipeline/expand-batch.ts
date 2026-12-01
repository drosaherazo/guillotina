import { unzipSync } from 'fflate';
import type { SkippedFile, SkipReason, SupportedType } from '../core/types';

/** A Scan found in a Batch, not read yet: a loose file or an entry of a zip. */
export interface PlannedScan {
  /** Path inside the Batch, with the folders of the zip it came from. */
  path: string;
  file: File;
  /** Name of the entry inside `file` when `file` is a zip. */
  entry?: string;
}

export interface BatchPlan {
  /** Every Scan to process, the entries of one zip next to each other. */
  scans: PlannedScan[];
  /** Files already known to yield no Frames. */
  skipped: SkippedFile[];
}

/** A planned Scan once read: its bytes and type, or why it yields no Frames. */
export type ScanRead =
  | { path: string; bytes: Uint8Array; type: SupportedType }
  | { path: string; skip: SkipReason };

const JUNK_NAMES = new Set(['.ds_store', 'thumbs.db', 'desktop.ini']);

/**
 * Whether a path is clutter that operating systems add to folders and zips, which
 * is dropped without listing it as a Skipped file: folders, `__MACOSX/`,
 * `.DS_Store`, `Thumbs.db`, `desktop.ini` and AppleDouble `._` files.
 */
export function isJunk(path: string): boolean {
  if (path === '' || path.endsWith('/')) return true;
  const segments = path.split('/');
  const name = segments.at(-1)!.toLowerCase();
  return segments.includes('__MACOSX') || JUNK_NAMES.has(name) || name.startsWith('._');
}

/**
 * Makes a path safe to write into the Bundle: forward slashes only, no leading
 * slash, drive letter, `.` or `..`, so unzipping the Bundle cannot write outside
 * its folder. A trailing slash (a folder) is kept.
 */
export function cleanPath(path: string): string {
  const segments = path.replace(/\\/g, '/').split('/');
  const isFolder = segments.length > 1 && segments.at(-1) === '';
  const kept = segments.filter(
    (segment, i) => segment !== '' && segment !== '.' && segment !== '..' && !(i === 0 && /^[a-z]:$/i.test(segment)),
  );
  return kept.join('/') + (isFolder && kept.length > 0 ? '/' : '');
}

/** Recognises a file by its first bytes, whatever its name says. */
export function sniffType(head: Uint8Array): SupportedType | 'zip' | null {
  const starts = (bytes: number[], at = 0) => bytes.every((byte, i) => head[at + i] === byte);
  if (starts([0xff, 0xd8, 0xff])) return 'image/jpeg';
  if (starts([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return 'image/png';
  if (starts([0x52, 0x49, 0x46, 0x46]) && starts([0x57, 0x45, 0x42, 0x50], 8)) return 'image/webp';
  // Local file header, or the end record of an empty zip.
  if (starts([0x50, 0x4b, 0x03, 0x04]) || starts([0x50, 0x4b, 0x05, 0x06])) return 'zip';
  return null;
}

async function readBytes(blob: Blob): Promise<Uint8Array> {
  return new Uint8Array(await blob.arrayBuffer());
}

/** Lists the entries of a zip without decompressing any of them. */
function listZip(bytes: Uint8Array): string[] {
  const names: string[] = [];
  unzipSync(bytes, {
    filter: ({ name }) => {
      names.push(name);
      return false;
    },
  });
  return names;
}

/**
 * Finds every Scan in a Batch: loose files, plus the entries of any zip, which keep
 * their folders. Junk is dropped silently; files that are neither images nor zips,
 * and zips that cannot be read, become Skipped files. Only the first bytes of loose
 * images are read here, and each zip is read once and let go.
 */
export async function planBatch(files: readonly File[]): Promise<BatchPlan> {
  const plan: BatchPlan = { scans: [], skipped: [] };

  for (const file of files) {
    const path = cleanPath(file.webkitRelativePath || file.name);
    if (isJunk(path)) continue;

    let kind: ReturnType<typeof sniffType>;
    try {
      kind = sniffType(await readBytes(file.slice(0, 12)));
    } catch {
      plan.skipped.push({ path, reason: 'unreadable-image' });
      continue;
    }
    const looksLikeZip = kind === 'zip' || path.toLowerCase().endsWith('.zip');

    if (!looksLikeZip) {
      if (kind) plan.scans.push({ path, file });
      else plan.skipped.push({ path, reason: 'unsupported-format' });
      continue;
    }

    let entries: string[];
    try {
      entries = listZip(await readBytes(file));
    } catch {
      plan.skipped.push({ path, reason: 'unreadable-zip' });
      continue;
    }
    for (const entry of entries) {
      const entryPath = cleanPath(entry);
      if (!isJunk(entryPath)) plan.scans.push({ path: entryPath, file, entry });
    }
  }

  return plan;
}

/**
 * Reads the planned Scans one at a time, in order. Holds at most one zip in memory,
 * since the entries of a zip are next to each other in the plan.
 */
export async function* readScans(scans: readonly PlannedScan[]): AsyncGenerator<ScanRead> {
  let openZip: { file: File; bytes: Uint8Array } | undefined;

  for (const { path, file, entry } of scans) {
    let bytes: Uint8Array | undefined;
    if (entry === undefined) {
      openZip = undefined;
      try {
        bytes = await readBytes(file);
      } catch {
        // The file went away or became unreadable since it was dropped.
        yield { path, skip: 'unreadable-image' };
        continue;
      }
    } else {
      try {
        if (openZip?.file !== file) openZip = { file, bytes: await readBytes(file) };
        bytes = unzipSync(openZip.bytes, { filter: ({ name }) => name === entry })[entry];
      } catch {
        bytes = undefined;
      }
      if (!bytes) {
        yield { path, skip: 'unreadable-zip' };
        continue;
      }
    }

    const type = sniffType(bytes.subarray(0, 12));
    if (type && type !== 'zip') yield { path, bytes, type };
    else yield { path, skip: 'unsupported-format' };
  }
}
