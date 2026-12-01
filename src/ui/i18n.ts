import type { SkipReason } from '../core/types';

/**
 * Every string the page shows, one typed dictionary per language: a key missing
 * from any language is a type error. Static text in index.html points at the
 * string keys through `data-i18n`; the functions build text that carries numbers.
 */

export const LANGUAGES = ['es', 'en', 'it', 'pt'] as const;
export type Language = (typeof LANGUAGES)[number];
export const FALLBACK_LANGUAGE: Language = 'en';

export interface Summary {
  frames: number;
  scans: number;
  skipped: number;
}

export interface Messages {
  documentTitle: string;
  metaDescription: string;
  /** The language's own name, shown in the switcher. */
  languageName: string;
  languageLabel: string;
  tagline: string;
  promise: string;
  promiseDetail: string;
  dropLabel: string;
  dropHint: string;
  dropActive: string;
  dropFormats: string;
  tracklistHeading: string;
  track1Title: string;
  track1Text: string;
  track2Title: string;
  track2Text: string;
  track3Title: string;
  track3Text: string;
  workingHeading: string;
  progress: (done: number, total: number) => string;
  resultHeading: string;
  summary: (summary: Summary) => string;
  download: string;
  downloadHint: string;
  skippedHeading: string;
  skipReasons: Record<SkipReason, string>;
  failed: string;
  footer: string;
  sourceLink: string;
}

/** Keys whose value is plain text, the only ones index.html may reference. */
export type TextKey = { [K in keyof Messages]: Messages[K] extends string ? K : never }[keyof Messages];

const plural = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;

const en: Messages = {
  documentTitle: 'Guillotina · cut half-frame scans into single frames',
  metaDescription: 'Cut half-frame film scans into single frames, side A, side B and on. Your photos never leave your device.',
  languageName: 'English',
  languageLabel: 'Language',
  tagline: 'Cut your half-frame film scans into single frames: side\u00a0A, side\u00a0B, and on through the roll.',
  promise: 'Your photos never leave your device.',
  promiseDetail: 'Everything happens here, in this browser tab. Nothing is uploaded, ever.',
  dropLabel: 'Choose scans or a zip',
  dropHint: 'or drop them here',
  dropActive: 'Let go to start cutting',
  dropFormats: 'JPEG · PNG · WebP · ZIP',
  tracklistHeading: 'Tracklist',
  track1Title: 'Load',
  track1Text: 'Loose scans or zips of scans, as many as you like.',
  track2Title: 'Cut',
  track2Text: 'The gaps and borders are found and every frame is trimmed clean. Nothing is ever rotated.',
  track3Title: 'Take',
  track3Text: 'One zip back, your folders kept, each frame named after its side: _A,\u00a0_B,\u00a0_C…',
  workingHeading: 'In the darkroom',
  progress: (done, total) => `${done} of ${total}`,
  resultHeading: 'Your prints are dry',
  summary: ({ frames, scans, skipped }) =>
    `${plural(frames, 'frame', 'frames')} cut from ${plural(scans, 'scan', 'scans')}. ` +
    (skipped === 0 ? 'No files skipped.' : `${plural(skipped, 'file', 'files')} skipped.`),
  download: 'Download Bundle',
  downloadHint: 'A zip with every frame, each named after its side: _A,\u00a0_B,\u00a0_C…',
  skippedHeading: 'Skipped files',
  skipReasons: {
    'unsupported-format': 'Not a JPEG, PNG, WebP or zip file.',
    'unreadable-image': 'The image could not be read; it may be damaged.',
    'unreadable-zip': 'The zip could not be opened; it may be damaged.',
  },
  failed: 'Something went wrong while cutting. Nothing was uploaded; try again with fewer files.',
  footer: 'Made for half-frame cameras. Free and open source under the MIT license.',
  sourceLink: 'Source code',
};

