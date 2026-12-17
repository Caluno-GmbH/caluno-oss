import sharp from 'sharp';

/** Longer side of a downscaled image, in pixels. */
export const MAX_IMAGE_LONG_EDGE = 1920;
/** Shorter side of a downscaled image, in pixels (so 1920x1080 or 1080x1920). */
export const MAX_IMAGE_SHORT_EDGE = 1080;
/**
 * Decompression-bomb guard: a small file can decode to a huge pixel buffer
 * (~4 bytes/pixel). 100 MP covers the largest phone cameras.
 */
export const MAX_INPUT_PIXELS = 100_000_000;

const SHARP_INPUT_OPTIONS = { limitInputPixels: MAX_INPUT_PIXELS };

/** EXIF orientations 5-8 swap width and height when applied. */
const FIRST_SIDEWAYS_ORIENTATION = 5;

/**
 * True for a lossless WebP (`VP8L` bitstream). Walks the RIFF chunks so the
 * extended (`VP8X`) layout is handled too.
 */
export function isLosslessWebp(bytes: Buffer): boolean {
  const isWebp =
    bytes.length >= 16 &&
    bytes.toString('ascii', 0, 4) === 'RIFF' &&
    bytes.toString('ascii', 8, 12) === 'WEBP';
  if (!isWebp) {
    return false;
  }

  let offset = 12;
  while (offset + 8 <= bytes.length) {
    const fourCc = bytes.toString('ascii', offset, offset + 4);
    if (fourCc === 'VP8L') {
      return true;
    }
    if (fourCc === 'VP8 ') {
      return false;
    }
    const chunkSize = bytes.readUInt32LE(offset + 4);
    offset += 8 + chunkSize + (chunkSize % 2);
  }
  return false;
}

/**
 * Re-encodes in the source format. Lossless sources stay lossless; JPEG is
 * inherently lossy, so it gets a high-quality setting.
 */
const ENCODERS: Record<
  string,
  (image: sharp.Sharp, source: Buffer) => Promise<Buffer>
> = {
  'image/jpeg': (image) =>
    image.jpeg({ quality: 85, mozjpeg: true }).toBuffer(),
  'image/png': (image) =>
    image.png({ compressionLevel: 9, adaptiveFiltering: true }).toBuffer(),
  'image/webp': (image, source) =>
    image
      .webp(isLosslessWebp(source) ? { lossless: true } : { quality: 85 })
      .toBuffer(),
};

/**
 * Scales an image down so its longer side is at most 1920 px and its shorter
 * side at most 1080 px, whichever way it is oriented (aspect ratio kept, EXIF
 * orientation applied, ICC colour profile kept). Returns null when the image
 * already fits.
 */
export async function downscaleImage(
  bytes: Buffer,
  mimeType: string,
): Promise<Buffer | null> {
  // Resolve the encoder first so an unsupported format fails loudly even
  // when the image already fits.
  const encode = ENCODERS[mimeType];
  if (!encode) {
    throw new Error(`Cannot process image of type ${mimeType}`);
  }

  const metadata = await sharp(bytes, SHARP_INPUT_OPTIONS).metadata();
  const isSideways = (metadata.orientation ?? 1) >= FIRST_SIDEWAYS_ORIENTATION;
  const displayWidth = isSideways ? metadata.height : metadata.width;
  const displayHeight = isSideways ? metadata.width : metadata.height;
  if (!displayWidth || !displayHeight) {
    return null;
  }

  const isLandscape = displayWidth >= displayHeight;
  const maxWidth = isLandscape ? MAX_IMAGE_LONG_EDGE : MAX_IMAGE_SHORT_EDGE;
  const maxHeight = isLandscape ? MAX_IMAGE_SHORT_EDGE : MAX_IMAGE_LONG_EDGE;
  if (displayWidth <= maxWidth && displayHeight <= maxHeight) {
    return null;
  }

  return encode(
    sharp(bytes, SHARP_INPUT_OPTIONS).rotate().keepIccProfile().resize({
      width: maxWidth,
      height: maxHeight,
      fit: 'inside',
      withoutEnlargement: true,
    }),
    bytes,
  );
}
