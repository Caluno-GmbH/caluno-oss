import { describe, expect, it } from 'bun:test';
import {
  hasDirtyFields,
  idsChanged,
  shouldConfirmClose,
} from './form-sheet-close';

describe('shouldConfirmClose', () => {
  it('asks before closing a sheet with unsaved input', () => {
    expect(
      shouldConfirmClose({ nextOpen: false, dirty: true, pending: false }),
    ).toBe(true);
  });

  it('closes an untouched sheet straight away', () => {
    expect(
      shouldConfirmClose({ nextOpen: false, dirty: false, pending: false }),
    ).toBe(false);
  });

  it('does not ask while saving', () => {
    expect(
      shouldConfirmClose({ nextOpen: false, dirty: true, pending: true }),
    ).toBe(false);
  });

  it('never asks when opening', () => {
    expect(
      shouldConfirmClose({ nextOpen: true, dirty: true, pending: false }),
    ).toBe(false);
  });
});

describe('hasDirtyFields', () => {
  it('is false for no marked fields', () => {
    expect(hasDirtyFields({})).toBe(false);
    expect(hasDirtyFields({ tags: [false, false] })).toBe(false);
  });

  it('finds a marked field at any depth', () => {
    expect(hasDirtyFields({ title: true })).toBe(true);
    expect(hasDirtyFields({ address: { street: true } })).toBe(true);
    expect(hasDirtyFields({ memberIds: [false, true] })).toBe(true);
  });
});

describe('idsChanged', () => {
  it('is false for the same ids in any order', () => {
    expect(idsChanged([], [])).toBe(false);
    expect(idsChanged(['a', 'b'], ['b', 'a'])).toBe(false);
  });

  it('is true when an id was added or removed', () => {
    expect(idsChanged([], ['a'])).toBe(true);
    expect(idsChanged(['a', 'b'], ['a'])).toBe(true);
    expect(idsChanged(['a'], ['b'])).toBe(true);
  });
});
