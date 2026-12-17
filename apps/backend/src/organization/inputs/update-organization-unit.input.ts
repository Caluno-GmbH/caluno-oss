import { Field, InputType, PartialType } from '@nestjs/graphql';
import { IsBoolean, IsEnum, IsOptional } from 'class-validator';
import { PlannedAttendanceMode } from '../enums/planned-attendance-mode.enum';
import { CreateOrganizationUnitInput } from './create-organization-unit.input';

@InputType()
export class UpdateOrganizationUnitInput extends PartialType(
  CreateOrganizationUnitInput,
) {
  @Field(() => String)
  organizationId!: string;

  @Field(() => Boolean, { nullable: true })
  idVerificationEnabled?: boolean;

  @Field(() => PlannedAttendanceMode, { nullable: true })
  @IsOptional()
  @IsEnum(PlannedAttendanceMode)
  plannedAttendanceMode?: PlannedAttendanceMode;

  @Field(() => Boolean, { nullable: true })
  @IsOptional()
  @IsBoolean()
  checkInTimeTrackingEnabled?: boolean | null;
}
