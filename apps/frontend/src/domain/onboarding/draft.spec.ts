import { describe, expect, it } from 'bun:test';
import type { OnboardingDraft } from './draft';
import { parseDraft, parseVolunteerCount, serializeDraft } from './draft';

describe('parseDraft', () => {
  it('returns empty draft for null', () => {
    expect(parseDraft(null)).toEqual({});
  });
  it('returns empty draft for invalid JSON', () => {
    expect(parseDraft('{not json')).toEqual({});
  });
  it('round-trips an organisation draft', () => {
    const d: OnboardingDraft = {
      organisation: { name: 'Altonaer Lesepaten', volunteerCount: '15' },
    };
    expect(parseDraft(serializeDraft(d))).toEqual(d);
  });
  it('round-trips a full ShiftDraft', () => {
    const d: OnboardingDraft = {
      organisation: { name: 'Test Org' },
      shift: {
        name: 'Leseförderung',
        startsAt: '2027-01-15T10:00:00.000Z',
        endsAt: '2027-01-15T12:00:00.000Z',
        location: 'Stadtbibliothek',
        instructions: 'Vorlesen',
        openShift: true,
        maxVolunteers: 10,
      },
    };
    expect(parseDraft(serializeDraft(d))).toEqual(d);
  });
  it('round-trips a minimal ShiftDraft', () => {
    const d: OnboardingDraft = {
      shift: {
        name: 'Leseförderung',
        startsAt: '2027-01-15T10:00:00.000Z',
        endsAt: '2027-01-15T12:00:00.000Z',
      },
    };
    expect(parseDraft(serializeDraft(d))).toEqual(d);
  });
});

describe('parseVolunteerCount', () => {
  it('accepts whole numbers from 1 up to the maximum', () => {
    expect(parseVolunteerCount('15')).toBe(15);
    expect(parseVolunteerCount(' 7 ')).toBe(7);
    expect(parseVolunteerCount('1000000')).toBe(1_000_000);
  });
  it('rejects empty, zero, decimals, text and values above the maximum', () => {
    for (const value of [
      undefined,
      '',
      '0',
      '1.5',
      '-3',
      'ten',
      '10-20',
      '1000001',
    ]) {
      expect(parseVolunteerCount(value)).toBeNull();
    }
  });
});
