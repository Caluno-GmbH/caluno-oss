'use client';

import type { ShiftVolunteeringDisplayState } from '@repo/ui';
import { useTranslations } from 'next-intl';

export function useInviteStateLabel() {
  const t = useTranslations('Shift.inviteStatus');
  const tTimeEntryStatus = useTranslations('TimeEntry.status');

  return (state: ShiftVolunteeringDisplayState): string => {
    switch (state) {
      case 'invited':
        return t('invited');
      case 'accepted':
        return t('accepted');
      case 'signed_up':
        return t('signedUp');
      case 'declined':
        return t('declined');
      case 'cancelled':
        return t('cancelled');
      case 'rejected':
        return t('rejected');
      case 'requested':
        return t('pendingApproval');
      case 'waitlisted':
        return t('waitlisted');
      case 'checked_in':
        return t('checkedIn');
      case 'checked_out':
        return t('checkedOut');
      case 'auto_checked_out':
        return tTimeEntryStatus('autoClosed');
      default:
        return state;
    }
  };
}
