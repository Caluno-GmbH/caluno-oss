import { Mapper } from '../../shared/decorators/mapper.decorator';
import { BaseMapper } from '../../shared/mapper';
import { PublicOrganization } from '../models/public-organization.model';
import type { OrganizationEntity } from '../schemas/organization.schema';

@Mapper({ model: PublicOrganization })
export class PublicOrganizationMapper extends BaseMapper<
  PublicOrganization,
  OrganizationEntity
> {
  // Whitelist instead of copying the whole entity, so internal columns
  // (accountingEnabled, deletedAt) never reach a public resolver.
  override toModel(
    entity: OrganizationEntity | null | undefined,
  ): PublicOrganization | null {
    if (!entity) {
      return null;
    }
    return Object.assign(new PublicOrganization(), {
      id: entity.id,
      name: entity.name,
      slug: entity.slug,
      logoUrl: entity.logoUrl ?? null,
      websiteUrl: entity.websiteUrl ?? null,
      contactEmail: entity.contactEmail ?? null,
      phone: entity.phone ?? null,
      street: entity.street ?? null,
      zipCode: entity.zipCode ?? null,
      city: entity.city ?? null,
      description: entity.description ?? null,
    });
  }
}
