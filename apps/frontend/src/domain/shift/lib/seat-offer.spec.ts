import { describe, expect, it } from 'bun:test';
import { parseISO } from 'date-fns';
import { canOfferSeat, hasSeatToTakeOver, isShortNotice } from './seat-offer';

const now = parseISO('2026-12-11T10:00:00Z');
const inHours = (h: number) =>
  new Date(now.getTime() + h * 60 * 60 * 1000).toISOString();

describe('seat offer timing', () => {
  it('allows offers until five hours before the start', () => {
    expect(canOfferSeat(inHours(6), now)).toBe(true);
    expect(canOfferSeat(inHours(5), now)).toBe(false);
    expect(canOfferSeat(undefined, now)).toBe(false);
  });

  it('does not allow offering a seat when joining needs approval', () => {
    expect(canOfferSeat(inHours(6), now, true)).toBe(false);
  });

  it('flags cancellations within 48 hours as short notice', () => {
    expect(isShortNotice(inHours(47), now)).toBe(true);
    expect(isShortNotice(inHours(49), now)).toBe(false);
  });

  it('offers a takeover only for open offers before the cutoff', () => {
    expect(hasSeatToTakeOver(1, inHours(24), now)).toBe(true);
    expect(hasSeatToTakeOver(0, inHours(24), now)).toBe(false);
    expect(hasSeatToTakeOver(1, inHours(4), now)).toBe(false);
  });
});
