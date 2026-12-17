import { describe, expect, test } from 'bun:test';
import { nextSpotlightIndex } from './spotlight-cycle';

describe('nextSpotlightIndex', () => {
  test('advances and wraps', () => {
    expect(nextSpotlightIndex(0, 6)).toBe(1);
    expect(nextSpotlightIndex(5, 6)).toBe(0);
  });
  test('clamps out-of-range current to 0', () => {
    expect(nextSpotlightIndex(-1, 6)).toBe(0);
    expect(nextSpotlightIndex(99, 6)).toBe(0);
  });
  test('returns 0 for empty', () => {
    expect(nextSpotlightIndex(0, 0)).toBe(0);
  });
});