const es: Messages = {
  documentTitle: 'Guillotina · corta escaneos de medio fotograma en fotogramas sueltos',
  metaDescription:
    'Corta escaneos de película de medio fotograma en fotogramas sueltos, cara A, cara B y así. Tus fotos nunca salen de tu dispositivo.',
  languageName: 'Español',
  languageLabel: 'Idioma',
  tagline:
    'Corta los escaneos de tu película de medio fotograma en fotogramas sueltos: cara\u00a0A, cara\u00a0B y así hasta el final del carrete.',
  promise: 'Tus fotos nunca salen de tu dispositivo.',
  promiseDetail: 'Todo ocurre aquí, en esta pestaña del navegador. Nada se sube, nunca.',
  dropLabel: 'Elegir escaneos o un zip',
  dropHint: 'o suéltalos aquí',
  dropActive: 'Suelta para empezar a cortar',
  dropFormats: 'JPEG · PNG · WebP · ZIP',
  tracklistHeading: 'Lista de temas',
  track1Title: 'Carga',
  track1Text: 'Escaneos sueltos o zips de escaneos, todos los que quieras.',
  track2Title: 'Corta',
  track2Text: 'Encuentra las separaciones y los bordes y recorta cada fotograma limpio. Nunca rota nada.',
  track3Title: 'Llévatelos',
  track3Text: 'Un zip de vuelta, con tus carpetas y cada fotograma nombrado por su cara: _A,\u00a0_B,\u00a0_C…',
  workingHeading: 'En el cuarto oscuro',
  progress: (done, total) => `${done} de ${total}`,
  resultHeading: 'Tus copias ya están secas',
  summary: ({ frames, scans, skipped }) =>
    `${plural(frames, 'fotograma cortado', 'fotogramas cortados')} de ${plural(scans, 'escaneo', 'escaneos')}. ` +
    (skipped === 0 ? 'Ningún archivo omitido.' : `${plural(skipped, 'archivo omitido', 'archivos omitidos')}.`),
  download: 'Descargar zip',
  downloadHint: 'Un zip con todos los fotogramas, cada uno nombrado por su cara: _A,\u00a0_B,\u00a0_C…',
  skippedHeading: 'Archivos omitidos',
  skipReasons: {
    'unsupported-format': 'No es un archivo JPEG, PNG, WebP ni zip.',
    'unreadable-image': 'No se pudo leer la imagen; puede estar dañada.',
    'unreadable-zip': 'No se pudo abrir el zip; puede estar dañado.',
  },
  failed: 'Algo salió mal al cortar. No se subió nada; prueba de nuevo con menos archivos.',
  footer: 'Hecho para cámaras de medio fotograma. Libre y de código abierto con licencia MIT.',
  sourceLink: 'Código fuente',
};

const it: Messages = {
  documentTitle: 'Guillotina · taglia le scansioni mezzo formato in singoli fotogrammi',
  metaDescription:
    'Taglia le scansioni di pellicola mezzo formato in singoli fotogrammi, lato A, lato B e così via. Le tue foto non lasciano mai il tuo dispositivo.',
  languageName: 'Italiano',
  languageLabel: 'Lingua',
  tagline:
    'Taglia le scansioni della tua pellicola mezzo formato in singoli fotogrammi: lato\u00a0A, lato\u00a0B e così via fino a fine rullino.',
  promise: 'Le tue foto non lasciano mai il tuo dispositivo.',
  promiseDetail: 'Tutto avviene qui, in questa scheda del browser. Non viene caricato niente, mai.',
  dropLabel: 'Scegli le scansioni o uno zip',
  dropHint: 'oppure trascinale qui',
  dropActive: 'Rilascia per iniziare a tagliare',
  dropFormats: 'JPEG · PNG · WebP · ZIP',
  tracklistHeading: 'Scaletta',
  track1Title: 'Carica',
  track1Text: 'Scansioni sciolte o zip di scansioni, quante ne vuoi.',
  track2Title: 'Taglia',
  track2Text: 'Trova gli spazi tra i fotogrammi e i bordi e rifila ogni fotogramma. Non ruota mai niente.',
  track3Title: 'Porta via',
  track3Text: 'Uno zip in cambio, con le tue cartelle e ogni fotogramma chiamato col suo lato: _A,\u00a0_B,\u00a0_C…',
  workingHeading: 'In camera oscura',
  progress: (done, total) => `${done} di ${total}`,
  resultHeading: 'Le tue stampe sono asciutte',
  summary: ({ frames, scans, skipped }) =>
    `${plural(frames, 'fotogramma tagliato', 'fotogrammi tagliati')} da ${plural(scans, 'scansione', 'scansioni')}. ` +
    (skipped === 0 ? 'Nessun file saltato.' : `${plural(skipped, 'file saltato', 'file saltati')}.`),
  download: 'Scarica lo zip',
  downloadHint: 'Uno zip con tutti i fotogrammi, ognuno chiamato col suo lato: _A,\u00a0_B,\u00a0_C…',
  skippedHeading: 'File saltati',
  skipReasons: {
    'unsupported-format': 'Non è un file JPEG, PNG, WebP o zip.',
    'unreadable-image': 'Impossibile leggere l’immagine; potrebbe essere danneggiata.',
    'unreadable-zip': 'Impossibile aprire lo zip; potrebbe essere danneggiato.',
  },
  failed: 'Qualcosa è andato storto durante il taglio. Non è stato caricato niente; riprova con meno file.',
  footer: 'Fatto per le fotocamere mezzo formato. Libero e open source con licenza MIT.',
  sourceLink: 'Codice sorgente',
};

