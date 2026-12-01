import { describe, expect, it } from 'vitest';
import { ratioCut } from './detect-frames';

describe('ratioCut', () => {
  it('cuts a landscape Pair into two Frames, left to right', () => {
    expect(ratioCut({ width: 3000, height: 2000 })).toEqual([
      { x: 0, y: 0, width: 1500, height: 2000 },
      { x: 1500, y: 0, width: 1500, height: 2000 },
    ]);
  });

  it('cuts a portrait Pair into two Frames, top to bottom', () => {
    expect(ratioCut({ width: 2000, height: 3000 })).toEqual([
      { x: 0, y: 0, width: 2000, height: 1500 },
      { x: 0, y: 1500, width: 2000, height: 1500 },
    ]);
  });

  it('cuts a Strip of four Frames', () => {
    expect(ratioCut({ width: 6000, height: 2000 })).toHaveLength(4);
  });

  it('keeps a lone Frame whole, portrait or landscape', () => {
    expect(ratioCut({ width: 1500, height: 2000 })).toEqual([
      { x: 0, y: 0, width: 1500, height: 2000 },
    ]);
    expect(ratioCut({ width: 2000, height: 1500 })).toHaveLength(1);
  });
});
