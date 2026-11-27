import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { GqlContextType, GqlExecutionContext } from '@nestjs/graphql';
import type { GraphQLResolveInfo } from 'graphql';
import { ForbiddenGraphQLError } from '../../graphql/errors';
import { TermsService } from '../services/terms.service';
import { ALLOW_UNACCEPTED_TERMS_KEY } from './allow-unaccepted-terms.decorator';

/**
 * Request scoped: one instance per request, so `mustAcceptOnce` reads the
 * ledger at most once per request.
 */
@Injectable()
export class TermsAcceptedGuard implements CanActivate {
  private mustAcceptOnce?: Promise<boolean>;

  constructor(
    private readonly reflector: Reflector,
    private readonly termsService: TermsService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    // Guards also run on every field resolver (`fieldResolverEnhancers`).
    // The root field already decided for the whole operation, and an async
    // check per field splits DataLoader batches into one key each.
    if (this.isNestedGraphqlField(context)) {
      return true;
    }

    const allowed = this.reflector.getAllAndOverride<boolean>(
      ALLOW_UNACCEPTED_TERMS_KEY,
      [context.getHandler(), context.getClass()],
    );
    if (allowed) {
      return true;
    }

    const { user, isHttp } = this.resolveRequestContext(context);
    if (!user) {
      return true;
    }

    const acceptedVersion =
      (user as { termsVersion?: string | null }).termsVersion ?? null;
    this.mustAcceptOnce ??= this.termsService.mustAccept(acceptedVersion);
    if (await this.mustAcceptOnce) {
      const message =
        'You must accept the updated terms and conditions before continuing';
      if (isHttp) {
        throw new ForbiddenException(message);
      }
      throw new ForbiddenGraphQLError(message);
    }

    return true;
  }

  private isNestedGraphqlField(context: ExecutionContext): boolean {
    if (context.getType<GqlContextType>() !== 'graphql') return false;
    const info =
      GqlExecutionContext.create(context).getInfo<GraphQLResolveInfo>();
    const { parentType, schema } = info ?? {};
    if (!parentType || !schema) return false;
    return (
      parentType !== schema.getQueryType() &&
      parentType !== schema.getMutationType() &&
      parentType !== schema.getSubscriptionType()
    );
  }

  private resolveRequestContext(context: ExecutionContext): {
    user?: { id: string; termsVersion?: string | null };
    isHttp: boolean;
  } {
    const type = context.getType<GqlContextType>();
    if (type === 'http') {
      return { user: context.switchToHttp().getRequest().user, isHttp: true };
    }
    if (type === 'graphql') {
      const gqlContext = GqlExecutionContext.create(context).getContext();
      return { user: gqlContext.req?.user, isHttp: false };
    }
    // Unknown execution context (e.g. rpc/ws): do not assume GraphQL.
    return { user: undefined, isHttp: false };
  }
}
