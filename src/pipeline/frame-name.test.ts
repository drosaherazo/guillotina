import { describe, expect, it } from 'vitest';
import { frameName, sideLetter, uniquePath } from './frame-name';

describe('sideLetter', () => {
  it('gives A, B, C… in Reading order', () => {
    expect([0, 1, 2, 25].map(sideLetter)).toEqual(['A', 'B', 'C', 'Z']);
  });

  it('keeps going past Z like spreadsheet columns', () => {
    expect([26, 27, 51, 52, 701, 702].map(sideLetter)).toEqual(['AA', 'AB', 'AZ', 'BA', 'ZZ', 'AAA']);
  });
});

describe('frameName', () => {
  it('adds the Side before the extension', () => {
    expect(frameName('scan.jpg', 0, 'image/jpeg')).toBe('scan_A.jpg');
    expect(frameName('scan.jpg', 1, 'image/jpeg')).toBe('scan_B.jpg');
    expect(frameName('scan.png', 2, 'image/png')).toBe('scan_C.png');
    expect(frameName('scan.webp', 0, 'image/webp')).toBe('scan_A.webp');
  });

  it('keeps the folders of the zip the Scan came from', () => {
    expect(frameName('roll 12/day one/0001.jpg', 1, 'image/jpeg')).toBe('roll 12/day one/0001_B.jpg');
  });

  it('keeps the extension as the lab wrote it', () => {
    expect(frameName('SCAN.JPG', 0, 'image/jpeg')).toBe('SCAN_A.JPG');
    expect(frameName('scan.jpeg', 0, 'image/jpeg')).toBe('scan_A.jpeg');
    expect(frameName('scan.PNG', 1, 'image/png')).toBe('scan_B.PNG');
  });

  it('swaps the extension when the Frame changes type', () => {
    expect(frameName('scan.webp', 0, 'image/png')).toBe('scan_A.png');
    expect(frameName('scan.WEBP', 1, 'image/png')).toBe('scan_B.png');
  });

  it('only treats the last dot as an extension', () => {
    expect(frameName('my.trip.v2.jpg', 0, 'image/jpeg')).toBe('my.trip.v2_A.jpg');
  });

  it('adds an extension to a name without one', () => {
    expect(frameName('scan', 0, 'image/jpeg')).toBe('scan_A.jpg');
    expect(frameName('roll/scan', 1, 'image/png')).toBe('roll/scan_B.png');
  });

  it('keeps a dot that is not an image extension', () => {
    expect(frameName('scan.final', 0, 'image/jpeg')).toBe('scan.final_A.jpg');
    expect(frameName('scan.tif', 0, 'image/jpeg')).toBe('scan.tif_A.jpg');
    expect(frameName('roll.2/scan', 0, 'image/jpeg')).toBe('roll.2/scan_A.jpg');
  });

  it('does not take a leading dot for an extension', () => {
    expect(frameName('.jpg', 0, 'image/jpeg')).toBe('.jpg_A.jpg');
  });
});

describe('uniquePath', () => {
  it('keeps a path nobody took', () => {
    expect(uniquePath('scan_A.jpg', new Set())).toBe('scan_A.jpg');
  });

  it('numbers later copies of the same path', () => {
    const taken = new Set<string>();
    expect(uniquePath('scan_A.jpg', taken)).toBe('scan_A.jpg');
    expect(uniquePath('scan_A.jpg', taken)).toBe('scan_A (2).jpg');
    expect(uniquePath('scan_A.jpg', taken)).toBe('scan_A (3).jpg');
  });

  it('treats paths that differ only in case as the same file', () => {
    const taken = new Set<string>();
    uniquePath('Scan_A.JPG', taken);
    expect(uniquePath('scan_A.jpg', taken)).toBe('scan_A (2).jpg');
  });

  it('catches a WebP Scan falling back onto a PNG of the same name', () => {
    const taken = new Set<string>();
    const fromPng = uniquePath(frameName('scan.png', 0, 'image/png'), taken);
    const fromWebp = uniquePath(frameName('scan.webp', 0, 'image/png'), taken);
    expect([fromPng, fromWebp]).toEqual(['scan_A.png', 'scan_A (2).png']);
  });

  it('only looks for the extension in the file name', () => {
    const taken = new Set(['roll.2/scan_a']);
    expect(uniquePath('roll.2/scan_A', taken)).toBe('roll.2/scan_A (2)');
  });

  it('keeps the same name in different folders', () => {
    const taken = new Set<string>();
    uniquePath('a/scan_A.jpg', taken);
    expect(uniquePath('b/scan_A.jpg', taken)).toBe('b/scan_A.jpg');
  });
});
