import { beforeEach, describe, expect, it, mock } from 'bun:test';
import type { ExecutionContext } from '@nestjs/common';
import { ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { GraphQLObjectType, GraphQLSchema, GraphQLString } from 'graphql';
import type { TermsService } from '../services/terms.service';
import { TermsAcceptedGuard } from './terms-accepted.guard';

const Contract = new GraphQLObjectType({
  name: 'Contract',
  fields: { id: { type: GraphQLString } },
});
const Query = new GraphQLObjectType({
  name: 'Query',
  fields: { contract: { type: Contract } },
});
const schema = new GraphQLSchema({ query: Query });

const user = { id: 'user-1', termsVersion: '1.0' };

function graphqlContext(parentType: GraphQLObjectType): ExecutionContext {
  const args = [{}, {}, { req: { user } }, { parentType, schema }];
  return {
    getType: () => 'graphql',
    getHandler: () => () => undefined,
    getClass: () => class {},
    getArgs: () => args,
    getArgByIndex: (index: number) => args[index],
    switchToHttp: () => {
      throw new Error('not http');
    },
  } as unknown as ExecutionContext;
}

function httpContext(): ExecutionContext {
  return {
    getType: () => 'http',
    getHandler: () => () => undefined,
    getClass: () => class {},
    switchToHttp: () => ({ getRequest: () => ({ user }) }),
  } as unknown as ExecutionContext;
}

describe('TermsAcceptedGuard', () => {
  let mustAccept: ReturnType<typeof mock>;
  let guard: TermsAcceptedGuard;

  beforeEach(() => {
    mustAccept = mock(async () => true);
    guard = new TermsAcceptedGuard(new Reflector(), {
      mustAccept,
    } as unknown as TermsService);
  });

  it('rejects a root field when the user must accept new terms', async () => {
    await expect(guard.canActivate(graphqlContext(Query))).rejects.toThrow(
      'You must accept the updated terms',
    );
  });

  it('does not check nested fields: the root field already did', async () => {
    expect(await guard.canActivate(graphqlContext(Contract))).toBe(true);
    expect(mustAccept).not.toHaveBeenCalled();
  });

  it('reads the ledger once per guard instance (Nest makes one per request)', async () => {
    mustAccept.mockImplementation(async () => false);
    await guard.canActivate(graphqlContext(Query));
    await guard.canActivate(graphqlContext(Query));
    expect(mustAccept).toHaveBeenCalledTimes(1);
  });

  it('still guards REST routes', async () => {
    await expect(guard.canActivate(httpContext())).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });
});
