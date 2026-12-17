import { describe, expect, it } from 'bun:test';
import { createEmailTemplateFixture } from '../../../../test/helpers/email-template-fixture';
import { organizationCreatedTemplate } from './organization-created.template';

const baseData = {
  organizationUnitId: 'unit-1',
  organizationName: 'Lesepaten & Co',
  recipientFirstName: 'Sam',
};

describe('organizationCreatedTemplate', () => {
  it('renders the German welcome copy', async () => {
    const { subject, html } = await organizationCreatedTemplate(
      baseData,
      createEmailTemplateFixture('de'),
    );

    expect(subject).toBe('Willkommen bei Caluno, Sam');
    expect(html).toContain('Willkommen bei Caluno');
    expect(html).toContain(
      'Lesepaten &amp; Co ist eingerichtet. Drei Schritte für deinen Start.',
    );
    expect(html).toContain(
      '<strong style="color:#323a49;font-weight:700">Lesepaten &amp; Co</strong> ist eingerichtet – du kannst direkt loslegen.',
    );
    expect(html).toContain('Lesepaten &amp; Co öffnen');
    expect(html).toContain('Deine nächsten Schritte');
    expect(html).toContain(
      '<strong style="color:#323a49;font-weight:700">Ehrenamtliche einladen:</strong> Lade sie direkt',
    );
    expect(html).toContain('Dein Caluno-Team');
  });

  it('escapes the organization and recipient names', async () => {
    const { html } = await organizationCreatedTemplate(
      {
        ...baseData,
        organizationName: '<i>Evil</i>',
        recipientFirstName: '<b>Sam</b>',
      },
      createEmailTemplateFixture('de'),
    );

    expect(html).not.toContain('<i>Evil</i>');
    expect(html).not.toContain('<b>Sam</b>');
    expect(html).toContain('&lt;i&gt;Evil&lt;/i&gt; öffnen');
  });

  it('links the guide and support address', async () => {
    const { html } = await organizationCreatedTemplate(
      baseData,
      createEmailTemplateFixture('de'),
    );

    expect(html).toContain('href="https://www.caluno.org/guide"');
    expect(html).toContain('>caluno.org/guide</a>');
    expect(html).toContain('href="mailto:support@caluno.org"');
  });

  it('links to the organization admin page', async () => {
    const { html } = await organizationCreatedTemplate(
      baseData,
      createEmailTemplateFixture('en'),
    );

    expect(html).toContain('/admin/unit-1');
    expect(html).toContain('Welcome to Caluno');
  });
});
