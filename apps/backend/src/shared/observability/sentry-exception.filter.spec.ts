import {
  BadRequestException,
  InternalServerErrorException,
  Logger,
} from '@nestjs/common';
import * as Sentry from '@sentry/nestjs';
import {
  ForbiddenGraphQLError,
  NotFoundGraphQLError,
} from '../../graphql/errors';
import { SentryExceptionFilter } from './sentry-exception.filter';

describe('SentryExceptionFilter', () => {
  const makeHost = (type: 'graphql' | 'http') =>
    ({
      getType: () => type,
      getClass: () => Object,
      getHandler: () => () => undefined,
      getArgs: () => [{}, {}, {}, { fieldName: 'publicOrganizationUnit' }],
      getArgByIndex: (i: number) =>
        [{}, {}, {}, { fieldName: 'publicOrganizationUnit' }][i],
    }) as never;

  it('rethrows expected domain GraphQL errors without reporting', () => {
    const filter = new SentryExceptionFilter();
    const report = jest.spyOn(
      Object.getPrototypeOf(Object.getPrototypeOf(filter)),
      'catch',
    );
    const error = new ForbiddenGraphQLError('nope');
    expect(() => filter.catch(error, makeHost('graphql'))).toThrow(error);
    expect(report).not.toHaveBeenCalled();
    report.mockRestore();
  });

  it('maps a malformed-uuid DB error to NOT_FOUND without reporting', () => {
    const filter = new SentryExceptionFilter();
    const report = jest.spyOn(
      Object.getPrototypeOf(Object.getPrototypeOf(filter)),
      'catch',
    );
    const pgError = Object.assign(
      new Error('invalid input syntax for type uuid: "abc"'),
      { code: '22P02' },
    );
    const wrapped = Object.assign(
      new Error('Failed query', { cause: pgError }),
      {
        query: 'select "id" from "organization_units" where "id" = $1 limit $2',
      },
    );
    const warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation();
    expect(() => filter.catch(wrapped, makeHost('graphql'))).toThrow(
      NotFoundGraphQLError,
    );
    expect(warn).toHaveBeenCalledTimes(1);
    const [ctx, message] = warn.mock.calls[0] ?? [];
    expect(String(message)).toContain('publicOrganizationUnit');
    expect(ctx).toEqual({
      query: expect.stringContaining('"organization_units"'),
    });
    expect(JSON.stringify(warn.mock.calls[0])).not.toContain('abc');
    warn.mockRestore();
    expect(report).not.toHaveBeenCalled();
    report.mockRestore();
  });

  it('does not map other 22P02 errors (e.g. enum casts)', () => {
    const filter = new SentryExceptionFilter();
    const report = jest
      .spyOn(Object.getPrototypeOf(Object.getPrototypeOf(filter)), 'catch')
      .mockImplementation(() => undefined);
    const pgError = Object.assign(
      new Error('invalid input value for enum shift_status: "x"'),
      { code: '22P02' },
    );
    filter.catch(
      new Error('Failed query', { cause: pgError }),
      makeHost('http'),
    );
    expect(report).toHaveBeenCalled();
    report.mockRestore();
  });

  it('defers unexpected errors to SentryGlobalFilter', () => {
    const filter = new SentryExceptionFilter();
    const report = jest
      .spyOn(Object.getPrototypeOf(Object.getPrototypeOf(filter)), 'catch')
      .mockImplementation(() => undefined);
    const error = new Error('boom');
    filter.catch(error, makeHost('graphql'));
    expect(report).toHaveBeenCalledWith(error, expect.anything());
    report.mockRestore();
  });

  it('defers unexpected errors to SentryGlobalFilter in http context', () => {
    const filter = new SentryExceptionFilter();
    const report = jest
      .spyOn(Object.getPrototypeOf(Object.getPrototypeOf(filter)), 'catch')
      .mockImplementation(() => undefined);
    const error = new Error('boom');
    filter.catch(error, makeHost('http'));
    expect(report).toHaveBeenCalledWith(error, expect.anything());
    report.mockRestore();
  });

  it('reports an HTTP exception with a 5xx status', () => {
    const filter = new SentryExceptionFilter();
    const base = jest
      .spyOn(Object.getPrototypeOf(Object.getPrototypeOf(filter)), 'catch')
      .mockImplementation(() => undefined);
    const capture = jest
      .spyOn(Sentry, 'captureException')
      .mockImplementation(() => 'event-id');
    const error = new InternalServerErrorException('PDF could not be fetched');
    filter.catch(error, makeHost('http'));
    expect(capture).toHaveBeenCalledWith(error);
    expect(base).toHaveBeenCalledWith(error, expect.anything());
    capture.mockRestore();
    base.mockRestore();
  });

  it('keeps an HTTP exception with a 4xx status out of Sentry', () => {
    const filter = new SentryExceptionFilter();
    const base = jest
      .spyOn(Object.getPrototypeOf(Object.getPrototypeOf(filter)), 'catch')
      .mockImplementation(() => undefined);
    const capture = jest
      .spyOn(Sentry, 'captureException')
      .mockImplementation(() => 'event-id');
    filter.catch(new BadRequestException('nope'), makeHost('http'));
    expect(capture).not.toHaveBeenCalled();
    capture.mockRestore();
    base.mockRestore();
  });

  it('logs a graphql postgres failure once, with the real error, and reports it', () => {
    const filter = new SentryExceptionFilter();
    const base = jest
      .spyOn(Object.getPrototypeOf(Object.getPrototypeOf(filter)), 'catch')
      .mockImplementation(() => undefined);
    const capture = jest
      .spyOn(Sentry, 'captureException')
      .mockImplementation(() => 'event-id');
    const error = jest.spyOn(Logger.prototype, 'error').mockImplementation();
    const wrapped = new Error('Failed query', {
      cause: Object.assign(new Error('duplicate key'), { code: '23505' }),
    });
    expect(() => filter.catch(wrapped, makeHost('graphql'))).toThrow(wrapped);
    expect(error).toHaveBeenCalledTimes(1);
    expect(error).toHaveBeenCalledWith(wrapped);
    expect(capture).toHaveBeenCalledWith(wrapped, expect.anything());
    expect(base).not.toHaveBeenCalled();
    error.mockRestore();
    capture.mockRestore();
    base.mockRestore();
  });
});
