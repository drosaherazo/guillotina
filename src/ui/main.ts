import { processBatch } from '../pipeline/process-batch';

// PLACEHOLDER wiring. The `ui` branch replaces this page with the real design,
// the three languages (es, en, it) and the accessible drop zone.

const input = document.querySelector<HTMLInputElement>('#files');
const status = document.querySelector<HTMLParagraphElement>('#status');

input?.addEventListener('change', async () => {
  if (!input.files || !status) return;
  const result = await processBatch([...input.files], ({ done, total }) => {
    status.textContent = `${done} / ${total}`;
  });
  status.textContent = `Done: ${result.frameCount} frames, ${result.skipped.length} skipped.`;
});
