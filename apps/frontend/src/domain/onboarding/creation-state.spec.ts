import { beforeEach, describe, expect, it } from 'bun:test';
import {
  clearCreationState,
  readCreated,
  readPendingOrg,
  writeCreated,
  writePendingOrg,
} from './creation-state';

let store: Map<string, string>;
beforeEach(() => {
  store = new Map();
  Object.defineProperty(globalThis, 'sessionStorage', {
    value: {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => {
        store.set(key, value);
      },
      removeItem: (key: string) => {
        store.delete(key);
      },
    },
    configurable: true,
    writable: true,
  });
});

describe('created record', () => {
  it('is returned only for the user who created it', () => {
    writeCreated({
      userId: 'u1',
      rootId: 'r1',
      shiftId: null,
      instanceId: null,
    });
    expect(readCreated('u1')).toEqual({
      userId: 'u1',
      rootId: 'r1',
      shiftId: null,
      instanceId: null,
    });
    expect(readCreated('u2')).toBeNull();
  });

  it('round-trips a string instanceId', () => {
    writeCreated({
      userId: 'u1',
      rootId: 'r1',
      shiftId: 's1',
      instanceId: 'i1',
    });
    expect(readCreated('u1')).toEqual({
      userId: 'u1',
      rootId: 'r1',
      shiftId: 's1',
      instanceId: 'i1',
    });
  });
});

describe('pending org', () => {
  it('is returned only for the user who created it', () => {
    writePendingOrg({ userId: 'u1', orgId: 'o1', rootId: 'r1' });
    expect(readPendingOrg('u1')?.rootId).toBe('r1');
    expect(readPendingOrg('u2')).toBeNull();
  });
  it('ignores corrupt entries', () => {
    store.set('caluno.onboarding.pending-org', '{not json');
    expect(readPendingOrg('u1')).toBeNull();
  });
});

describe('clearCreationState', () => {
  it('removes both records', () => {
    writeCreated({
      userId: 'u1',
      rootId: 'r1',
      shiftId: 's1',
      instanceId: null,
    });
    writePendingOrg({ userId: 'u1', orgId: 'o1', rootId: 'r1' });
    clearCreationState();
    expect(readCreated('u1')).toBeNull();
    expect(readPendingOrg('u1')).toBeNull();
  });
});
