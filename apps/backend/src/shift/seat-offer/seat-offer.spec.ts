import { describe, expect, it } from 'bun:test';
import { canOfferSeatAt, isSeatOfferOpen, seatOfferCutoff } from './seat-offer';

const startsAt = new Date('2026-12-20T10:00:00Z');

describe('seat offer timing', () => {
  it('ends five hours before start', () => {
    expect(seatOfferCutoff(startsAt).toISOString()).toBe(
      '2026-12-20T05:00:00.000Z',
    );
  });

  it('allows offering until the cutoff', () => {
    expect(canOfferSeatAt(startsAt, new Date('2026-12-20T04:59:59Z'))).toBe(
      true,
    );
    expect(canOfferSeatAt(startsAt, new Date('2026-12-20T05:00:00Z'))).toBe(
      false,
    );
  });

  it('treats an offer as open only while it exists and before the cutoff', () => {
    const before = new Date('2026-12-19T10:00:00Z');
    const after = new Date('2026-12-20T06:00:00Z');
    expect(isSeatOfferOpen(new Date(), startsAt, before)).toBe(true);
    expect(isSeatOfferOpen(null, startsAt, before)).toBe(false);
    expect(isSeatOfferOpen(new Date(), startsAt, after)).toBe(false);
  });
});
