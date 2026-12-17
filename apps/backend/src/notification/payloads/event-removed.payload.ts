export interface EventRemovedPayload {
  organizationUnitId: string;
  organizationUnitName: string;
  eventId: string;
  eventTitle: string;
  eventLocation?: string | null;
  userId: string;
  /** Had a seat; only then is there a calendar entry to cancel. */
  wasJoined: boolean;
  startsAt: Date;
  endsAt: Date;
}
