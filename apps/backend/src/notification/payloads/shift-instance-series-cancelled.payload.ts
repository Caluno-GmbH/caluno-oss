export interface ShiftInstanceSeriesCancelledPayload {
  organizationUnitId: string;
  organizationUnitName: string;
  shiftId: string;
  shiftTitle: string;
  shiftLocation?: string | null;
  recipientUserIds: string[];
  fromDate: Date;
  /** Dates each volunteer had a seat on, for the calendar cancellation file. */
  joinedInstancesByUserId: Record<
    string,
    { instanceId: string; startsAt: Date; endsAt: Date }[]
  >;
}
