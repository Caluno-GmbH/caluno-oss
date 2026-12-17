import { describe, expect, it } from 'bun:test';
import sharp from 'sharp';
import { downscaleImage, isLosslessWebp } from './image-resize';

const make = (width: number, height: number, fmt: 'png' | 'jpeg' | 'webp') =>
  sharp({
    create: { width, height, channels: 3, background: '#888' },
  })
    [fmt]()
    .toBuffer();

describe('downscaleImage', () => {
  it('scales large images to fit 1920x1080, keeping aspect ratio', async () => {
    const out = await downscaleImage(
      await make(4000, 3000, 'jpeg'),
      'image/jpeg',
    );
    expect(out).toBeDefined();
    if (out) {
      const meta = await sharp(out).metadata();
      expect(meta.height).toBe(1080);
      expect(meta.width).toBe(1440);
    }
  });

  it('keeps PNG format', async () => {
    const out = await downscaleImage(
      await make(3840, 2160, 'png'),
      'image/png',
    );
    expect(out).toBeDefined();
    if (out) {
      const meta = await sharp(out).metadata();
      expect(meta.format).toBe('png');
      expect(meta.width).toBe(1920);
    }
  });

  it('keeps WebP format', async () => {
    const out = await downscaleImage(
      await make(3840, 2160, 'webp'),
      'image/webp',
    );
    const meta = await sharp(out as Buffer).metadata();
    expect(meta.format).toBe('webp');
    expect(meta.width).toBe(1920);
  });

  it('throws for unsupported formats, even when the image fits', async () => {
    await expect(
      downscaleImage(await make(100, 100, 'png'), 'image/avif'),
    ).rejects.toThrow('Cannot process');
  });

  it('rejects images above the input pixel limit', async () => {
    const bomb = await sharp({
      create: {
        width: 10_001,
        height: 10_001,
        channels: 3,
        background: '#000',
      },
    })
      .png()
      .toBuffer();
    await expect(downscaleImage(bomb, 'image/png')).rejects.toThrow();
  });

  it('returns null when the image already fits', async () => {
    expect(
      await downscaleImage(await make(1920, 1080, 'jpeg'), 'image/jpeg'),
    ).toBeNull();
  });

  it('keeps the longer side at 1920 and shorter at 1080 for portrait images', async () => {
    const out = await downscaleImage(
      await make(3024, 4032, 'jpeg'),
      'image/jpeg',
    );
    const meta = await sharp(out as Buffer).metadata();
    expect(meta.width).toBe(1080);
    expect(meta.height).toBe(1440);
  });

  it('leaves a 1080x1920 portrait untouched', async () => {
    expect(
      await downscaleImage(await make(1080, 1920, 'jpeg'), 'image/jpeg'),
    ).toBeNull();
  });

  it('keeps the ICC colour profile when resizing', async () => {
    const withProfile = await sharp({
      create: { width: 3000, height: 2000, channels: 3, background: '#888' },
    })
      .withIccProfile('p3')
      .jpeg()
      .toBuffer();
    const out = await downscaleImage(withProfile, 'image/jpeg');
    const meta = await sharp(out as Buffer).metadata();
    expect(meta.icc).toBeDefined();
  });

  it('keeps lossless WebP lossless and lossy WebP lossy', async () => {
    const lossless = await sharp({
      create: { width: 3000, height: 2000, channels: 3, background: '#888' },
    })
      .webp({ lossless: true })
      .toBuffer();
    const lossy = await make(3000, 2000, 'webp');
    expect(isLosslessWebp(lossless)).toBe(true);
    expect(isLosslessWebp(lossy)).toBe(false);

    const outLossless = await downscaleImage(lossless, 'image/webp');
    const outLossy = await downscaleImage(lossy, 'image/webp');
    expect(isLosslessWebp(outLossless as Buffer)).toBe(true);
    expect(isLosslessWebp(outLossy as Buffer)).toBe(false);
  });
});
