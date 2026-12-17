import { describe, expect, it } from 'bun:test';
import {
  clampFocalPoint,
  focalPointFromPointer,
  focalPointSchema,
  nudgeFocalPoint,
  pickFocalPoint,
  toObjectPosition,
} from './focal-point';

describe('toObjectPosition', () => {
  it('centres images without a focal point', () => {
    expect(toObjectPosition(null)).toBe('50% 50%');
    expect(toObjectPosition(undefined)).toBe('50% 50%');
  });

  it('maps fractions to percentages', () => {
    expect(toObjectPosition({ x: 0.2, y: 0.75 })).toBe('20% 75%');
  });

  it('rounds to whole percent', () => {
    expect(toObjectPosition({ x: 0.3333, y: 0.6666 })).toBe('33% 67%');
  });
});

describe('toObjectPosition with invalid coordinates', () => {
  it('never emits invalid CSS', () => {
    expect(toObjectPosition({ x: Number.NaN, y: 2 })).toBe('50% 100%');
  });
});

describe('clampFocalPoint', () => {
  it('falls back to the centre for non-finite coordinates', () => {
    expect(
      clampFocalPoint({ x: Number.NaN, y: Number.POSITIVE_INFINITY }),
    ).toEqual({
      x: 0.5,
      y: 0.5,
    });
  });

  it('keeps points inside the image', () => {
    expect(clampFocalPoint({ x: -1, y: 2 })).toEqual({ x: 0, y: 1 });
  });

  it('leaves valid points alone', () => {
    expect(clampFocalPoint({ x: 0.4, y: 0.6 })).toEqual({ x: 0.4, y: 0.6 });
  });
});

describe('pickFocalPoint', () => {
  it('drops extra GraphQL fields', () => {
    const fromApi = { __typename: 'FocalPoint' as const, x: 0.1, y: 0.9 };
    expect(pickFocalPoint(fromApi)).toEqual({ x: 0.1, y: 0.9 });
  });

  it('keeps a missing point missing', () => {
    expect(pickFocalPoint(null)).toBeNull();
    expect(pickFocalPoint(undefined)).toBeNull();
  });
});

describe('focalPointSchema', () => {
  it('accepts the edges of the image', () => {
    expect(focalPointSchema.safeParse({ x: 0, y: 1 }).success).toBe(true);
  });

  it('rejects points outside the image', () => {
    expect(focalPointSchema.safeParse({ x: 1.2, y: 0.5 }).success).toBe(false);
  });
});

describe('nudgeFocalPoint', () => {
  it('starts from the centre when no point is set', () => {
    expect(nudgeFocalPoint(null, 'ArrowRight')).toEqual({ x: 0.55, y: 0.5 });
    expect(nudgeFocalPoint(undefined, 'ArrowUp')).toEqual({ x: 0.5, y: 0.45 });
  });

  it('moves one step per arrow key', () => {
    const point = { x: 0.5, y: 0.5 };
    expect(nudgeFocalPoint(point, 'ArrowLeft')).toEqual({ x: 0.45, y: 0.5 });
    expect(nudgeFocalPoint(point, 'ArrowDown')).toEqual({ x: 0.5, y: 0.55 });
  });

  it('stops at the image edges', () => {
    expect(nudgeFocalPoint({ x: 0, y: 1 }, 'ArrowLeft')).toEqual({
      x: 0,
      y: 1,
    });
    expect(nudgeFocalPoint({ x: 0.98, y: 0.5 }, 'ArrowRight')).toEqual({
      x: 1,
      y: 0.5,
    });
  });

  it('does not accumulate float noise over repeated presses', () => {
    let point: { x: number; y: number } | null = null;
    for (let i = 0; i < 7; i++) {
      point = nudgeFocalPoint(point, 'ArrowRight');
    }
    expect(point).toEqual({ x: 0.85, y: 0.5 });
  });

  it('moves a coarse step with shift', () => {
    expect(nudgeFocalPoint({ x: 0.5, y: 0.5 }, 'ArrowRight', true)).toEqual({
      x: 0.75,
      y: 0.5,
    });
  });

  it('ignores other keys', () => {
    expect(nudgeFocalPoint({ x: 0.5, y: 0.5 }, 'Enter')).toBeNull();
    expect(nudgeFocalPoint({ x: 0.5, y: 0.5 }, 'a')).toBeNull();
  });
});

describe('focalPointFromPointer', () => {
  const rect = { left: 100, top: 50, width: 200, height: 100 };

  it('maps a pointer inside the frame to fractions', () => {
    expect(focalPointFromPointer({ clientX: 150, clientY: 125 }, rect)).toEqual(
      { x: 0.25, y: 0.75 },
    );
  });

  it('clamps a drag that leaves the frame', () => {
    expect(focalPointFromPointer({ clientX: 0, clientY: 900 }, rect)).toEqual({
      x: 0,
      y: 1,
    });
  });

  it('ignores a frame without size', () => {
    expect(
      focalPointFromPointer(
        { clientX: 10, clientY: 10 },
        { left: 0, top: 0, width: 0, height: 40 },
      ),
    ).toBeNull();
  });
});
