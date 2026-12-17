import { parseISO } from 'date-fns';

const HOUR_MS = 60 * 60 * 1000;

/** Mirrors the backend cutoff: offers end 5 hours before the start. */
export const SEAT_OFFER_CUTOFF_MS = 5 * HOUR_MS;

/** Cancellations closer than this ask the volunteer to get in touch. */
export const SHORT_NOTICE_MS = 48 * HOUR_MS;

const msUntil = (startsAt: string, now: Date) =>
  parseISO(startsAt).getTime() - now.getTime();

export const canOfferSeat = (
  startsAt: string | undefined,
  now: Date,
  joinRequiresApproval = false,
) =>
  !joinRequiresApproval &&
  !!startsAt &&
  msUntil(startsAt, now) > SEAT_OFFER_CUTOFF_MS;

export const isShortNotice = (startsAt: string | undefined, now: Date) =>
  !!startsAt && msUntil(startsAt, now) < SHORT_NOTICE_MS;

/** A full occurrence stays joinable while someone offers their seat. */
export const hasSeatToTakeOver = (
  offeredSeatCount: number | null | undefined,
  startsAt: string | undefined,
  now: Date,
) => (offeredSeatCount ?? 0) > 0 && canOfferSeat(startsAt, now);
