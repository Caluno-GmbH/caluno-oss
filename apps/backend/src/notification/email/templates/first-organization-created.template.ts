import type { EmailTemplateContext } from '../../../i18n/email-translate';
import {
  card,
  type DetailTableRow,
  detailTable,
  escapeHtml,
  heading,
  paragraph,
  renderInternalEmail,
} from './shared';

export interface FirstOrganizationCreatedTemplateData {
  organizationName: string;
  creatorName: string;
  creatorEmail: string;
  estimatedVolunteerCount: number | null;
  createdAt: Date;
}

export async function firstOrganizationCreatedTemplate(
  data: FirstOrganizationCreatedTemplateData,
  { t, formatDateTime }: EmailTemplateContext,
): Promise<{ subject: string; html: string }> {
  const creatorEmail = escapeHtml(data.creatorEmail);
  const rows: DetailTableRow[] = [
    {
      kind: 'pair',
      label: t('firstOrganizationCreated.detailOrganization'),
      value: escapeHtml(data.organizationName),
    },
    {
      kind: 'pair',
      label: t('firstOrganizationCreated.detailCreatedBy'),
      value: `${escapeHtml(data.creatorName)} (<a href="mailto:${creatorEmail}">${creatorEmail}</a>)`,
    },
    ...(data.estimatedVolunteerCount === null
      ? []
      : [
          {
            kind: 'pair' as const,
            label: t('firstOrganizationCreated.detailEstimatedVolunteers'),
            value: String(data.estimatedVolunteerCount),
          },
        ]),
    {
      kind: 'pair',
      label: t('firstOrganizationCreated.detailCreatedAt'),
      value: escapeHtml(formatDateTime(data.createdAt)),
    },
  ];

  const body = card(`
    ${heading(t('firstOrganizationCreated.heading'))}
    ${paragraph(
      t('firstOrganizationCreated.intro', {
        creatorName: escapeHtml(data.creatorName),
        organizationName: escapeHtml(data.organizationName),
      }),
      { padding: '0 0 16px' },
    )}
    ${detailTable(rows)}
  `);

  return renderInternalEmail({
    templateName: 'firstOrganizationCreatedTemplate',
    subject: t('firstOrganizationCreated.subject', {
      organizationName: data.organizationName,
    }),
    previewText: t('firstOrganizationCreated.previewText', {
      creatorName: data.creatorName,
      organizationName: data.organizationName,
    }),
    body,
  });
}
