import { describe, expect, it } from 'bun:test';
import { createEmailTemplateFixture } from '../../../../test/helpers/email-template-fixture';
import type { ShiftInstanceSeatOfferKind } from '../../payloads/shift-instance-seat-offer.payload';
import { shiftInstanceSeatOfferTemplate } from './shift-instance-seat-offer.template';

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

const subjects: Record<ShiftInstanceSeatOfferKind, [string, string]> = {
  offered: [
    'Platz zu übernehmen: Lesen im Park',
    'Place to take over: Lesen im Park',
  ],
  takenOver: [
    'Dein Platz ist übernommen: Lesen im Park',
    'Your place has been taken over: Lesen im Park',
  ],
  tookOver: [
    'Du übernimmst einen Platz: Lesen im Park',
    'You took over a place: Lesen im Park',
  ],
  expired: [
    'Du bist weiter eingeplant: Lesen im Park',
    "You're still planned in: Lesen im Park",
  ],
};

for (const [kind, [de, en]] of Object.entries(subjects)) {
  describe(`shiftInstanceSeatOfferTemplate ${kind}`, () => {
    it('renders German and English without leftover placeholders', async () => {
      const seatKind = kind as ShiftInstanceSeatOfferKind;
      const german = await shiftInstanceSeatOfferTemplate(
        { ...data, kind: seatKind },
        createEmailTemplateFixture('de'),
      );
      const english = await shiftInstanceSeatOfferTemplate(
        { ...data, kind: seatKind },
        createEmailTemplateFixture('en'),
      );
      expect(german.subject).toBe(de);
      expect(english.subject).toBe(en);
      expect(german.html).toContain('Hallo Sam');
      expect(german.html).toContain('/shifts/shift-1');
      expect(german.html).not.toMatch(/\{[a-zA-Z]+\}/);
      expect(english.html).not.toMatch(/\{[a-zA-Z]+\}/);
    });
  });
}
