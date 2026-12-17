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
import { PublicOrganizationMapper } from '../mappers/public-organization.mapper';
import { RequiredFormRef } from '../models/organization-unit-required-form.model';
import { PublicOrganization } from '../models/public-organization.model';
import { PublicOrganizationUnit } from '../models/public-organization-unit.model';
import { OrganizationUnitService } from '../organization-unit.service';
import { OrganizationLoader } from './loader';

@Resolver(() => PublicOrganizationUnit)
export class PublicOrganizationUnitFieldResolver {
  constructor(
    private readonly organizationUnitService: OrganizationUnitService,
    private readonly requiredFormService: RequiredFormService,
    private readonly membershipService: MembershipService,
    private readonly requiredFormRefMapper: RequiredFormRefMapper,
    private readonly publicOrganizationMapper: PublicOrganizationMapper,
  ) {}

  @AllowAnonymous()
  @ResolveField(() => PublicOrganization)
  async organization(
    @Parent() unit: PublicOrganizationUnit,
  ): Promise<PublicOrganization> {
    const organization = await this.organizationUnitService.findOrganization(
      unit.organizationId,
    );
    return this.publicOrganizationMapper.toModelOrThrow(organization);
  }

  @AllowAnonymous()
  @ResolveField(() => Int)
  async memberCount(@Parent() unit: PublicOrganizationUnit): Promise<number> {
    return this.organizationUnitService.countMembers(unit.id);
  }

  @AllowAnonymous()
  @ResolveField(() => Int)
  async openShiftsCount(
    @Parent() unit: PublicOrganizationUnit,
    @Session() session: UserSession,
    @Loader(OrganizationLoader) loader: OrganizationLoader,
  ): Promise<number> {
    const viewerId = session?.user?.id ?? null;
    const isMember = viewerId
      ? await loader.isMemberOfUnitOrAncestorByKey.load({
          viewerId,
          unitId: unit.id,
        })
      : false;
    return this.organizationUnitService.countOpenShifts(unit.id, isMember);
  }

  @AllowAnonymous()
  @ResolveField(() => JoinStatus)
  async myMembershipState(
    @Parent() unit: PublicOrganizationUnit,
    @Session() session: UserSession,
  ): Promise<JoinStatus> {
    if (!session?.user) {
      return JoinStatus.NONE;
    }
    return this.membershipService.getMembershipState(session.user.id, unit.id);
  }

  @AllowAnonymous()
  @ResolveField(() => [RequiredFormRef])
  async requiredForms(
    @Parent() unit: PublicOrganizationUnit,
  ): Promise<RequiredFormRef[]> {
    const requiredForms = await this.requiredFormService.getRequiredForms({
      targetType: RequiredFormTargetType.ORGANIZATION_UNIT,
      targetId: unit.id,
    });
    return this.requiredFormRefMapper.toArray(requiredForms);
  }
}
