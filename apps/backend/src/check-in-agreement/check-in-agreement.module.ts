import { Module } from '@nestjs/common';
import { AgreementStatusRegistry } from './agreement-status.registry';
import { CheckInReadinessAgreementResolver } from './check-in-readiness-agreement.resolver';

@Module({
  providers: [AgreementStatusRegistry, CheckInReadinessAgreementResolver],
  exports: [AgreementStatusRegistry],
})
export class CheckInAgreementModule {}
