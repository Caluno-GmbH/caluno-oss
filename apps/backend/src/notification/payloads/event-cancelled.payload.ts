export interface EventCancelledPayload {
  organizationUnitId: string;
  organizationUnitName: string;
  eventId: string;
  eventTitle: string;
  eventLocation?: string | null;
  recipientUserIds: string[];
  /** Recipients who had a seat; only they get the calendar cancellation. */
  joinedUserIds: string[];
  startsAt: Date;
  endsAt: Date;
}
