import type { BatchProgress, BatchResult } from '../core/types';
import type { WorkerMessage, WorkerRequest } from './worker';

/**
 * Turns a Batch (images and zips the user dropped) into a Bundle.
 * Everything happens on this device: no file is ever sent anywhere (docs/adr/0001).
 *
 * The work runs in a Web Worker, so the page stays responsive, one Scan at a time,
 * so big Batches fit in a phone's memory. `onProgress` is called once the Scans are
 * counted and again after each one. Rejects only if the worker itself breaks; files
 * that cannot be processed come back in `skipped`.
 */
export function processBatch(
  files: readonly File[],
  onProgress: (progress: BatchProgress) => void,
): Promise<BatchResult> {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
    const fail = (message: string) => {
      worker.terminate();
      reject(new Error(message));
    };

    worker.onmessage = ({ data }: MessageEvent<WorkerMessage>) => {
      switch (data.kind) {
        case 'progress':
          onProgress(data.progress);
          break;
        case 'done':
          worker.terminate();
          resolve(data.result);
          break;
        case 'failed':
          fail(data.message);
          break;
      }
    };
    worker.onerror = (event) => {
      event.preventDefault();
      fail(event.message || 'The worker stopped');
    };
    worker.onmessageerror = () => fail('The worker sent an unreadable message');

    const request: WorkerRequest = { files: [...files] };
    worker.postMessage(request);
  });
}
