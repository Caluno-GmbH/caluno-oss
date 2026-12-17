export interface ShiftInstanceCancelledPayload {
  organizationUnitId: string;
  organizationUnitName: string;
  shiftId: string;
  shiftTitle: string;
  shiftLocation?: string | null;
  recipientUserIds: string[];
  /** Recipients who had a seat; only they get the calendar cancellation. */
  joinedUserIds: string[];
  startsAt: Date;
  endsAt: Date;
  instanceId: string;
}
