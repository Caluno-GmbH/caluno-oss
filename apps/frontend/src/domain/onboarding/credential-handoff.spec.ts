import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import {
  clearPendingSignup,
  clearReadyToCreate,
  clearStep3Mode,
  isReadyToCreate,
  markReadyToCreate,
  markStep3Done,
  readPendingSignup,
  readReturnedSignupDetails,
  readStep3Mode,
  returnSignupDetails,
  storePendingSignup,
} from './credential-handoff';

// Bun's test runner has no native sessionStorage global; provide a lightweight
// Map-backed stub so the implementation can read/write without any mocking in
// individual tests (the brief contract: "use sessionStorage directly").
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

const creds = {
  email: 'a@b.com',
  password: 'pass1234',
  firstname: 'A',
  lastname: 'B',
};

describe('pending signup', () => {
  afterEach(() => clearPendingSignup());

  it('returns null when nothing stored', () => {
    expect(readPendingSignup()).toBeNull();
  });
  it('round-trips stored credentials', () => {
    storePendingSignup(creds);
    expect(readPendingSignup()).toEqual(creds);
  });
  it('clear removes the entry', () => {
    storePendingSignup(creds);
    clearPendingSignup();
    expect(readPendingSignup()).toBeNull();
  });
  it('never writes credentials to sessionStorage', () => {
    storePendingSignup(creds);
    expect(store.size).toBe(0);
  });
});

describe('step3 mode', () => {
  afterEach(() => clearStep3Mode());

  it('returns null when nothing stored', () => {
    expect(readStep3Mode()).toBeNull();
  });
  it('round-trips signup mode', () => {
    markStep3Done('signup');
    expect(readStep3Mode()).toBe('signup');
  });
  it('round-trips login mode', () => {
    markStep3Done('login');
    expect(readStep3Mode()).toBe('login');
  });
  it('clear removes the entry', () => {
    markStep3Done('signup');
    clearStep3Mode();
    expect(readStep3Mode()).toBeNull();
  });
});

describe('ready to create', () => {
  afterEach(() => clearReadyToCreate());

  it('is false when nothing stored', () => {
    expect(isReadyToCreate()).toBe(false);
  });
  it('is true after marking', () => {
    markReadyToCreate();
    expect(isReadyToCreate()).toBe(true);
  });
  it('clear resets it', () => {
    markReadyToCreate();
    clearReadyToCreate();
    expect(isReadyToCreate()).toBe(false);
  });
});

describe('returned signup details', () => {
  it('keeps everything but the password when sent back to step 3', () => {
    storePendingSignup(creds);
    returnSignupDetails();
    expect(readPendingSignup()).toBeNull();
    expect(readReturnedSignupDetails()).toEqual({
      email: 'a@b.com',
      firstname: 'A',
      lastname: 'B',
    });
  });
  it('are cleared once step 3 is submitted again', () => {
    storePendingSignup(creds);
    returnSignupDetails();
    storePendingSignup(creds);
    expect(readReturnedSignupDetails()).toBeNull();
    clearPendingSignup();
  });
});
