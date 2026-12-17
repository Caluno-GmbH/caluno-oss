import type { EmailTemplateContext } from '../../../i18n/email-translate';
import type { ShiftInstanceSeatOfferKind } from '../../payloads/shift-instance-seat-offer.payload';
import {
  button,
  card,
  type DetailTableRow,
  detailTable,
  divider,
  emailTheme,
  escapeHtml,
  heading,
  note,
  paragraph,
  renderEmail,
  shiftPublicUrl,
} from './shared';

export interface ShiftInstanceSeatOfferTemplateData {
  kind: ShiftInstanceSeatOfferKind;
  organizationUnitName: string;
  shiftId: string;
  shiftTitle: string;
  shiftLocation?: string | null;
  instanceId: string;
  recipientFirstName: string;
  startsAt: Date;
  endsAt: Date;
}

const NS = 'shiftInstanceSeatOffer';

function buildDetailRows(
  data: ShiftInstanceSeatOfferTemplateData,
  { t, formatDate, formatTime }: EmailTemplateContext,
): DetailTableRow[] {
  const rows: DetailTableRow[] = [
    {
      kind: 'pair',
      label: t(`${NS}.detailShift`),
      value: escapeHtml(data.shiftTitle),
    },
    {
      kind: 'pair',
      label: t(`${NS}.detailOrganization`),
      value: escapeHtml(data.organizationUnitName),
    },
    {
      kind: 'pair',
      label: t(`${NS}.detailWhen`),
      value: escapeHtml(
        t(`${NS}.whenRange`, {
          date: formatDate(data.startsAt),
          timeRange: `${formatTime(data.startsAt)} – ${formatTime(data.endsAt)}`,
        }),
      ),
    },
  ];

  if (data.shiftLocation) {
    rows.push({
      kind: 'pair',
      label: t(`${NS}.detailLocation`),
      value: escapeHtml(data.shiftLocation),
    });
  }

  return rows;
}

export async function shiftInstanceSeatOfferTemplate(
  data: ShiftInstanceSeatOfferTemplateData,
  context: EmailTemplateContext,
): Promise<{ subject: string; html: string }> {
  const { t } = context;
  const key = `${NS}.${data.kind}`;
  const firstName = escapeHtml(data.recipientFirstName);
  const startsAtText = escapeHtml(context.formatDateTime(data.startsAt));

  const body = card(`
    ${heading(t(`${key}.heading`))}
    ${paragraph(t(`${key}.greeting`, { firstName }), { padding: '0 0 20px' })}
    ${detailTable(buildDetailRows(data, context))}
    ${button({
      href: shiftPublicUrl(data.shiftId, data.instanceId),
      label: t(`${key}.buttonLabel`),
    })}
    ${divider()}
    ${note(t(`${key}.note`))}
  `);

  return renderEmail({
    templateName: 'shiftInstanceSeatOfferTemplate',
    t,
    subject: t(`${key}.subject`, { shiftTitle: data.shiftTitle }),
    previewText: t(`${key}.previewText`, {
      shiftTitle: data.shiftTitle,
      organizationName: data.organizationUnitName,
      startsAt: startsAtText,
    }),
    body,
    footerNote: t(`${key}.footerNote`, { brandName: emailTheme.brandName }),
  });
}
