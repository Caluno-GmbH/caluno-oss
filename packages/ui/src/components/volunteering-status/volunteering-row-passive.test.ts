import { describe, expect, it } from 'bun:test';
import { resolveRowActions } from './volunteering-row-passive';

describe('resolveRowActions', () => {
  it('keeps an explicit Remind action on an invited row during the shift', () => {
    const result = resolveRowActions({
      phase: 'during',
      state: 'invited',
      actionsOverride: ['Remind'],
      defaultActions: [],
    });

    expect(result.actions).toEqual(['Remind']);
    expect(result.passive).toBe(false);
  });

  it('keeps an explicit empty override instead of falling back to defaults', () => {
    const result = resolveRowActions({
      phase: 'during',
      state: 'invited',
      actionsOverride: [],
      defaultActions: ['Remind'],
    });

    expect(result.actions).toEqual([]);
  });

  it('stays passive without an override during the shift', () => {
    const result = resolveRowActions({
      phase: 'during',
      state: 'requested',
      actionsOverride: undefined,
      defaultActions: ['Approve'],
    });

    expect(result.actions).toEqual([]);
    expect(result.passive).toBe(true);
  });

  it('uses default actions outside the during phase', () => {
    const result = resolveRowActions({
      phase: 'before',
      state: 'requested',
      actionsOverride: undefined,
      defaultActions: ['Approve'],
    });

    expect(result.actions).toEqual(['Approve']);
    expect(result.passive).toBe(false);
  });
});
