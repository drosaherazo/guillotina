import type { BatchProgress, BatchResult, SkippedFile, SupportedType } from '../core/types';
import { BundleWriter } from './bundle';
import { planBatch, readScans } from './expand-batch';
import { frameName } from './frame-name';

/** An encoded image: a Scan read from the Batch, or a Frame cut from it. */
export interface EncodedImage {
  bytes: Uint8Array;
  type: SupportedType;
}

/**
 * Cuts one Scan into its Frames, in Reading order. Throws when the Scan cannot be
 * decoded. In the browser this is `cutScan` from `cut-scan.ts`; tests pass a fake.
 */
export type CutScan = (scan: EncodedImage) => Promise<EncodedImage[]>;

/**
 * The whole flow from Batch to Bundle, one Scan at a time: find the Scans, read
 * each, cut it, name its Frames by Side and store them in the Bundle.
 */
export async function runBatch(
  files: readonly File[],
  onProgress: (progress: BatchProgress) => void,
  cutScan: CutScan,
): Promise<BatchResult> {
  const plan = await planBatch(files);
  const skipped: SkippedFile[] = [...plan.skipped];
  const bundle = new BundleWriter();
  const total = plan.scans.length;
  let done = 0;
  let frameCount = 0;
  let scanCount = 0;

  onProgress({ done, total });
  for await (const scan of readScans(plan.scans)) {
    if ('skip' in scan) {
      skipped.push({ path: scan.path, reason: scan.skip });
    } else {
      let frames: EncodedImage[] = [];
      try {
        frames = await cutScan(scan);
      } catch {
        // Handled below: a Scan that yields no Frames is a Skipped file.
      }
      frames.forEach((frame, index) => bundle.add(frameName(scan.path, index, frame.type), frame.bytes));
      if (frames.length > 0) {
        frameCount += frames.length;
        scanCount++;
      } else {
        skipped.push({ path: scan.path, reason: 'unreadable-image' });
      }
    }
    onProgress({ done: ++done, total });
  }

  return { bundle: bundle.finish(), frameCount, scanCount, skipped };
}
