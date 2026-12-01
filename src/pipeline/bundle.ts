import { Zip, ZipPassThrough } from 'fflate';
import { uniquePath } from './frame-name';

/**
 * Builds the Bundle one Frame at a time. Frames are stored without compression:
 * JPEG, PNG and WebP are compressed already, so deflating them again would cost
 * time and save almost nothing. Written parts are handed to Blobs as they come, so
 * the browser may keep a big Bundle on disk instead of in memory.
 */
export class BundleWriter {
  private readonly zip: Zip;
  private readonly taken = new Set<string>();
  private pending: Uint8Array[] = [];
  private readonly parts: Blob[] = [];
  private failure: Error | null = null;

  constructor() {
    this.zip = new Zip((error, chunk) => {
      if (error) this.failure = error;
      else this.pending.push(chunk);
    });
  }

  /**
   * Adds a Frame and returns the path it got, which differs from `path` only when an
   * earlier Frame took that path already (see `uniquePath`).
   */
  add(path: string, bytes: Uint8Array): string {
    const unique = uniquePath(path, this.taken);
    const entry = new ZipPassThrough(unique);
    this.zip.add(entry);
    entry.push(bytes, true);
    this.flush();
    return unique;
  }

  /** Closes the zip and returns the Bundle. */
  finish(): Blob {
    this.zip.end();
    this.flush();
    return new Blob(this.parts, { type: 'application/zip' });
  }

  private flush(): void {
    if (this.failure) throw this.failure;
    if (this.pending.length === 0) return;
    this.parts.push(new Blob(this.pending as BlobPart[]));
    this.pending = [];
  }
}
