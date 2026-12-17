import { describe, expect, it } from 'bun:test';
import { destination, pickOnboardingInstanceId } from './landing';

describe('pickOnboardingInstanceId', () => {
  it('returns the first instance id', () => {
    expect(pickOnboardingInstanceId([{ id: 'i1' }, { id: 'i2' }])).toBe('i1');
  });
  it('returns null for an empty list', () => {
    expect(pickOnboardingInstanceId([])).toBeNull();
  });
});

describe('destination', () => {
  it('routes to the instance when shift and instance exist', () => {
    expect(destination('root1', 'shift1', 'inst1')).toBe(
      '/admin/root1/shifts/shift1/instances/inst1',
    );
  });
  it('falls back to the shift page when there is no instance', () => {
    expect(destination('root1', 'shift1', null)).toBe(
      '/admin/root1/shifts/shift1',
    );
  });
  it('falls back to the dashboard when there is no shift', () => {
    expect(destination('root1', null, null)).toBe('/admin/root1');
  });
});
