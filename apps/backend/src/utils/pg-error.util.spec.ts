import { getPgCauseInfo } from './pg-error.util';

describe('getPgCauseInfo', () => {
  it('returns structural fields of a wrapped postgres error, without row values', () => {
    const pgError = Object.assign(new Error('duplicate key'), {
      code: '23505',
      constraint: 'uq_x',
      table: 'membership_requests',
      detail: 'Key (user_id)=(secret-user) already exists.',
    });
    const info = getPgCauseInfo(new Error('Failed query', { cause: pgError }));
    expect(info).toEqual({
      code: '23505',
      constraint: 'uq_x',
      table: 'membership_requests',
    });
    expect(JSON.stringify(info)).not.toContain('secret-user');
  });

  it('returns undefined for errors without a postgres cause', () => {
    expect(getPgCauseInfo(new Error('boom'))).toBeUndefined();
    expect(
      getPgCauseInfo(new Error('x', { cause: new Error('no code') })),
    ).toBeUndefined();
    expect(getPgCauseInfo('string')).toBeUndefined();
  });
});
