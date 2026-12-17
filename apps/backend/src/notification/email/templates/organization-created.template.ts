import type { EmailTemplateContext } from '../../../i18n/email-translate';
import {
  button,
  card,
  divider,
  emailTheme,
  escapeHtml,
  heading,
  link,
  orderedListItem,
  organizationAdminUrl,
  paragraph,
  renderEmail,
  strong,
  supportEmailAddress,
} from './shared';

const GUIDE_URL = 'https://www.caluno.org/guide';
const GUIDE_LABEL = 'caluno.org/guide';

export interface OrganizationCreatedTemplateData {
  organizationUnitId: string;
  organizationName: string;
  recipientFirstName: string;
}

export async function organizationCreatedTemplate(
  data: OrganizationCreatedTemplateData,
  { t }: EmailTemplateContext,
): Promise<{ subject: string; html: string }> {
  const firstName = escapeHtml(data.recipientFirstName);
  const organizationName = escapeHtml(data.organizationName);
  const organizationUrl = organizationAdminUrl(data.organizationUnitId);
  const brandName = emailTheme.brandName;
  const supportEmail = supportEmailAddress();

  const body = card(`
    ${heading(t('organizationCreated.heading', { brandName }))}
    ${paragraph(t('organizationCreated.greeting', { firstName }), { padding: '0 0 16px' })}
    ${paragraph(
      `${t('organizationCreated.introBefore')} ${strong(organizationName)} ${t('organizationCreated.introAfter')}`,
    )}
    ${button({
      href: organizationUrl,
      label: t('organizationCreated.buttonLabel', { organizationName }),
    })}
    ${divider()}
    ${heading(t('organizationCreated.nextStepsHeading'), { size: '18px', padding: '0 0 16px', letterSpacing: '-0.01em' })}
    ${orderedListItem(1, `${strong(`${t('organizationCreated.step1Title')}:`)} ${t('organizationCreated.step1Detail')}`)}
    ${orderedListItem(2, `${strong(`${t('organizationCreated.step2Title')}:`)} ${t('organizationCreated.step2Detail')}`)}
    ${orderedListItem(3, `${strong(`${t('organizationCreated.step3Title')}:`)} ${t('organizationCreated.step3Detail')}`, { last: true })}
    ${divider('24px 0')}
    ${paragraph(t('organizationCreated.guide', { guideLink: link(GUIDE_URL, GUIDE_LABEL) }), { padding: '0 0 16px' })}
    ${paragraph(t('organizationCreated.support', { supportLink: link(`mailto:${supportEmail}`, supportEmail) }))}
    ${paragraph(t('organizationCreated.signOff', { brandName }), { padding: '0' })}
  `);

  return renderEmail({
    templateName: 'organizationCreatedTemplate',
    t,
    subject: t('organizationCreated.subject', {
      brandName,
      firstName: data.recipientFirstName,
    }),
    previewText: t('organizationCreated.previewText', { organizationName }),
    body,
    footerNote: t('organizationCreated.footerNote', { brandName }),
  });
}
