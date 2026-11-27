import { registerEnumType } from '@nestjs/graphql';
import { pgEnum } from 'drizzle-orm/pg-core';
import { enumValues } from '../database/typeutil';

/**
 * Key of a reimbursement type. Core only stores this value in nullable,
 * FK-less columns (`shifts`, `shift_instances`, `time_entries`); everything
 * that interprets it (rates, limits, contracts) lives in `src/ee/accounting`.
 */
export enum ReimbursementTypeKey {
  EHRENAMT = 'EHRENAMT',
  UEBUNGSLEITER = 'UEBUNGSLEITER',
}

export const reimbursementTypeKeyEnum = pgEnum(
  'reimbursement_type_key',
  enumValues(ReimbursementTypeKey),
);

registerEnumType(ReimbursementTypeKey, {
  name: 'ReimbursementTypeKey',
});
