import { Mapper } from '../../shared/decorators/mapper.decorator';
import { BaseMapper } from '../../shared/mapper';
import { PublicOrganizationUnit } from '../models/public-organization-unit.model';
import type { OrganizationUnitEntity } from '../schemas/organization-unit.schema';

@Mapper({ model: PublicOrganizationUnit })
export class PublicOrganizationUnitMapper extends BaseMapper<
  PublicOrganizationUnit,
  OrganizationUnitEntity
> {
  // Whitelist instead of copying the whole entity, so internal columns never
  // reach the resolver output even if the entity grows.
  override toModel(
    entity: OrganizationUnitEntity | null | undefined,
  ): PublicOrganizationUnit | null {
    if (!entity) {
      return null;
    }
    return Object.assign(new PublicOrganizationUnit(), {
      id: entity.id,
      name: entity.name,
      slug: entity.slug,
      organizationId: entity.organizationId,
      description: entity.description ?? null,
      logoUrl: entity.logoUrl ?? null,
      coverUrl: entity.coverUrl ?? null,
      street: entity.street ?? null,
      zipCode: entity.zipCode ?? null,
      city: entity.city ?? null,
    });
  }
}
