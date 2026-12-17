import { createEmailTemplateFixture } from '../../../../../test/helpers/email-template-fixture';
import { renderEmail } from './layout';
import { supportEmailAddress } from './theme';

describe('supportEmailAddress', () => {
  const original = process.env.SUPPORT_EMAIL;
  afterEach(() => {
    if (original === undefined) delete process.env.SUPPORT_EMAIL;
    else process.env.SUPPORT_EMAIL = original;
  });

  it('defaults to support@caluno.org', () => {
    delete process.env.SUPPORT_EMAIL;
    expect(supportEmailAddress()).toBe('support@caluno.org');
  });

  it('uses SUPPORT_EMAIL in the email footer when set', async () => {
    process.env.SUPPORT_EMAIL = 'help@example.org';
    const { html } = await renderEmail({
      templateName: 'test',
      subject: 'Subject',
      previewText: 'Preview',
      body: '',
      t: createEmailTemplateFixture().t,
    });
    expect(html).toContain('mailto:help@example.org');
    expect(html).not.toContain('support@caluno.org');
  });

  it('renders the support footer in the recipient locale', async () => {
    delete process.env.SUPPORT_EMAIL;
    const { html } = await renderEmail({
      templateName: 'test',
      subject: 'Betreff',
      previewText: 'Vorschau',
      body: '',
      t: createEmailTemplateFixture('de').t,
    });
    expect(html).toContain('Brauchst du Hilfe? Schreib uns an');
    expect(html).not.toContain('Need a hand?');
  });
});
