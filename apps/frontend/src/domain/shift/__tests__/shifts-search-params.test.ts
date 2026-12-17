import { describe, expect, it } from 'bun:test';
import { parseAsLocalDate } from '../shifts-search-params';

describe('parseAsLocalDate', () => {
  it('serialises a picked local midnight as the same calendar day', () => {
    // The date picker emits browser-local midnight; east of UTC this is the
    // previous day in UTC, which `toISOString()` would leak into the URL.
    expect(parseAsLocalDate.serialize(new Date(2026, 9, 29))).toBe(
      '2026-10-29',
    );
  });

  it('serialises a parsed URL date as the same calendar day', () => {
    const parsed = parseAsLocalDate.parse('2026-10-29');
    expect(parsed && parseAsLocalDate.serialize(parsed)).toBe('2026-10-29');
  });

  it('serialises a Berlin midnight as the same calendar day', () => {
    // Berlin midnight is the previous day in UTC, which `toISOString()` would
    // leak into the URL.
    expect(
      parseAsLocalDate.serialize(new Date('2026-10-28T23:00:00.000Z')),
    ).toBe('2026-10-29');
  });

  it('round-trips a URL date to the same calendar day', () => {
    const parsed = parseAsLocalDate.parse('2026-10-29');
    expect(parsed?.getTime()).toBe(Date.parse('2026-10-28T23:00:00.000Z'));
    expect(parsed && parseAsLocalDate.serialize(parsed)).toBe('2026-10-29');
  });

  it('accepts a full ISO timestamp by its date part', () => {
    expect(parseAsLocalDate.parse('2026-10-29T00:00:00.000Z')?.getTime()).toBe(
      Date.parse('2026-10-28T23:00:00.000Z'),
    );
  });

  it('rejects garbage', () => {
    expect(parseAsLocalDate.parse('not-a-date')).toBeNull();
  });
});
