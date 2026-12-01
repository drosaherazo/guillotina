import { describe, expect, it } from 'vitest';
import { cropRects, detectionScale, MAX_DETECTION_PIXELS } from './crop-geometry';

describe('detectionScale', () => {
  it('looks at Scans that fit at full size', () => {
    expect(detectionScale(3000, 2000)).toBe(1);
    expect(detectionScale(4096, 4096)).toBe(1);
  });

  it('shrinks bigger Scans to fit the budget', () => {
    const scale = detectionScale(8000, 6000);
    expect(scale).toBeLessThan(1);
    expect(8000 * scale * 6000 * scale).toBeCloseTo(MAX_DETECTION_PIXELS, -2);
    expect(detectionScale(200, 100, 5000)).toBe(0.5);
  });
});

describe('cropRects', () => {
  it('keeps whole-pixel Frames at full size as they are', () => {
    const frames = [
      { x: 10, y: 5, width: 1480, height: 1990 },
      { x: 1510, y: 5, width: 1480, height: 1990 },
    ];
    expect(cropRects(frames, 1, 3000, 2000)).toEqual(frames);
  });

  it('scales Frames back up to the full-size Scan', () => {
    expect(cropRects([{ x: 5, y: 10, width: 40, height: 30 }], 0.5, 200, 100)).toEqual([
      { x: 10, y: 20, width: 80, height: 60 },
    ]);
  });

  it('rounds edges inwards, never into a Gap', () => {
    expect(cropRects([{ x: 10.2, y: 0.5, width: 20.6, height: 9 }], 1, 100, 100)).toEqual([
      { x: 11, y: 1, width: 19, height: 8 },
    ]);
  });

  it('keeps crops inside the Scan and drops empty ones', () => {
    const frames = [
      { x: -5, y: -5, width: 60, height: 120 },
      { x: 50, y: 0, width: 0, height: 100 },
      { x: 120, y: 0, width: 10, height: 100 },
    ];
    expect(cropRects(frames, 1, 100, 100)).toEqual([{ x: 0, y: 0, width: 55, height: 100 }]);
  });

  it('keeps the whole Scan when no Frame is left', () => {
    expect(cropRects([], 1, 300, 200)).toEqual([{ x: 0, y: 0, width: 300, height: 200 }]);
  });
});
