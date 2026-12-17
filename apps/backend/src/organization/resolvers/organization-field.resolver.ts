import { Parent, ResolveField, Resolver } from '@nestjs/graphql';
import { Loader } from '../../graphql/decorators';
import { PublicOrganizationUnitMapper } from '../mappers/public-organization-unit.mapper';
import { Organization } from '../models/organization.model';
import { PublicOrganizationUnit } from '../models/public-organization-unit.model';
import { OrganizationService } from '../organization.service';
import { OrganizationLoader } from './loader';

@Resolver(() => Organization)
export class OrganizationFieldResolver {
  constructor(
    private readonly organizationService: OrganizationService,
    private readonly publicOrganizationUnitMapper: PublicOrganizationUnitMapper,
  ) {}

  @ResolveField(() => PublicOrganizationUnit)
  async root(
    @Parent() organization: Organization,
  ): Promise<PublicOrganizationUnit> {
    const rootUnit = await this.organizationService.findRootUnit(
      organization.id,
    );
    return this.publicOrganizationUnitMapper.toModelOrThrow(rootUnit);
  }

  @ResolveField(() => [PublicOrganizationUnit])
  async units(
    @Parent() organization: Organization,
    @Loader(OrganizationLoader) loader: OrganizationLoader,
  ): Promise<PublicOrganizationUnit[]> {
    return loader.unitsByOrgId.load(organization.id);
  }
}
