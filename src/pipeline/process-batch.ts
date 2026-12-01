import type { BatchProgress, BatchResult } from '../core/types';

/**
 * Turns a Batch (images and zips the user dropped) into a Bundle.
 * Everything happens on this device: no file is ever sent anywhere (docs/adr/0001).
 *
 * PLACEHOLDER: pretends to work and returns an empty Bundle. The `pipeline` branch
 * replaces it with a Web Worker that unzips, decodes, calls `detectFrames`, crops,
 * names each Frame by its Side and zips the result.
 */
export async function processBatch(
  files: readonly File[],
  onProgress: (progress: BatchProgress) => void,
): Promise<BatchResult> {
  const total = files.length;
  for (let done = 0; done <= total; done++) {
    onProgress({ done, total });
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  return {
    bundle: new Blob([], { type: 'application/zip' }),
    frameCount: 0,
    scanCount: total,
    skipped: [],
  };
}
