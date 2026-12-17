import { Args, Context, ID, Query, Resolver } from '@nestjs/graphql';
import {
  AllowAnonymous,
  Session,
  type UserSession,
} from '@thallesp/nestjs-better-auth';
import { PERMISSIONS } from '../../auth/constants';
import { Permissions } from '../../auth/decorators/permissions.decorator';
import { NotFoundGraphQLError } from '../../graphql/errors/not-found.error';
import type { AuthenticatedGraphQLContext } from '../../graphql/graphql.context';
import { MembershipService } from '../../membership/membership.service';
import { OrganizationUnitMapper } from '../mappers/organization-unit.mapper';
import { OrganizationUnitTypeMapper } from '../mappers/organization-unit-type.mapper';
import { PublicOrganizationUnitMapper } from '../mappers/public-organization-unit.mapper';
import { OrganizationUnit } from '../models/organization-unit.model';
import { OrganizationUnitType } from '../models/organization-unit-type.model';
import { PublicOrganizationUnit } from '../models/public-organization-unit.model';
import { OrganizationService } from '../organization.service';
import { OrganizationUnitService } from '../organization-unit.service';

@Resolver(() => OrganizationUnit)
export class OrganizationUnitQueryResolver {
  constructor(
    private readonly organizationUnitService: OrganizationUnitService,
    private readonly organizationService: OrganizationService,
    private readonly organizationUnitMapper: OrganizationUnitMapper,
    private readonly publicOrganizationUnitMapper: PublicOrganizationUnitMapper,
    private readonly membershipService: MembershipService,
    private readonly organizationUnitTypeMapper: OrganizationUnitTypeMapper,
  ) {}

  @Query(() => [OrganizationUnit])
  async myOrganizationUnits(
    @Session() session: UserSession,
  ): Promise<OrganizationUnit[]> {
    const units = await this.organizationService.findUnits(session.user.id);
    return this.organizationUnitMapper.toArray(units);
  }

  @Query(() => [OrganizationUnit])
  async myAdminstableOrganizationUnits(
    @Session() session: UserSession,
  ): Promise<OrganizationUnit[]> {
    const units = await this.organizationService.findAdministrableUnits(
      session.user.id,
    );
    return this.organizationUnitMapper.toArray(units);
  }

  @Query(() => [OrganizationUnit])
  async myCheckInAdministrableOrganizationUnits(
    @Session() session: UserSession,
  ): Promise<OrganizationUnit[]> {
    const units = await this.organizationService.findUnitsWithPermission(
      session.user.id,
      PERMISSIONS.CHECK_IN_MANAGE,
    );
    return this.organizationUnitMapper.toArray(units);
  }

  @Query(() => OrganizationUnit, { nullable: true })
  async organizationUnit(
    @Args('id') id: string,
    @Session() session: UserSession,
  ): Promise<OrganizationUnit | null> {
    // The full unit carries internal fields (legal representative, ID
    // verification flag). It goes to members of the organization (a child-unit
    // admin also reads the root unit's identity); users outside the
    // organization use `publicOrganizationUnit`.
    const organizationUnit = await this.organizationUnitService.findById(id);
    if (!organizationUnit?.organizationId) {
      return null;
    }
    const isMember = await this.membershipService.isMemberOfOrganization(
      session.user.id,
      organizationUnit.organizationId,
    );
    if (!isMember) {
      return null;
    }
    return this.organizationUnitMapper.toModel(organizationUnit);
  }

  @AllowAnonymous()
  @Query(() => PublicOrganizationUnit)
  async publicOrganizationUnit(
    @Args('id', { type: () => ID }) id: string,
  ): Promise<PublicOrganizationUnit> {
    const organizationUnit = await this.organizationUnitService.findById(id);
    if (!organizationUnit || organizationUnit.deletedAt) {
      throw new NotFoundGraphQLError(
        `Organization unit with ID ${id} not found`,
      );
    }
    return this.publicOrganizationUnitMapper.toModelOrThrow(organizationUnit);
  }

  @Permissions(PERMISSIONS.ORG_VIEW)
  @Query(() => [OrganizationUnitType])
  async organizationUnitTypes(
    @Context() context: AuthenticatedGraphQLContext,
  ): Promise<OrganizationUnitType[]> {
    const organizationId =
      await this.organizationUnitService.findOrganizationIdByUnitId(
        context.organizationUnitId,
      );

    if (!organizationId) {
      return [];
    }

    const types =
      await this.organizationUnitService.findAllTypes(organizationId);
    return this.organizationUnitTypeMapper.toArray(types);
  }
}
