import { describe, expect, it } from 'bun:test';
import { getStaffingState } from '../staffing';
import { getRecurrencePattern, getStaffingLabel } from '../week-card-labels';

describe('getRecurrencePattern', () => {
  it('names the presets', () => {
    expect(getRecurrencePattern('FREQ=DAILY')).toEqual({
      kind: 'preset',
      preset: 'daily',
    });
    expect(getRecurrencePattern('FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR')).toEqual({
      kind: 'preset',
      preset: 'workingDays',
    });
    expect(getRecurrencePattern('FREQ=WEEKLY;BYDAY=SU,SA')).toEqual({
      kind: 'preset',
      preset: 'weekend',
    });
  });

  it('lists custom days in week order', () => {
    expect(getRecurrencePattern('FREQ=WEEKLY;BYDAY=WE,MO')).toEqual({
      kind: 'days',
      days: ['MONDAY', 'WEDNESDAY'],
    });
  });

  it('falls back for other frequencies and missing rules', () => {
    expect(getRecurrencePattern('FREQ=MONTHLY;BYDAY=MO')).toEqual({
      kind: 'other',
    });
    expect(getRecurrencePattern(null)).toEqual({ kind: 'other' });
  });

  it('does not describe every-other-week rules as weekly', () => {
    expect(getRecurrencePattern('FREQ=WEEKLY;INTERVAL=2;BYDAY=TH')).toEqual({
      kind: 'other',
    });
    expect(getRecurrencePattern('FREQ=WEEKLY;INTERVAL=1;BYDAY=TH')).toEqual({
      kind: 'days',
      days: ['THURSDAY'],
    });
  });
});

describe('getStaffingLabel', () => {
  const label = (count: number, min: number | null, max: number | null) =>
    getStaffingLabel(count, min, max, getStaffingState(count, min, max));

  it('says nobody accepted yet at zero', () => {
    expect(label(0, 2, 5)).toEqual({ key: 'none' });
    expect(label(0, null, null)).toEqual({ key: 'none' });
  });

  it('explains the warning below the minimum', () => {
    expect(label(1, 3, 5)).toEqual({ key: 'belowMin', count: 1, min: 3 });
  });

  it('counts filled spots against the maximum', () => {
    expect(label(3, 2, 5)).toEqual({ key: 'ofMax', count: 3, max: 5 });
    expect(label(5, 2, 5)).toEqual({ key: 'ofMax', count: 5, max: 5 });
  });

  it('counts acceptances without a maximum', () => {
    expect(label(4, null, null)).toEqual({ key: 'noMax', count: 4 });
  });
});
