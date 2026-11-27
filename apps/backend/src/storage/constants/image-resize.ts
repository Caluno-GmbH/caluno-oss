import sharp from 'sharp';

export const MAX_IMAGE_WIDTH = 1920;
export const MAX_IMAGE_HEIGHT = 1080;
/**
 * Decompression-bomb guard: a small file can decode to a huge pixel buffer
 * (~4 bytes/pixel). 100 MP covers the largest phone cameras.
 */
export const MAX_INPUT_PIXELS = 100_000_000;

const SHARP_INPUT_OPTIONS = { limitInputPixels: MAX_INPUT_PIXELS };

const ENCODERS: Record<string, (img: sharp.Sharp) => Promise<Buffer>> = {
  'image/jpeg': (img) => img.jpeg({ quality: 85 }).toBuffer(),
  'image/png': (img) => img.png().toBuffer(),
  'image/webp': (img) => img.webp({ quality: 85 }).toBuffer(),
};

/**
 * Scales an image down to fit within 1920x1080 (aspect ratio kept, EXIF
 * orientation applied). Returns null when the image already fits.
 */
export async function downscaleImage(
  bytes: Buffer,
  mimeType: string,
): Promise<Buffer | null> {
  // Resolve the encoder first so an unsupported format fails loudly even
  // when the image already fits.
  const encoder = ENCODERS[mimeType];
  if (!encoder) {
    throw new Error(`Cannot process image of type ${mimeType}`);
  }

  const meta = await sharp(bytes, SHARP_INPUT_OPTIONS).metadata();
  const swap = (meta.orientation ?? 1) >= 5;
  const w = swap ? meta.height : meta.width;
  const h = swap ? meta.width : meta.height;
  if (!w || !h || (w <= MAX_IMAGE_WIDTH && h <= MAX_IMAGE_HEIGHT)) {
    return null;
  }

  return encoder(
    sharp(bytes, SHARP_INPUT_OPTIONS).rotate().resize({
      width: MAX_IMAGE_WIDTH,
      height: MAX_IMAGE_HEIGHT,
      fit: 'inside',
      withoutEnlargement: true,
    }),
  );
}
