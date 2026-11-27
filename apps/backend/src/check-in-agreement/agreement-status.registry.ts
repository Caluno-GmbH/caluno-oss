import { Injectable } from '@nestjs/common';
import { AgreementStatus } from './agreement-status.enum';
import { CheckInAgreement } from './check-in-agreement.model';

export interface AgreementResolveParams {
  volunteerId: string;
  organizationUnitId: string;
  shiftInstanceId: string | null;
  callerUserId: string;
}

/** Contract-agreement check contributed by the EE accounting module. */
export interface AgreementResolver {
  resolveAgreement(params: AgreementResolveParams): Promise<CheckInAgreement>;
}

/**
 * Core entry point for the check-in agreement status. Without a registered
 * EE resolver (OSS) every check-in is `NOT_APPLICABLE`.
 */
@Injectable()
export class AgreementStatusRegistry {
  private resolver: AgreementResolver | undefined;

  register(resolver: AgreementResolver): void {
    this.resolver = resolver;
  }

  async resolveAgreement(
    params: AgreementResolveParams,
  ): Promise<CheckInAgreement> {
    if (this.resolver) {
      return this.resolver.resolveAgreement(params);
    }
    const result = new CheckInAgreement();
    result.status = AgreementStatus.NOT_APPLICABLE;
    result.reimbursementTypeName = null;
    result.contractId = null;
    result.canManageAgreements = false;
    result.managerNames = [];
    return result;
  }
}
