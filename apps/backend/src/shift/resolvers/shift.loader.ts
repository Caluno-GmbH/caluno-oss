import { Injectable, Scope } from '@nestjs/common';
import DataLoader from 'dataloader';
import { NotFoundGraphQLError } from '../../graphql/errors';
import { RegisterLoader } from '../../graphql/interceptors';
import { PublicOrganizationMapper } from '../../organization/mappers/public-organization.mapper';
import { PublicOrganizationUnitMapper } from '../../organization/mappers/public-organization-unit.mapper';
import type { PublicOrganization } from '../../organization/models/public-organization.model';
import type { PublicOrganizationUnit } from '../../organization/models/public-organization-unit.model';
import { OrganizationUnitDataService } from '../../organization/organization-unit-data.service';
import { ShiftMapper } from '../mappers/shift.mapper';
import { Shift } from '../models/shift.model';
import { ShiftService } from '../shift.service';

@RegisterLoader()
@Injectable({ scope: Scope.REQUEST })
export class ShiftLoader {
  constructor(
    private readonly organizationUnitDataService: OrganizationUnitDataService,
    private readonly publicOrganizationMapper: PublicOrganizationMapper,
    private readonly publicOrganizationUnitMapper: PublicOrganizationUnitMapper,
    private readonly shiftService: ShiftService,
    private readonly shiftMapper: ShiftMapper,
  ) {}

  public readonly shiftById = new DataLoader<string, Shift>(
    async (shiftIds) => {
      const shifts = await this.shiftService.findByIds([...shiftIds]);
      const byId = new Map(shifts.map((shift) => [shift.id, shift]));

      return shiftIds.map((id) => {
        const shift = byId.get(id);
        if (!shift) {
          return new NotFoundGraphQLError(`Shift with ID ${id} not found`);
        }
        return this.shiftMapper.toModelOrThrow(shift);
      });
    },
  );

  // Many shifts share a unit/org, so DataLoader dedups the repeated ids.
  public readonly organizationUnitById = new DataLoader<
    string,
    PublicOrganizationUnit
  >((unitIds) =>
    settleEach(unitIds, async (id) =>
      this.publicOrganizationUnitMapper.toModelOrThrow(
        await this.organizationUnitDataService.findById(id),
      ),
    ),
  );

  public readonly organizationByUnitId = new DataLoader<
    string,
    PublicOrganization
  >((unitIds) =>
    settleEach(unitIds, async (id) =>
      this.publicOrganizationMapper.toModelOrThrow(
        await this.organizationUnitDataService.findOrganizationByUnitId(id),
      ),
    ),
  );
}

async function settleEach<T>(
  ids: readonly string[],
  load: (id: string) => Promise<T>,
): Promise<(T | Error)[]> {
  return Promise.all(
    ids.map(async (id) => {
      try {
        return await load(id);
      } catch (error) {
        return error instanceof Error ? error : new Error(String(error));
      }
    }),
  );
}
