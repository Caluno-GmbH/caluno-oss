import { Parent, ResolveField, Resolver } from '@nestjs/graphql';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
import { CheckInReadiness } from '../time-tracking/models/check-in-readiness.model';
import { AgreementStatusRegistry } from './agreement-status.registry';
import { CheckInAgreement } from './check-in-agreement.model';

@Resolver(() => CheckInReadiness)
export class CheckInReadinessAgreementResolver {
  constructor(private readonly agreementStatus: AgreementStatusRegistry) {}

  @ResolveField('agreement', () => CheckInAgreement)
  async agreement(
    @Parent() parent: CheckInReadiness,
    @Session() session: UserSession,
  ): Promise<CheckInAgreement> {
    return this.agreementStatus.resolveAgreement({
      volunteerId: parent.volunteerId,
      organizationUnitId: parent.organizationUnitId,
      shiftInstanceId: parent.shiftInstanceId,
      callerUserId: session.user.id,
    });
  }
}
