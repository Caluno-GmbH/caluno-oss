import { describe, expect, it } from 'bun:test';
import sharp from 'sharp';
import { downscaleImage } from './image-resize';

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
});
