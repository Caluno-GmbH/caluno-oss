import { describe, expect, it, mock } from 'bun:test';
import type { MembershipService } from '../../membership/membership.service';
import type { OrganizationMapper } from '../mappers/organization.mapper';
import type { OrganizationUnitMapper } from '../mappers/organization-unit.mapper';
import type { OrganizationUnitTypeMapper } from '../mappers/organization-unit-type.mapper';
import type { PublicOrganizationUnitMapper } from '../mappers/public-organization-unit.mapper';
import type { OrganizationService } from '../organization.service';
import type { OrganizationUnitDataService } from '../organization-unit-data.service';
import { OrganizationLoader } from './loader';

// Identity mappers keep the spec about batching, not mapping.
const identity = {
  toModel: (entity: unknown) => entity ?? null,
  toModelOrThrow: (entity: unknown) => {
    if (!entity) throw new Error('not found');
    return entity;
  },
};

function makeLoader() {
  const findOrganizationsByIds = mock(async (ids: string[]) =>
    ids.filter((id) => id !== 'missing').map((id) => ({ id })),
  );
  const findTypesByIds = mock(async (ids: string[]) =>
    ids.map((id) => ({ id })),
  );
  const findByIds = mock(async (ids: string[]) =>
    ids.filter((id) => id !== 'missing').map((id) => ({ id })),
  );
  const filterUnitsWhereMemberOrAncestor = mock(
    async (_userId: string, _unitIds: string[]) => new Set<string>(),
  );
  const loader = new OrganizationLoader(
    {} as unknown as OrganizationService,
    identity as unknown as OrganizationUnitMapper,
    identity as unknown as OrganizationMapper,
    identity as unknown as OrganizationUnitTypeMapper,
    {
      findOrganizationsByIds,
      findTypesByIds,
      findByIds,
    } as unknown as OrganizationUnitDataService,
    {} as unknown as PublicOrganizationUnitMapper,
    {
      filterUnitsWhereMemberOrAncestor,
    } as unknown as MembershipService,
  );
  return {
    loader,
    findOrganizationsByIds,
    findTypesByIds,
    findByIds,
    filterUnitsWhereMemberOrAncestor,
  };
}

describe('OrganizationLoader', () => {
  it('batches organizationById into one query and dedups ids', async () => {
    const { loader, findOrganizationsByIds } = makeLoader();

    const result = await Promise.all([
      loader.organizationById.load('o1'),
      loader.organizationById.load('o2'),
      loader.organizationById.load('o1'),
    ]);

    expect(findOrganizationsByIds).toHaveBeenCalledTimes(1);
    expect(findOrganizationsByIds.mock.calls[0]?.[0]).toEqual(['o1', 'o2']);
    expect(result).toEqual([{ id: 'o1' }, { id: 'o2' }, { id: 'o1' }]);
  });

  it('rejects only the missing key of organizationById', async () => {
    const { loader } = makeLoader();

    const [ok, missing] = await Promise.allSettled([
      loader.organizationById.load('o1'),
      loader.organizationById.load('missing'),
    ]);

    expect(ok.status).toBe('fulfilled');
    expect(missing.status).toBe('rejected');
  });

  it('batches typeById into one query', async () => {
    const { loader, findTypesByIds } = makeLoader();

    await Promise.all([loader.typeById.load('t1'), loader.typeById.load('t2')]);

    expect(findTypesByIds).toHaveBeenCalledTimes(1);
  });

  it('resolves a missing parent in unitById to null', async () => {
    const { loader, findByIds } = makeLoader();

    const [found, missing] = await Promise.all([
      loader.unitById.load('u1'),
      loader.unitById.load('missing'),
    ]);

    expect(findByIds).toHaveBeenCalledTimes(1);
    expect(found).toEqual({ id: 'u1' });
    expect(missing).toBeNull();
  });

  it('batches the membership check for openShiftsCount', async () => {
    const { loader, filterUnitsWhereMemberOrAncestor } = makeLoader();
    filterUnitsWhereMemberOrAncestor.mockResolvedValueOnce(new Set(['u1']));

    const result = await Promise.all([
      loader.isMemberOfUnitOrAncestorByKey.load({
        viewerId: 'v1',
        unitId: 'u1',
      }),
      loader.isMemberOfUnitOrAncestorByKey.load({
        viewerId: 'v1',
        unitId: 'u2',
      }),
    ]);

    expect(filterUnitsWhereMemberOrAncestor).toHaveBeenCalledTimes(1);
    expect(filterUnitsWhereMemberOrAncestor.mock.calls[0]).toEqual([
      'v1',
      ['u1', 'u2'],
    ]);
    expect(result).toEqual([true, false]);
  });
});
