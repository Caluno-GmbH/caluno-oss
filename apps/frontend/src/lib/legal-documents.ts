import type { Locale } from '@repo/data';
import { formats } from '@/lib/formatting/formats';
import { parseDayKey } from '@/lib/formatting/zoned';
import { privacyPolicyPdfUrl } from '@/lib/privacy-policy';
import { SERVER_API_URL } from '@/lib/server-api-url';
import { termsPdfUrl } from '@/lib/terms';

export type LegalDocumentsSummary = {
  privacyNotice: { lastChangedOn: string };
  terms: { version: string; lastChangedOn: string } | null;
};

// Doubles as the `Profile` translation key of the card title.
export type LegalDocumentKind = 'privacyNotice' | 'termsAndConditions';

export type LegalDocumentCard = {
  kind: LegalDocumentKind;
  href: string;
  lastChangedOn: string | null;
};

/**
 * Last-changed dates of the current legal documents. Resolves `null` on any
 * failure so the profile still links the documents, just without dates.
 */
export async function fetchLegalDocuments(): Promise<LegalDocumentsSummary | null> {
  try {
    const response = await fetch(`${SERVER_API_URL}/legal/documents`, {
      cache: 'no-store',
    });

    if (!response.ok) {
      return null;
    }

    return (await response.json()) as LegalDocumentsSummary;
  } catch {
    return null;
  }
}

export function buildLegalDocumentCards(
  summary: LegalDocumentsSummary | null,
  locale: Locale,
): LegalDocumentCard[] {
  return [
    {
      kind: 'privacyNotice',
      href: privacyPolicyPdfUrl(locale),
      lastChangedOn: summary?.privacyNotice.lastChangedOn ?? null,
    },
    {
      kind: 'termsAndConditions',
      href: termsPdfUrl(locale),
      lastChangedOn: summary?.terms?.lastChangedOn ?? null,
    },
  ];
}

// `date` is a calendar day (YYYY-MM-DD), not an instant: read it as that day
// in the app time zone so neither the server's nor the browser's zone can
// shift it to a neighbouring day.
export function formatLastChanged(date: string, locale: Locale): string {
  const day = parseDayKey(date);
  return day ? formats(locale).formatDate(day, 'dayMonthYearShort') : date;
}
