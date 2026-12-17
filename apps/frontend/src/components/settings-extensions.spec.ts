import { describe, expect, it } from 'bun:test';
import { saveDirtyExtensions } from './settings-extensions';

describe('saveDirtyExtensions', () => {
  it('saves only dirty sections, in order', async () => {
    const calls: string[] = [];
    const section = (name: string, dirty: boolean) => ({
      dirty,
      save: async () => {
        calls.push(name);
      },
    });
    await saveDirtyExtensions([
      section('a', true),
      section('b', false),
      section('c', true),
    ]);
    expect(calls).toEqual(['a', 'c']);
  });

  it('rejects with the first failure so the form shows an error', async () => {
    await expect(
      saveDirtyExtensions([
        { dirty: true, save: () => Promise.reject(new Error('nope')) },
      ]),
    ).rejects.toThrow('nope');
  });
});
