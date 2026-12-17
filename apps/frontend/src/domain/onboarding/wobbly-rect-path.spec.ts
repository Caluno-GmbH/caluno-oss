import { describe, expect, test } from 'bun:test';
import { wobblyRoundedRectPath } from './wobbly-rect-path';

describe('wobblyRoundedRectPath', () => {
  test('returns a closed cubic-bézier path', () => {
    const d = wobblyRoundedRectPath(320, 120, 16, { seed: 7 });
    expect(d.startsWith('M ')).toBe(true);
    expect(d.endsWith(' Z')).toBe(true);
    expect(d.includes(' C ')).toBe(true);
  });

  test('is deterministic for a given seed', () => {
    const a = wobblyRoundedRectPath(320, 120, 16, { seed: 7 });
    const b = wobblyRoundedRectPath(320, 120, 16, { seed: 7 });
    expect(a).toBe(b);
  });

  test('different seeds give different paths', () => {
    const a = wobblyRoundedRectPath(320, 120, 16, { seed: 1 });
    const b = wobblyRoundedRectPath(320, 120, 16, { seed: 2 });
    expect(a).not.toBe(b);
  });

  test('degenerate sizes yield an empty path', () => {
    expect(wobblyRoundedRectPath(0, 120, 16)).toBe('');
    expect(wobblyRoundedRectPath(8, 8, 16, { inset: 5 })).toBe('');
  });

  test('neighbouring points never jump more than the amplitude allows', () => {
    const d = wobblyRoundedRectPath(320, 120, 16, { seed: 3, amplitude: 1.5 });
    const onCurve = [...d.matchAll(/C [^,]+, [^,]+, ([\d.-]+) ([\d.-]+)/g)].map(
      (m) => [Number(m[1]), Number(m[2])] as const,
    );
    let maxJump = 0;
    for (let i = 1; i < onCurve.length; i++) {
      const cur = onCurve[i];
      const prev = onCurve[i - 1];
      if (!cur || !prev) continue;
      maxJump = Math.max(
        maxJump,
        Math.hypot(cur[0] - prev[0], cur[1] - prev[1]),
      );
    }
    expect(maxJump).toBeLessThan(30);
  });
});
