import { Module } from '@nestjs/common';
import { TermsModule } from '../terms/terms.module';
import { CONTRACT_DOCUMENT_CONTROLLERS } from './contract-documents.controller';
import { ContractDocumentsService } from './contract-documents.service';
import { LegalController } from './legal.controller';
import { LegalService, PRIVACY_POLICY_DIRECTORY } from './legal.service';
import { defaultPrivacyPolicyDirectory } from './privacy-policy-files';

@Module({
  imports: [TermsModule],
  controllers: [LegalController, ...CONTRACT_DOCUMENT_CONTROLLERS],
  providers: [
    {
      provide: PRIVACY_POLICY_DIRECTORY,
      useFactory: defaultPrivacyPolicyDirectory,
    },
    LegalService,
    ContractDocumentsService,
  ],
  exports: [LegalService],
})
export class LegalModule {}
