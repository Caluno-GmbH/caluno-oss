export interface ShiftInstanceRemovedPayload {
  organizationUnitId: string;
  organizationUnitName: string;
  shiftId: string;
  shiftTitle: string;
  shiftLocation?: string | null;
  userId: string;
  /** Had a seat; only then is there a calendar entry to cancel. */
  wasJoined: boolean;
  startsAt: Date;
  endsAt: Date;
  instanceId: string;
}
