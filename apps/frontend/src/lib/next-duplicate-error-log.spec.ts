import { describe, expect, it } from 'bun:test';
import {
  createDuplicateErrorFilter,
  markRequestErrorLogged,
} from './next-duplicate-error-log';

describe('createDuplicateErrorFilter', () => {
  it('drops console.error calls carrying an error we already logged', () => {
    const calls: unknown[][] = [];
    const filtered = createDuplicateErrorFilter((...a) => calls.push(a));
    const err = new Error('boom');
    markRequestErrorLogged(err);

    filtered('⨯', err);

    expect(calls).toEqual([]);
  });

  it('passes through unmarked errors and unrelated output', () => {
    const calls: unknown[][] = [];
    const filtered = createDuplicateErrorFilter((...a) => calls.push(a));
    const other = new Error('other');

    filtered('⨯', other);
    filtered('plain message');

    expect(calls).toEqual([['⨯', other], ['plain message']]);
  });

  it('downgrades incoming-socket client disconnects to the info sink', () => {
    const errors: unknown[][] = [];
    const infos: unknown[][] = [];
    const filtered = createDuplicateErrorFilter(
      (...a) => errors.push(a),
      (...a) => infos.push(a),
    );
    const err = Object.assign(new Error('aborted'), {
      code: 'ECONNRESET',
      stack:
        'Error: aborted\n    at abortIncoming (node:internal/http/server:943:17)',
    });

    filtered('⨯', err);

    expect(errors).toEqual([]);
    expect(infos).toEqual([['⨯', err]]);
  });

  it('keeps outgoing ECONNRESET errors at error level', () => {
    const errors: unknown[][] = [];
    const infos: unknown[][] = [];
    const filtered = createDuplicateErrorFilter(
      (...a) => errors.push(a),
      (...a) => infos.push(a),
    );
    const err = Object.assign(new Error('read ECONNRESET'), {
      code: 'ECONNRESET',
    });

    filtered('⨯', err);

    expect(infos).toEqual([]);
    expect(errors).toEqual([['⨯', err]]);
  });

  it('ignores primitives when marking', () => {
    expect(() => markRequestErrorLogged('str')).not.toThrow();
  });
});
