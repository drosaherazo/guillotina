import type { Rect } from '../core/types';
import { detectFrames } from '../cutter/detect-frames';
import { cropRects, detectionScale } from './crop-geometry';
import { sniffType } from './expand-batch';
import type { CutScan, EncodedImage } from './run-batch';

/** JPEG (and WebP) quality of the Frames: visually lossless. */
const QUALITY = 0.95;

/**
 * Decodes a Scan, asks the cutter where its Frames are, and crops and encodes each
 * one in the Scan's type. Browser-only (canvas); kept thin because Node cannot run it.
 */
export const cutScan: CutScan = async ({ bytes, type }) => {
  // `from-image` shows the Scan the way every viewer does; Guillotina never rotates
  // beyond that. Frames are written without metadata, so this orientation is final.
  const bitmap = await createImageBitmap(new Blob([bytes as BlobPart], { type }), { imageOrientation: 'from-image' });
  try {
    const { width, height } = bitmap;
    const scale = detectionScale(width, height);
    const { frames } = detectFrames(readPixels(bitmap, Math.round(width * scale), Math.round(height * scale)));

    const encoded: EncodedImage[] = [];
    for (const crop of cropRects(frames, scale, width, height)) {
      encoded.push(await encode(bitmap, crop, type));
    }
    return encoded;
  } finally {
    bitmap.close();
  }
};

function readPixels(bitmap: ImageBitmap, width: number, height: number): ImageData {
  const canvas = new OffscreenCanvas(Math.max(1, width), Math.max(1, height));
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) throw new Error('No 2D canvas');
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return context.getImageData(0, 0, canvas.width, canvas.height);
}

async function encode(bitmap: ImageBitmap, crop: Rect, type: EncodedImage['type']): Promise<EncodedImage> {
  const canvas = new OffscreenCanvas(crop.width, crop.height);
  const context = canvas.getContext('2d');
  if (!context) throw new Error('No 2D canvas');
  context.drawImage(bitmap, crop.x, crop.y, crop.width, crop.height, 0, 0, crop.width, crop.height);
  const blob = await canvas.convertToBlob({ type, quality: QUALITY });
  const bytes = new Uint8Array(await blob.arrayBuffer());
  // A browser that cannot write the type (WebP on Safari) writes PNG instead.
  const written = sniffType(bytes.subarray(0, 12));
  return { bytes, type: written && written !== 'zip' ? written : 'image/png' };
}
