import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// The brand rules in docs/brand.md, checked against styles.css itself:
// colours live only in the token block, and every text pair the page uses meets 7:1.

const css = readFileSync(new URL('./styles.css', import.meta.url), 'utf8');
const [before, rest] = css.split('/* tokens:start */');
const [tokenBlock, after] = (rest ?? '').split('/* tokens:end */');

const COLOUR_LITERAL = /#[0-9a-f]{3,8}\b|\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)\(/gi;

function tokens(block: string): Record<string, string> {
  return Object.fromEntries([...block.matchAll(/--([\w-]+):\s*(#[0-9a-f]{6})\s*;/gi)].map(([, name, value]) => [name, value!]));
}

const [lightBlock, darkBlock] = (tokenBlock ?? '').split('@media (prefers-color-scheme: dark)');
const light = tokens(lightBlock ?? '');
const dark = { ...light, ...tokens(darkBlock ?? '') };

function luminance(hex: string): number {
  const channel = (i: number): number => {
    const c = parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(0) + 0.7152 * channel(1) + 0.0722 * channel(2);
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

/** Text colour on its background, as the page pairs them. */
const TEXT_PAIRS: [string, string][] = [
  ['on-ground', 'ground'],
  ['on-ink', 'ink'],
  ['on-ink-accent', 'ink'],
  ...['cream', 'orange', 'lime', 'pink', 'sky', 'butter'].map((fill): [string, string] => ['ink', fill]),
];

/** Focus rings and control edges against the page ground. */
const NON_TEXT_PAIRS: [string, string][] = [
  ['focus', 'ground'],
  ['control-edge', 'ground'],
];

const CARD_FILLS = ['orange', 'lime', 'pink', 'sky', 'butter'];

describe('styles.css colour tokens', () => {
  it('has one token block, marked', () => {
    expect(tokenBlock).toBeDefined();
    expect(Object.keys(light).length).toBeGreaterThan(5);
  });

  it('writes no colour outside the token block', () => {
    const outside = `${before}\n${after}`;
    expect(outside.match(COLOUR_LITERAL) ?? []).toEqual([]);
  });

  it('only redefines existing tokens in dark mode', () => {
    for (const name of Object.keys(tokens(darkBlock ?? ''))) expect(light).toHaveProperty(name);
  });

  for (const [mode, palette] of [
    ['light', light],
    ['dark', dark],
  ] as const) {
    for (const [fg, bg] of TEXT_PAIRS) {
      it(`${mode}: --${fg} on --${bg} meets 7:1`, () => {
        expect(contrast(palette[fg]!, palette[bg]!)).toBeGreaterThanOrEqual(7);
      });
    }
    for (const [fg, bg] of NON_TEXT_PAIRS) {
      it(`${mode}: --${fg} against --${bg} meets 3:1`, () => {
        expect(contrast(palette[fg]!, palette[bg]!)).toBeGreaterThanOrEqual(3);
      });
    }
    for (const fill of CARD_FILLS) {
      it(`${mode}: a --${fill} card stands out from the ground by its ink border or its fill`, () => {
        const byBorder = contrast(palette.ink!, palette.ground!);
        const byFill = contrast(palette[fill]!, palette.ground!);
        expect(Math.max(byBorder, byFill)).toBeGreaterThanOrEqual(3);
      });
    }
  }
});
