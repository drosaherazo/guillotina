import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { LANGUAGES, MESSAGES, isTextKey, pickLanguage } from './i18n';

describe('pickLanguage', () => {
  it('takes the first preferred language Guillotina speaks', () => {
    expect(pickLanguage(['fr-FR', 'it-IT', 'es'])).toBe('it');
    expect(pickLanguage(['es-419', 'en'])).toBe('es');
    expect(pickLanguage(['EN-gb'])).toBe('en');
    expect(pickLanguage(['de', 'pt-BR', 'en'])).toBe('pt');
    expect(pickLanguage(['pt-PT'])).toBe('pt');
  });

  it('falls back to English', () => {
    expect(pickLanguage(['de', 'fr-CA'])).toBe('en');
    expect(pickLanguage([])).toBe('en');
  });
});

describe('summary', () => {
  it('agrees in number in every language', () => {
    expect(MESSAGES.en.summary({ frames: 1, scans: 1, skipped: 0 })).toBe('1 frame cut from 1 scan. No files skipped.');
    expect(MESSAGES.en.summary({ frames: 6, scans: 3, skipped: 2 })).toBe('6 frames cut from 3 scans. 2 files skipped.');
    expect(MESSAGES.es.summary({ frames: 6, scans: 3, skipped: 1 })).toBe(
      '6 fotogramas cortados de 3 escaneos. 1 archivo omitido.',
    );
    expect(MESSAGES.it.summary({ frames: 1, scans: 1, skipped: 3 })).toBe(
      '1 fotogramma tagliato da 1 scansione. 3 file saltati.',
    );
    expect(MESSAGES.pt.summary({ frames: 6, scans: 3, skipped: 0 })).toBe(
      '6 fotogramas cortados de 3 digitalizações. Nenhum arquivo ignorado.',
    );
    expect(MESSAGES.pt.summary({ frames: 1, scans: 1, skipped: 2 })).toBe(
      '1 fotograma cortado de 1 digitalização. 2 arquivos ignorados.',
    );
  });
});

describe('index.html', () => {
  const html = readFileSync('index.html', 'utf8');
  const keys = [...html.matchAll(/data-i18n="([^"]+)"/g)].map((match) => match[1]!);

  it('only references text keys that every language defines', () => {
    expect(keys.length).toBeGreaterThan(10);
    for (const key of keys) expect(isTextKey(key), key).toBe(true);
  });

  it('offers every language in the switcher', () => {
    for (const language of LANGUAGES) {
      expect(html).toContain(`<option value="${language}" lang="${language}">${MESSAGES[language].languageName}</option>`);
    }
  });
});
