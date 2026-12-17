import { isUnauthenticatedDataError } from '@repo/data';
import { getTranslations } from 'next-intl/server';
import { icsFileName } from '@/domain/calendar/calendar-entries';
import { buildMyAppointmentsIcs } from '@/domain/calendar/my-appointments';
import { resolveLocale } from '@/i18n/routing';
import { getDataClient } from '@/lib/data-client';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const url = new URL(request.url);
  const locale = resolveLocale(url.searchParams.get('locale') ?? 'de');
  const t = await getTranslations({ locale, namespace: 'CalendarExport' });

  let ics: string;
  try {
    const client = await getDataClient({
      locale,
      redirectOnUnauthenticated: false,
    });
    ics = await buildMyAppointmentsIcs(client, {
      baseUrl: process.env.NEXT_PUBLIC_WEB_URL || url.origin,
      calendarName: t('calendarName'),
    });
  } catch (error) {
    if (isUnauthenticatedDataError(error)) {
      return new Response(null, { status: 401 });
    }
    // Backend trouble is not a logout: let Next log it and answer 500.
    throw error;
  }

  return new Response(ics, {
    headers: {
      'Content-Type': 'text/calendar; charset=utf-8',
      'Content-Disposition': `attachment; filename="${icsFileName(t('allFileName'))}"`,
      'Cache-Control': 'private, no-store',
    },
  });
}
