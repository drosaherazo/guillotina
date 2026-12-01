import type { BatchProgress, BatchResult } from '../core/types';
import { cutScan } from './cut-scan';
import { runBatch } from './run-batch';

/** What `processBatch` sends to the worker. */
export interface WorkerRequest {
  files: File[];
}

/** What the worker sends back. */
export type WorkerMessage =
  | { kind: 'progress'; progress: BatchProgress }
  | { kind: 'done'; result: BatchResult }
  | { kind: 'failed'; message: string };

// The project compiles against the DOM library, so describe the worker scope here.
interface WorkerScope {
  onmessage: ((event: MessageEvent<WorkerRequest>) => void) | null;
  postMessage(message: WorkerMessage): void;
}
const scope = self as unknown as WorkerScope;
const post = (message: WorkerMessage) => scope.postMessage(message);

scope.onmessage = async ({ data }) => {
  try {
    const result = await runBatch(data.files, (progress) => post({ kind: 'progress', progress }), cutScan);
    post({ kind: 'done', result });
  } catch (error) {
    post({ kind: 'failed', message: error instanceof Error ? error.message : String(error) });
  }
};
