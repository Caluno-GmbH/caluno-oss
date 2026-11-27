import { describe, expect, it } from 'bun:test';
import { shiftTitle } from './shift-title';

const base = { organizationUnit: { name: 'Playground' } };

describe('shiftTitle', () => {
  it('returns the title of the shift the entry belongs to', () => {
    expect(
      shiftTitle({
        ...base,
        shiftInstance: { master: { title: 'Sonntagsdienst' } },
      }),
    ).toBe('Sonntagsdienst');
  });

  it('returns null for an entry without a shift, never the org unit name', () => {
    expect(shiftTitle({ ...base, shiftInstance: null })).toBeNull();
    expect(shiftTitle({ ...base, shiftInstance: undefined })).toBeNull();
  });

  it('returns null when the shift instance has no master', () => {
    expect(shiftTitle({ ...base, shiftInstance: { master: null } })).toBeNull();
  });

  it('returns null for a blank title', () => {
    expect(
      shiftTitle({ ...base, shiftInstance: { master: { title: '  ' } } }),
    ).toBeNull();
  });
});