const pt: Messages = {
  documentTitle: 'Guillotina · corte digitalizações de meio quadro em fotogramas avulsos',
  metaDescription:
    'Corte digitalizações de filme meio quadro em fotogramas avulsos, lado A, lado B e assim por diante. Suas fotos nunca saem do seu dispositivo.',
  languageName: 'Português',
  languageLabel: 'Idioma',
  tagline:
    'Corte as digitalizações do seu filme meio quadro em fotogramas avulsos: lado A, lado B e assim até o fim do rolo.',
  promise: 'Suas fotos nunca saem do seu dispositivo.',
  promiseDetail: 'Tudo acontece aqui, nesta aba do navegador. Nada é enviado, nunca.',
  dropLabel: 'Escolher digitalizações ou um zip',
  dropHint: 'ou solte-as aqui',
  dropActive: 'Solte para começar a cortar',
  dropFormats: 'JPEG · PNG · WebP · ZIP',
  tracklistHeading: 'Lista de faixas',
  track1Title: 'Carregue',
  track1Text: 'Digitalizações avulsas ou zips de digitalizações, quantas quiser.',
  track2Title: 'Corte',
  track2Text: 'Encontra os espaços entre os fotogramas e as bordas e apara cada fotograma. Nunca gira nada.',
  track3Title: 'Leve',
  track3Text: 'Um zip de volta, com suas pastas e cada fotograma nomeado pelo seu lado: _A, _B, _C…',
  workingHeading: 'Na câmara escura',
  progress: (done, total) => `${done} de ${total}`,
  resultHeading: 'Suas cópias já secaram',
  summary: ({ frames, scans, skipped }) =>
    `${plural(frames, 'fotograma cortado', 'fotogramas cortados')} de ${plural(scans, 'digitalização', 'digitalizações')}. ` +
    (skipped === 0 ? 'Nenhum arquivo ignorado.' : `${plural(skipped, 'arquivo ignorado', 'arquivos ignorados')}.`),
  download: 'Baixar zip',
  downloadHint: 'Um zip com todos os fotogramas, cada um nomeado pelo seu lado: _A, _B, _C…',
  skippedHeading: 'Arquivos ignorados',
  skipReasons: {
    'unsupported-format': 'Não é um arquivo JPEG, PNG, WebP nem zip.',
    'unreadable-image': 'Não foi possível ler a imagem; ela pode estar danificada.',
    'unreadable-zip': 'Não foi possível abrir o zip; ele pode estar danificado.',
  },
  failed: 'Algo deu errado ao cortar. Nada foi enviado; tente de novo com menos arquivos.',
  footer: 'Feito para câmeras meio quadro. Livre e de código aberto sob a licença MIT.',
  sourceLink: 'Código-fonte',
};

export const MESSAGES: Record<Language, Messages> = { es, en, it, pt };

export function isLanguage(value: unknown): value is Language {
  return typeof value === 'string' && (LANGUAGES as readonly string[]).includes(value);
}

/** First of the visitor's preferred languages Guillotina speaks, matched by primary subtag. */
export function pickLanguage(preferred: readonly string[]): Language {
  for (const tag of preferred) {
    const primary = tag.toLowerCase().split('-')[0];
    if (isLanguage(primary)) return primary;
  }
  return FALLBACK_LANGUAGE;
}

export function isTextKey(key: string): key is TextKey {
  return key in en && typeof en[key as keyof Messages] === 'string';
}
