import {
  type ArgumentsHost,
  Catch,
  HttpException,
  Logger,
} from '@nestjs/common';
import { GqlExecutionContext } from '@nestjs/graphql';
import { isExpectedGraphqlCode } from '@repo/observability';
import * as Sentry from '@sentry/nestjs';
import { SentryGlobalFilter } from '@sentry/nestjs/setup';
import { GraphQLError, type GraphQLResolveInfo } from 'graphql';
import {
  getDbQuerySnippet,
  isInvalidUuidDbError,
  NotFoundGraphQLError,
} from '../../graphql/errors';
import { getPgCauseInfo } from '../../utils/pg-error.util';

const QUERY_SNIPPET_LENGTH = 100;

/**
 * Reports unexpected exceptions to Sentry (HTTP + GraphQL contexts, via
 * SentryGlobalFilter) while keeping expected domain errors
 * (ForbiddenGraphQLError etc.) out of Sentry.
 *
 * A malformed uuid reaching a uuid column (Postgres 22P02, e.g. a mistyped
 * public URL) is user input, not a server fault: it is answered as NOT_FOUND
 * for every resolver and never reported.
 *
 * SentryGlobalFilter treats every HttpException as expected, a 500 included,
 * so a REST route failing on the server would never reach Sentry. Those with a
 * 5xx status are reported here; a 4xx stays out.
 */
@Catch()
export class SentryExceptionFilter extends SentryGlobalFilter {
  private readonly logger = new Logger(SentryExceptionFilter.name);
  // Same context the parent's log line carries, so existing Loki queries match.
  private readonly exceptionsLogger = new Logger('ExceptionsHandler');

  catch(exception: unknown, host: ArgumentsHost): void {
    if (
      host.getType<string>() === 'graphql' &&
      isInvalidUuidDbError(exception)
    ) {
      // Never log the offending value (arbitrary user input); the SQL text
      // carries only placeholders and tells which table/column was hit.
      const field = GqlExecutionContext.create(host as never).getInfo<
        GraphQLResolveInfo | undefined
      >()?.fieldName;
      const query = getDbQuerySnippet(exception);
      const querySnippet = `${query.slice(0, QUERY_SNIPPET_LENGTH)}…`;
      this.logger.warn(
        { query },
        `Malformed uuid argument, answered as NOT_FOUND (field: ${field ?? 'unknown'}, query: ${querySnippet ?? 'unknown'})`,
      );
      throw new NotFoundGraphQLError('Resource not found');
    }
    if (
      exception instanceof GraphQLError &&
      isExpectedGraphqlCode(exception.extensions?.code)
    ) {
      throw exception;
    }
    if (
      host.getType<string>() === 'graphql' &&
      exception instanceof Error &&
      !(exception instanceof HttpException) &&
      getPgCauseInfo(exception)
    ) {
      // SentryGlobalFilter logs GraphQL errors as (message, stack) strings,
      // which drops the Drizzle `cause`. Log the real Error instead so the
      // pino `err` serializer adds the postgres reason as `err.pg` to this
      // one log line, then report and rethrow exactly like the parent does.
      this.exceptionsLogger.error(exception);
      Sentry.captureException(exception, {
        mechanism: {
          handled: false,
          type: 'auto.graphql.nestjs.global_filter',
        },
      });
      throw exception;
    }
    if (exception instanceof HttpException && exception.getStatus() >= 500) {
      Sentry.captureException(exception);
    }
    super.catch(exception, host);
  }
}
