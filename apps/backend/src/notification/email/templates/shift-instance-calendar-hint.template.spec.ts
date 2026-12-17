import { describe, expect, it } from 'bun:test';
import { createEmailTemplateFixture } from '../../../../test/helpers/email-template-fixture';
import { shiftInstanceJoinApprovedTemplate } from './shift-instance-join-approved.template';
import { shiftInstanceWaitlistPromotedTemplate } from './shift-instance-waitlist-promoted.template';

const data = {
  organizationUnitName: 'Altonaer Lesepaten',
  shiftId: 'shift-1',
  shiftTitle: 'Lesen im Park',
  shiftLocation: 'Altonaer Volkspark',
  recipientFirstName: 'Sam',
  startsAt: new Date('2026-12-14T13:00:00Z'),
  endsAt: new Date('2026-12-14T15:00:00Z'),
  instanceId: 'instance-1',
};

const templates = {
  shiftInstanceJoinApprovedTemplate,
  shiftInstanceWaitlistPromotedTemplate,
};

for (const [name, template] of Object.entries(templates)) {
  describe(`${name} calendar hint`, () => {
    it('points at the attached calendar file', async () => {
      const { html } = await template(data, createEmailTemplateFixture('de'));
      expect(html).toContain('Einsatz für deinen Kalender');
      expect(html).toContain(
        'Im Anhang findest du den Einsatz als Kalenderdatei',
      );
    });

    it('has the hint in English too', async () => {
      const { html } = await template(data, createEmailTemplateFixture('en'));
      expect(html).toContain('Add it to your calendar');
    });
  });
}
