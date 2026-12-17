import { Injectable, Scope } from '@nestjs/common';
import DataLoader from 'dataloader';
import { OrganizationUnitEntity } from '../../database/schema';
import { RegisterLoader } from '../../graphql/interceptors';
import { MembershipService } from '../../membership/membership.service';
import { OrganizationMapper } from '../mappers/organization.mapper';
import { OrganizationUnitMapper } from '../mappers/organization-unit.mapper';
import { OrganizationUnitTypeMapper } from '../mappers/organization-unit-type.mapper';
import { PublicOrganizationUnitMapper } from '../mappers/public-organization-unit.mapper';
import { Organization } from '../models/organization.model';
import { OrganizationUnit } from '../models/organization-unit.model';
import { OrganizationUnitType } from '../models/organization-unit-type.model';
import { PublicOrganizationUnit } from '../models/public-organization-unit.model';
import { OrganizationService } from '../organization.service';
import { OrganizationUnitDataService } from '../organization-unit-data.service';

@RegisterLoader()
@Injectable({ scope: Scope.REQUEST })
export class OrganizationLoader {
  constructor(
    private readonly organizationService: OrganizationService,
    private readonly organizationUnitMapper: OrganizationUnitMapper,
    private readonly organizationMapper: OrganizationMapper,
    private readonly organizationUnitTypeMapper: OrganizationUnitTypeMapper,
    private readonly organizationUnitDataService: OrganizationUnitDataService,
    private readonly publicOrganizationUnitMapper: PublicOrganizationUnitMapper,
    private readonly membershipService: MembershipService,
  ) {}

  public readonly organizationById = new DataLoader<string, Organization>(
    async (ids) => {
      const rows =
        await this.organizationUnitDataService.findOrganizationsByIds([...ids]);
      const byId = new Map(rows.map((row) => [row.id, row]));
      return ids.map((id) =>
        toModelOrError(() =>
          this.organizationMapper.toModelOrThrow(byId.get(id)),
        ),
      );
    },
  );

  public readonly typeById = new DataLoader<string, OrganizationUnitType>(
    async (ids) => {
      const rows = await this.organizationUnitDataService.findTypesByIds([
        ...ids,
      ]);
      const byId = new Map(rows.map((row) => [row.id, row]));
      return ids.map((id) =>
        toModelOrError(() =>
          this.organizationUnitTypeMapper.toModelOrThrow(byId.get(id)),
        ),
      );
    },
  );

  public readonly unitById = new DataLoader<string, OrganizationUnit | null>(
    async (ids) => {
      const rows = await this.organizationUnitDataService.findByIds([...ids]);
      const byId = new Map(rows.map((row) => [row.id, row]));
      return ids.map((id) => this.organizationUnitMapper.toModel(byId.get(id)));
    },
  );

  public readonly unitsByOrgId = new DataLoader<
    string,
    PublicOrganizationUnit[]
  >(async (orgIds: readonly string[]) => {
    const units = await this.organizationService.findUnitsByOrgIds(
      orgIds as string[],
    );

    const unitsByOrgId = new Map<string, OrganizationUnitEntity[]>();

    for (const unit of units) {
      const existingUnits = unitsByOrgId.get(unit.organizationId) ?? [];
      existingUnits.push(unit);
      unitsByOrgId.set(unit.organizationId, existingUnits);
    }

    return orgIds.map((orgId) => {
      return this.publicOrganizationUnitMapper.toArray(
        unitsByOrgId.get(orgId) ?? [],
      );
    });
  });

  /** Batches the per-unit membership check behind `openShiftsCount`. */
  public readonly isMemberOfUnitOrAncestorByKey = new DataLoader<
    { viewerId: string; unitId: string },
    boolean,
    string
  >(
    async (keys) => {
      const unitIdsByViewer = new Map<string, string[]>();
      for (const key of keys) {
        const unitIds = unitIdsByViewer.get(key.viewerId) ?? [];
        unitIds.push(key.unitId);
        unitIdsByViewer.set(key.viewerId, unitIds);
      }

      const memberUnitsByViewer = new Map<string, Set<string>>();
      for (const [viewerId, unitIds] of unitIdsByViewer) {
        memberUnitsByViewer.set(
          viewerId,
          await this.membershipService.filterUnitsWhereMemberOrAncestor(
            viewerId,
            unitIds,
          ),
        );
      }

      return keys.map(
        (key) =>
          memberUnitsByViewer.get(key.viewerId)?.has(key.unitId) ?? false,
      );
    },
    { cacheKeyFn: (key) => `${key.viewerId}:${key.unitId}` },
  );
}

/** DataLoader contract: a failed key resolves to an Error, not a rejection. */
function toModelOrError<T>(build: () => T): T | Error {
  try {
    return build();
  } catch (error) {
    return error instanceof Error ? error : new Error(String(error));
  }
}
