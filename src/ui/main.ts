import type { BatchProgress, BatchResult } from '../core/types';
import { processBatch } from '../pipeline/process-batch';
import { type Language, MESSAGES, type Messages, isLanguage, isTextKey, pickLanguage } from './i18n';

/**
 * The single page: pick a Batch (button, file picker or drag and drop), show the
 * progress, hand back the Bundle and list the Skipped files, in es, en, it or pt.
 */

const STORED_LANGUAGE = 'guillotina:language';

type Phase =
  | { name: 'idle' }
  | { name: 'working'; progress: BatchProgress }
  | { name: 'done'; result: BatchResult }
  | { name: 'failed' };

function element<T extends HTMLElement>(id: string): T {
  const found = document.getElementById(id);
  if (!found) throw new Error(`#${id} is missing from index.html`);
  return found as T;
}

const ui = {
  drop: element<HTMLButtonElement>('drop'),
  dropHint: element<HTMLSpanElement>('drop-hint'),
  input: element<HTMLInputElement>('files'),
  darkroom: element<HTMLElement>('darkroom'),
  progress: element<HTMLProgressElement>('progress'),
  progressText: element<HTMLParagraphElement>('progress-text'),
  prints: element<HTMLElement>('prints'),
  summary: element<HTMLParagraphElement>('summary'),
  download: element<HTMLAnchorElement>('download'),
  skipped: element<HTMLDivElement>('skipped'),
  skippedList: element<HTMLUListElement>('skipped-list'),
  announcer: element<HTMLParagraphElement>('announcer'),
  languageButtons: [...document.querySelectorAll<HTMLButtonElement>('[data-language]')],
  description: document.querySelector<HTMLMetaElement>('meta[name="description"]'),
};

let language: Language = initialLanguage();
let phase: Phase = { name: 'idle' };
let bundleUrl: string | undefined;
let dragDepth = 0;

const t = (): Messages => MESSAGES[language];

function initialLanguage(): Language {
  try {
    const stored = localStorage.getItem(STORED_LANGUAGE);
    if (isLanguage(stored)) return stored;
  } catch {
    // Storage can be blocked; the browser's languages are enough.
  }
  return pickLanguage(navigator.languages ?? [navigator.language]);
}

function setLanguage(next: Language): void {
  language = next;
  try {
    localStorage.setItem(STORED_LANGUAGE, next);
  } catch {
    // Not remembered across visits, which is fine.
  }
  ui.announcer.textContent = '';
  render();
}

function announce(message: string): void {
  ui.announcer.textContent = message;
}

function render(): void {
  const messages = t();
  document.documentElement.lang = language;
  document.title = messages.documentTitle;
  ui.description?.setAttribute('content', messages.metaDescription);

  for (const node of document.querySelectorAll<HTMLElement>('[data-i18n]')) {
    const key = node.dataset.i18n ?? '';
    if (isTextKey(key)) node.textContent = messages[key];
  }
  for (const button of ui.languageButtons) {
    button.setAttribute('aria-pressed', String(button.dataset.language === language));
  }
  if (dragDepth > 0) ui.dropHint.textContent = messages.dropActive;

  ui.darkroom.hidden = phase.name !== 'working' && phase.name !== 'failed';
  ui.prints.hidden = phase.name !== 'done';
  ui.drop.setAttribute('aria-disabled', String(phase.name === 'working'));

  if (phase.name === 'working') {
    const { done, total } = phase.progress;
    ui.progress.hidden = false;
    ui.progress.max = Math.max(total, 1);
    ui.progress.value = done;
    ui.progressText.textContent = messages.progress(done, total);
  } else if (phase.name === 'failed') {
    ui.progress.hidden = true;
    ui.progressText.textContent = messages.failed;
  } else if (phase.name === 'done') {
    const { result } = phase;
    ui.summary.textContent = summaryOf(result, messages);
    ui.skipped.hidden = result.skipped.length === 0;
    ui.skippedList.replaceChildren(
      ...result.skipped.map(({ path, reason }) => {
        const item = document.createElement('li');
        const name = document.createElement('code');
        name.className = 'skipped__path';
        name.textContent = path;
        const why = document.createElement('span');
        why.className = 'skipped__reason';
        why.textContent = messages.skipReasons[reason];
        item.append(name, why);
        return item;
      }),
    );
  }
}

function summaryOf(result: BatchResult, messages: Messages): string {
  return messages.summary({ frames: result.frameCount, scans: result.scanCount, skipped: result.skipped.length });
}

/** The previous Bundle's URL is revoked as soon as a new Batch starts; the browser frees the last one on unload. */
function releaseBundle(): void {
  if (bundleUrl) URL.revokeObjectURL(bundleUrl);
  bundleUrl = undefined;
  ui.download.removeAttribute('href');
}

async function cut(files: readonly File[]): Promise<void> {
  if (files.length === 0 || phase.name === 'working') return;
  releaseBundle();
  phase = { name: 'working', progress: { done: 0, total: files.length } };
  render();
  try {
    const result = await processBatch(files, (progress) => {
      phase = { name: 'working', progress };
      render();
      announce(t().progress(progress.done, progress.total));
    });
    bundleUrl = URL.createObjectURL(result.bundle);
    ui.download.href = bundleUrl;
    phase = { name: 'done', result };
    render();
    ui.download.focus();
    announce(summaryOf(result, t()));
  } catch (error) {
    console.error(error);
    phase = { name: 'failed' };
    render();
    announce(t().failed);
  }
}

// The button is the drop zone's keyboard and pointer entry point.
ui.drop.addEventListener('click', () => {
  if (phase.name !== 'working') ui.input.click();
});

ui.input.addEventListener('change', () => {
  const files = [...(ui.input.files ?? [])];
  ui.input.value = '';
  void cut(files);
});

// Files can be dropped anywhere on the page; the drop zone shows it is ready.
function setDragging(dragging: boolean): void {
  document.body.classList.toggle('is-dragging', dragging);
  ui.dropHint.textContent = dragging ? t().dropActive : t().dropHint;
}

const carriesFiles = (event: DragEvent): boolean => event.dataTransfer?.types.includes('Files') ?? false;

window.addEventListener('dragenter', (event) => {
  if (!carriesFiles(event)) return;
  event.preventDefault();
  dragDepth++;
  setDragging(true);
});
window.addEventListener('dragover', (event) => {
  if (!carriesFiles(event)) return;
  event.preventDefault();
  if (event.dataTransfer) event.dataTransfer.dropEffect = phase.name === 'working' ? 'none' : 'copy';
});
window.addEventListener('dragleave', (event) => {
  if (!carriesFiles(event)) return;
  dragDepth = Math.max(0, dragDepth - 1);
  if (dragDepth === 0) setDragging(false);
});
window.addEventListener('drop', (event) => {
  if (!carriesFiles(event)) return;
  event.preventDefault();
  dragDepth = 0;
  setDragging(false);
  void cut([...(event.dataTransfer?.files ?? [])]);
});

for (const button of ui.languageButtons) {
  button.addEventListener('click', () => {
    const next = button.dataset.language;
    if (isLanguage(next)) setLanguage(next);
  });
}

render();
