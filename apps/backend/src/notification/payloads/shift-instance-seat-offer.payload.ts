export type ShiftInstanceSeatOfferKind =
  'offered' | 'takenOver' | 'tookOver' | 'expired';

export interface ShiftInstanceSeatOfferPayload {
  kind: ShiftInstanceSeatOfferKind;
  organizationUnitId: string;
  organizationUnitName: string;
  shiftId: string;
  shiftTitle: string;
  shiftLocation?: string | null;
  instanceId: string;
  startsAt: Date;
  endsAt: Date;
  recipientUserIds: string[];
}
