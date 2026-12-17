import { Int, Parent, ResolveField, Resolver } from '@nestjs/graphql';
import {
  AllowAnonymous,
  Session,
  type UserSession,
} from '@thallesp/nestjs-better-auth';
import { Loader } from '../../graphql/decorators';
import { MembershipService } from '../../membership/membership.service';
import { RequiredFormTargetType } from '../../requirement-profile/enums';
import { RequiredFormRefMapper } from '../../requirement-profile/mappers/required-form-ref.mapper';
import { RequiredFormService } from '../../requirement-profile/services/required-form.service';
import { JoinStatus } from '../../shared/enums/join-status.enum';
import { OrganizationUnitMapper } from '../mappers/organization-unit.mapper';
import { Organization } from '../models/organization.model';
import { OrganizationUnit } from '../models/organization-unit.model';
import { RequiredFormRef } from '../models/organization-unit-required-form.model';
import { OrganizationUnitType } from '../models/organization-unit-type.model';
import { OrganizationUnitService } from '../organization-unit.service';
import type { OrganizationUnitEntity } from '../schemas/organization-unit.schema';
import { OrganizationLoader } from './loader';

@Resolver(() => OrganizationUnit)
export class OrganizationUnitFieldResolver {
  constructor(
    private readonly organizationUnitService: OrganizationUnitService,
    private readonly organizationUnitMapper: OrganizationUnitMapper,
    private readonly requiredFormService: RequiredFormService,
    private readonly membershipService: MembershipService,
    private readonly requiredFormRefMapper: RequiredFormRefMapper,
  ) {}

  @AllowAnonymous()
  @ResolveField(() => Int)
  async memberCount(
    @Parent() organizationUnit: OrganizationUnitEntity,
  ): Promise<number> {
    return this.organizationUnitService.countMembers(organizationUnit.id);
  }

  @AllowAnonymous()
  @ResolveField(() => Int)
  async openShiftsCount(
    @Parent() organizationUnit: OrganizationUnitEntity,
    @Session() session: UserSession,
    @Loader(OrganizationLoader) loader: OrganizationLoader,
  ): Promise<number> {
    const viewerId = session?.user?.id ?? null;
    const isMember = viewerId
      ? await loader.isMemberOfUnitOrAncestorByKey.load({
          viewerId,
          unitId: organizationUnit.id,
        })
      : false;
    return this.organizationUnitService.countOpenShifts(
      organizationUnit.id,
      isMember,
    );
  }

  @AllowAnonymous()
  @ResolveField(() => JoinStatus)
  async myMembershipState(
    @Parent() organizationUnit: OrganizationUnitEntity,
    @Session() session: UserSession,
  ): Promise<JoinStatus> {
    if (!session?.user) {
      return JoinStatus.NONE;
    }
    return this.membershipService.getMembershipState(
      session.user.id,
      organizationUnit.id,
    );
  }

  @AllowAnonymous()
  @ResolveField(() => Organization)
  async organization(
    @Parent() organizationUnit: OrganizationUnitEntity,
    @Loader(OrganizationLoader) loader: OrganizationLoader,
  ): Promise<Organization> {
    return loader.organizationById.load(organizationUnit.organizationId);
  }

  @ResolveField(() => OrganizationUnitType)
  async type(
    @Parent() organizationUnit: OrganizationUnitEntity,
    @Loader(OrganizationLoader) loader: OrganizationLoader,
  ): Promise<OrganizationUnitType> {
    return loader.typeById.load(organizationUnit.typeId);
  }

  @ResolveField(() => OrganizationUnit, { nullable: true })
  async parent(
    @Parent() organizationUnit: OrganizationUnitEntity,
    @Loader(OrganizationLoader) loader: OrganizationLoader,
  ): Promise<OrganizationUnit | null> {
    if (!organizationUnit.parentId) {
      return null;
    }
    return loader.unitById.load(organizationUnit.parentId);
  }

  @ResolveField(() => [OrganizationUnit])
  async children(
    @Parent() organizationUnit: OrganizationUnitEntity,
  ): Promise<OrganizationUnit[]> {
    const children = await this.organizationUnitService.findChildren(
      organizationUnit.id,
    );
    return this.organizationUnitMapper.toArray(children);
  }

  @AllowAnonymous()
  @ResolveField(() => [RequiredFormRef])
  async requiredForms(
    @Parent() organizationUnit: OrganizationUnitEntity,
  ): Promise<RequiredFormRef[]> {
    const requiredForms = await this.requiredFormService.getRequiredForms({
      targetType: RequiredFormTargetType.ORGANIZATION_UNIT,
      targetId: organizationUnit.id,
    });

    return this.requiredFormRefMapper.toArray(requiredForms);
  }
}
