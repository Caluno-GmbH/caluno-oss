'use client';

import { useOrganizationUnit } from '@repo/data/react';
import { Button } from '@repo/ui';
import { MailIcon, PhoneIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';

export interface OrgContact {
  phone?: string;
  email?: string;
  person?: string;
}

export const hasContactWay = (contact: OrgContact) =>
  !!(contact.phone || contact.email);

/** Read inside the GraphQL provider; the outcome dialog lives outside it. */
export function useOrgContact(organizationUnitId: string): OrgContact {
  const { data } = useOrganizationUnit(organizationUnitId);
  return {
    phone: data?.phone?.trim() || undefined,
    email: data?.contactEmail?.trim() || undefined,
    person: data?.contactPersonName?.trim() || undefined,
  };
}

export function ContactRequest({
  contact: { phone, email, person },
  dateLabel,
  shiftTitle,
}: {
  contact: OrgContact;
  dateLabel: string;
  shiftTitle: string;
}) {
  const t = useTranslations('Shift.seatOffer');
  const mail = { date: dateLabel, title: shiftTitle };
  return (
    <div className="space-y-3 rounded-2xl border p-4 text-left">
      <p className="text-sm">
        <span className="font-bold">{t('contactShortNotice')}</span>{' '}
        <span className="text-muted-foreground">
          {t('contactBody', { person: person ?? 'none' })}
        </span>
      </p>
      {(phone || email) && (
        <div className="grid gap-2">
          {phone && (
            <Button variant="outline" size="lg" className="w-full" asChild>
              <a href={`tel:${phone.replace(/[^\d+]/g, '')}`}>
                <PhoneIcon className="size-4" />
                <span className="tabular-nums">{phone}</span>
              </a>
            </Button>
          )}
          {email && (
            <Button variant="outline" size="lg" className="w-full" asChild>
              <a
                href={`mailto:${email}?subject=${encodeURIComponent(t('contactMailSubject', mail))}&body=${encodeURIComponent(t('contactMailBody', mail))}`}
              >
                <MailIcon className="size-4" />
                {t('contactEmail')}
              </a>
            </Button>
          )}
        </div>
      )}
    </div>
  );
}

/** Short-notice ask shown before confirming: box with contacts, or a plain hint. */
export function ShortNoticeContact({
  contact,
  dateLabel,
  shiftTitle,
}: {
  contact: OrgContact;
  dateLabel: string;
  shiftTitle: string;
}) {
  const t = useTranslations('Shift.seatOffer');
  if (hasContactWay(contact)) {
    return (
      <ContactRequest
        contact={contact}
        dateLabel={dateLabel}
        shiftTitle={shiftTitle}
      />
    );
  }
  return (
    <p className="rounded-2xl border p-4 text-left text-sm">
      <span className="font-bold">{t('contactShortNotice')}</span>{' '}
      <span className="text-muted-foreground">
        {t('contactBody', { person: contact.person ?? 'none' })}
      </span>
    </p>
  );
}
