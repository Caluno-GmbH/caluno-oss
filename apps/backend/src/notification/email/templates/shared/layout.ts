import mjml2html from 'mjml';
import type { EmailTranslate } from '../../../../i18n/email-translate';
import { emailBrandLogo } from './logo';
import { emailTheme, supportEmailAddress } from './theme';

const { colors, fontStack, brandName } = emailTheme;

export interface RenderEmailOptions {
  /** Used only to label MJML compilation errors. */
  templateName: string;
  subject: string;
  /** Inbox preview snippet shown next to the subject. */
  previewText: string;
  /** MJML body content (typically one or more `<mj-section>`s, e.g. a `card`). */
  body: string;
  /** Optional extra line in the footer explaining why the email was sent. */
  footerNote?: string;
  t: EmailTranslate;
}

/**
 * Wraps template-specific body content in the shared email shell (head config,
 * branded logo header, footer) and compiles it to HTML.
 *
 * @throws if MJML reports compilation errors.
 */
export async function renderEmail(
  options: RenderEmailOptions,
): Promise<{ subject: string; html: string }> {
  const { templateName, subject, previewText, body, footerNote, t } = options;
  const supportEmail = supportEmailAddress();

  const { html, errors } = await mjml2html(`
    <mjml>
      <mj-head>
        <mj-preview>${previewText}</mj-preview>
        <mj-attributes>
          <mj-all font-family="${fontStack}" />
          <mj-text font-size="16px" line-height="1.6" color="${colors.ink}" />
        </mj-attributes>
        <mj-style>
          a { color: ${colors.primaryText}; }
        </mj-style>
      </mj-head>
      <mj-body background-color="${colors.bg}" width="600px">
        <mj-section padding="32px 0 16px">
          <mj-column>
            <mj-text align="center" padding="0">
              ${emailBrandLogo(colors.ink, brandName)}
            </mj-text>
          </mj-column>
        </mj-section>

        ${body}

        <mj-section padding="24px 32px 40px">
          <mj-column>
            <mj-text align="center" font-size="13px" line-height="1.6" color="${colors.muted}" padding="0">
              ${t('layout.supportFooter', { supportLink: `<a href="mailto:${supportEmail}">${supportEmail}</a>` })}${footerNote ? `<br />${footerNote}` : ''}
            </mj-text>
          </mj-column>
        </mj-section>
      </mj-body>
    </mjml>
  `);

  if (errors.length > 0) {
    throw new Error(
      `MJML compilation errors in ${templateName}: ${errors.map((error) => error.message).join(', ')}`,
    );
  }

  return { subject, html };
}

export interface RenderInternalEmailOptions {
  templateName: string;
  subject: string;
  previewText: string;
  body: string;
}

export async function renderInternalEmail(
  options: RenderInternalEmailOptions,
): Promise<{ subject: string; html: string }> {
  const { templateName, subject, previewText, body } = options;

  const { html, errors } = await mjml2html(`
    <mjml>
      <mj-head>
        <mj-preview>${previewText}</mj-preview>
        <mj-attributes>
          <mj-all font-family="${fontStack}" />
          <mj-text font-size="16px" line-height="1.6" color="${colors.ink}" />
        </mj-attributes>
        <mj-style>
          a { color: ${colors.primaryText}; }
        </mj-style>
      </mj-head>
      <mj-body background-color="${colors.bg}" width="600px">
        <mj-section padding="32px 0 16px">
          <mj-column>
            <mj-text align="center" padding="0">
              ${emailBrandLogo(colors.ink, brandName)}
            </mj-text>
          </mj-column>
        </mj-section>

        ${body}
      </mj-body>
    </mjml>
  `);

  if (errors.length > 0) {
    throw new Error(
      `MJML compilation errors in ${templateName}: ${errors.map((error) => error.message).join(', ')}`,
    );
  }

  return { subject, html };
}
