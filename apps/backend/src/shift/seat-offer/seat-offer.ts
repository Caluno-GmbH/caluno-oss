export const SEAT_OFFER_CUTOFF_MS = 5 * 60 * 60 * 1000;

/** Offers end this long before the occurrence starts. */
export function seatOfferCutoff(startsAt: Date): Date {
  return new Date(startsAt.getTime() - SEAT_OFFER_CUTOFF_MS);
}

export function canOfferSeatAt(startsAt: Date, now: Date): boolean {
  return now < seatOfferCutoff(startsAt);
}

export function isSeatOfferOpen(
  seatOfferedAt: Date | null | undefined,
  startsAt: Date,
  now: Date,
): boolean {
  return seatOfferedAt != null && canOfferSeatAt(startsAt, now);
}
