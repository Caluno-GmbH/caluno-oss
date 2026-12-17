import { Int, Parent, ResolveField, Resolver } from '@nestjs/graphql';
import {
  AllowAnonymous,
  Session,
  type UserSession,
} from '@thallesp/nestjs-better-auth';
import { AuthService } from '../../auth/auth.service';
import { PERMISSIONS } from '../../auth/constants';
import { Loader } from '../../graphql/decorators/loader.decorator';
import { RequiredFormRef } from '../../organization/models/organization-unit-required-form.model';
import { PublicOrganization } from '../../organization/models/public-organization.model';
import { PublicOrganizationUnit } from '../../organization/models/public-organization-unit.model';
import { RequiredFormRefMapper } from '../../requirement-profile/mappers/required-form-ref.mapper';
import { PublicUserMapper } from '../../user/mappers/public-user.mapper';
import { PublicUser } from '../../user/models/public-user.model';
import { ShiftInstanceMapper } from '../mappers/shift-instance.mapper';
import { Shift } from '../models/shift.model';
import { ShiftInstance } from '../models/shift-instance.model';
import type { ShiftEntity } from '../schemas/shift.schema';
import type { ShiftInstanceEntity } from '../schemas/shift-instance.schema';
import { ShiftService } from '../shift.service';
import { ShiftLoader } from './shift.loader';
import { ShiftInstanceLoader } from './shift-instance.loader';
import { ShiftRequiredFormsLoader } from './shift-required-forms.loader';

@Resolver(() => Shift)
export class ShiftFieldResolver {
  constructor(
    private readonly shiftService: ShiftService,
    private readonly publicUserMapper: PublicUserMapper,
    private readonly authService: AuthService,
    private readonly shiftInstanceMapper: ShiftInstanceMapper,
    private readonly requiredFormRefMapper: RequiredFormRefMapper,
  ) {}

  @AllowAnonymous()
  @ResolveField(() => PublicUser, { nullable: true })
  async createdBy(
    @Parent() shift: ShiftEntity,
    @Session() session: UserSession,
  ): Promise<PublicUser | null> {
    if (!session?.user) {
      return null;
    }

    const creator = await this.shiftService.findCreator(shift.createdById);
    return this.publicUserMapper.toModelOrThrow(creator);
  }

  @AllowAnonymous()
  @ResolveField(() => String, { nullable: true })
  async createdByEmail(
    @Parent() shift: ShiftEntity,
    @Session() session: UserSession,
  ): Promise<string | null> {
    if (!session?.user) {
      return null;
    }

    const canViewVolunteers = await this.authService.hasRequiredPermissions(
      session.user.id,
      shift.organizationUnitId,
      [PERMISSIONS.VOLUNTEER_VIEW],
    );
    if (!canViewVolunteers) {
      return null;
    }

    const creator = await this.shiftService.findCreator(shift.createdById);
    return creator.email;
  }

  @AllowAnonymous()
  @ResolveField(() => PublicOrganizationUnit)
  async organizationUnit(
    @Parent() shift: ShiftEntity,
    @Loader(ShiftLoader) loader: ShiftLoader,
  ): Promise<PublicOrganizationUnit> {
    return loader.organizationUnitById.load(shift.organizationUnitId);
  }

  @AllowAnonymous()
  @ResolveField(() => PublicOrganization)
  async organization(
    @Parent() shift: ShiftEntity,
    @Loader(ShiftLoader) loader: ShiftLoader,
  ): Promise<PublicOrganization> {
    return loader.organizationByUnitId.load(shift.organizationUnitId);
  }

  @AllowAnonymous()
  @ResolveField(() => [ShiftInstance])
  async instances(
    @Parent() shift: ShiftEntity & {
      windowedInstances?: ShiftInstanceEntity[];
    },
    @Session() session: UserSession,
    @Loader(ShiftInstanceLoader) loader: ShiftInstanceLoader,
  ): Promise<ShiftInstance[]> {
    if (shift.windowedInstances !== undefined) {
      return this.shiftInstanceMapper.toArray(shift.windowedInstances);
    }
    const rows = await loader.instancesByShiftId.load({
      shiftId: shift.id,
      viewerId: session?.user?.id ?? null,
    });
    return this.shiftInstanceMapper.toArray(rows);
  }

  @AllowAnonymous()
  @ResolveField(() => Int)
  async requiredFormsCount(
    @Parent() shift: ShiftEntity,
    @Loader(ShiftRequiredFormsLoader) loader: ShiftRequiredFormsLoader,
  ): Promise<number> {
    return loader.countByShiftId.load(shift.id);
  }

  @AllowAnonymous()
  @ResolveField(() => [RequiredFormRef])
  async requiredForms(
    @Parent() shift: ShiftEntity,
    @Loader(ShiftRequiredFormsLoader) loader: ShiftRequiredFormsLoader,
  ): Promise<RequiredFormRef[]> {
    const requiredForms = await loader.requiredFormsByShiftId.load(shift.id);

    return this.requiredFormRefMapper.toArray(requiredForms);
  }
}
