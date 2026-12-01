import type { SupportedType } from '../core/types';

/** File extensions of each type, the first one being the one Guillotina writes. */
const EXTENSIONS: Record<SupportedType, readonly string[]> = {
  'image/jpeg': ['jpg', 'jpeg', 'jpe', 'jfif'],
  'image/png': ['png'],
  'image/webp': ['webp'],
};

const IMAGE_EXTENSIONS = new Set(Object.values(EXTENSIONS).flat());

/**
 * The letter of a Side: 0 → A, 1 → B … 25 → Z, then AA, AB… like spreadsheet
 * columns, so even an absurdly long Strip gets unique names.
 */
export function sideLetter(index: number): string {
  let letters = '';
  for (let n = index + 1; n > 0; n = Math.floor((n - 1) / 26)) {
    letters = String.fromCharCode(65 + ((n - 1) % 26)) + letters;
  }
  return letters;
}

/**
 * Names the Frame at `index` (in Reading order) of the Scan at `path`, written as
 * `type`: `rolls/scan.jpg` → `rolls/scan_A.jpg`, `rolls/scan_B.jpg`…
 *
 * The folder stays. An image extension is replaced by the Side and kept as written
 * (`.JPG`, `.jpeg`) when the Frame has the Scan's type, or swapped for the type's
 * own extension when it does not (a WebP Scan written as PNG on Safari). Any other
 * name keeps every character and gains the type's extension.
 */
export function frameName(path: string, index: number, type: SupportedType): string {
  const slash = path.lastIndexOf('/');
  const folder = path.slice(0, slash + 1);
  const base = path.slice(slash + 1);

  const dot = base.lastIndexOf('.');
  const extension = dot > 0 ? base.slice(dot + 1) : '';
  const isImageExtension = IMAGE_EXTENSIONS.has(extension.toLowerCase());
  const stem = isImageExtension ? base.slice(0, dot) : base;
  const keepsExtension = EXTENSIONS[type].includes(extension.toLowerCase());
  const written = keepsExtension ? extension : EXTENSIONS[type][0];

  return `${folder}${stem}_${sideLetter(index)}.${written}`;
}

/**
 * Returns `path`, or `path` with ` (2)`, ` (3)`… before its extension when an
 * earlier file already took it, and records the result in `taken`. Comparison
 * ignores case, because unzipping on Windows or macOS would overwrite
 * `Scan_A.jpg` with `scan_A.jpg`.
 */
export function uniquePath(path: string, taken: Set<string>): string {
  const slash = path.lastIndexOf('/');
  const dot = path.lastIndexOf('.');
  const split = dot > slash + 1 ? dot : path.length;
  const stem = path.slice(0, split);
  const extension = path.slice(split);

  let candidate = path;
  for (let copy = 2; taken.has(candidate.toLowerCase()); copy++) {
    candidate = `${stem} (${copy})${extension}`;
  }
  taken.add(candidate.toLowerCase());
  return candidate;
}
