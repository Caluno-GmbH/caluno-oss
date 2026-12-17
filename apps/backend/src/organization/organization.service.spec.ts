jest.mock('nanoid', () => ({
  customAlphabet: () => () => 'abcdefghijkl',
}));

import { PermissionKey } from '../auth/enums';
import {
  POSTHOG_EVENT,
  POSTHOG_SURFACE,
} from '../shared/observability/posthog.events';
import { PostHogService } from '../shared/observability/posthog.service';
import { OrganizationService } from './organization.service';

describe('OrganizationService.create PostHog', () => {
  it('captures organization_create and organization_join when an organization is created', async () => {
    const capture = jest.fn();
    const db = {
      transaction: jest
        .fn()
        .mockResolvedValue([
          { id: 'org-1', name: 'Org' },
          { id: 'ou-1' },
          true,
        ]),
    };
    const mapper = {
      toModelOrThrow: jest.fn().mockReturnValue({ id: 'org-1' }),
    };
    const notificationService = {
      notifyOrganizationCreated: jest.fn(),
    };

    const service = new OrganizationService(
      db as never,
      mapper as never,
      {} as never,
      {} as never,
      notificationService as never,
      {} as never,
      { capture } as unknown as PostHogService,
      {} as never,
    );

    await service.create('user-1', { name: 'Org' } as never);

    expect(capture).toHaveBeenCalledTimes(2);
    expect(capture).toHaveBeenNthCalledWith(1, {
      event: POSTHOG_EVENT.ORGANIZATION_CREATE,
      userId: 'user-1',
      properties: {
        surface: POSTHOG_SURFACE.BACKOFFICE,
        organization_id: 'org-1',
        organization_unit_id: 'ou-1',
      },
    });
    expect(capture).toHaveBeenNthCalledWith(2, {
      event: POSTHOG_EVENT.ORGANIZATION_JOIN,
      userId: 'user-1',
      properties: {
        surface: POSTHOG_SURFACE.BACKOFFICE,
        organization_id: 'org-1',
        organization_unit_id: 'ou-1',
        source: 'organization_create',
      },
    });
  });
});

describe('OrganizationService.findUnitsWithPermission', () => {
  it('returns only units reachable from memberships with the given permission', async () => {
    const membershipsFindMany = jest
      .fn()
      .mockResolvedValue([
        { organizationUnit: { id: 'unit-1', organizationId: 'org-1' } },
      ]);
    const organizationUnitsFindMany = jest.fn().mockResolvedValue([
      {
        id: 'unit-1',
        name: 'Unit One',
        organizationId: 'org-1',
        parentId: null,
        deletedAt: null,
      },
      {
        id: 'unit-2',
        name: 'Unit Two',
        organizationId: 'org-1',
        parentId: 'unit-1',
        deletedAt: null,
      },
    ]);
    const db = {
      query: {
        memberships: { findMany: membershipsFindMany },
        organizationUnits: { findMany: organizationUnitsFindMany },
      },
    };

    const service = new OrganizationService(
      db as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
    );

    const result = await service.findUnitsWithPermission(
      'user-1',
      PermissionKey.CHECK_IN_MANAGE,
    );

    expect(membershipsFindMany).toHaveBeenCalledWith({
      where: {
        userId: 'user-1',
        roles: {
          role: {
            permissions: {
              permission: { key: PermissionKey.CHECK_IN_MANAGE },
            },
          },
        },
      },
      with: {
        organizationUnit: {
          columns: { id: true, organizationId: true },
        },
      },
    });
    // unit-1 (direct membership) and unit-2 (its child) are both reachable.
    expect(result.map((unit) => unit.id).sort()).toEqual(['unit-1', 'unit-2']);
  });
});

describe('OrganizationService.findAdministrableUnits', () => {
  it('loads the units of all organizations in one query', async () => {
    const unit = (id: string, organizationId: string, parentId = null) => ({
      id,
      name: id,
      organizationId,
      parentId,
      deletedAt: null,
    });
    const organizationUnitsFindMany = jest
      .fn()
      .mockResolvedValue([
        unit('a-root', 'org-a'),
        unit('a-child', 'org-a', 'a-root' as never),
        unit('b-root', 'org-b'),
        unit('b-other', 'org-b'),
      ]);
    const db = {
      query: {
        memberships: {
          findMany: jest
            .fn()
            .mockResolvedValue([
              { organizationUnit: { id: 'a-root', organizationId: 'org-a' } },
              { organizationUnit: { id: 'b-root', organizationId: 'org-b' } },
            ]),
        },
        organizationUnits: { findMany: organizationUnitsFindMany },
      },
    };
    const service = new OrganizationService(
      db as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
    );

    const result = await service.findAdministrableUnits('user-1');

    expect(organizationUnitsFindMany).toHaveBeenCalledTimes(1);
    expect(organizationUnitsFindMany).toHaveBeenCalledWith({
      where: { organizationId: { in: ['org-a', 'org-b'] } },
    });
    // Membership reaches its own subtree only, never a sibling unit.
    expect(result.map((u) => u.id)).toEqual(['a-child', 'a-root', 'b-root']);
  });
});

describe('OrganizationService.hasPermissionInUnit', () => {
  function serviceWithUnits(unitIds: string[]) {
    const service = new OrganizationService(
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
    );
    const findUnitsWithPermission = jest
      .spyOn(service, 'findUnitsWithPermission')
      .mockResolvedValue(unitIds.map((id) => ({ id })) as never);
    return { service, findUnitsWithPermission };
  }

  it('is true when the unit is among the units holding the permission', async () => {
    const { service, findUnitsWithPermission } = serviceWithUnits([
      'unit-1',
      'unit-2',
    ]);

    await expect(
      service.hasPermissionInUnit(
        'user-1',
        PermissionKey.CHECK_IN_MANAGE,
        'unit-2',
      ),
    ).resolves.toBe(true);
    expect(findUnitsWithPermission).toHaveBeenCalledWith(
      'user-1',
      PermissionKey.CHECK_IN_MANAGE,
    );
  });

  it('is false when the unit does not hold the permission', async () => {
    const { service } = serviceWithUnits(['unit-2']);

    await expect(
      service.hasPermissionInUnit(
        'user-1',
        PermissionKey.CHECK_IN_MANAGE,
        'unit-1',
      ),
    ).resolves.toBe(false);
  });
});

describe('OrganizationService.findOrganizationTree', () => {
  it('emits each unit once when the parent chain is cyclic', async () => {
    const type = { id: 'type-1', name: 'Team', icon: null };
    const unit = (id: string, parentId: string | null) => ({
      id,
      name: id,
      slug: id,
      parentId,
      organizationId: 'org-1',
      deletedAt: null,
      type,
    });
    // Corrupt rows: a -> b -> a, tree requested at a.
    const units = [unit('a', 'b'), unit('b', 'a')];
    const db = {
      query: {
        organizationUnits: {
          findFirst: jest.fn().mockResolvedValue(units[0]),
          findMany: jest.fn().mockResolvedValue(units),
        },
      },
    };
    const service = new OrganizationService(
      db as never,
      {} as never,
      { isMemberOfUnitOrAncestor: jest.fn().mockResolvedValue(true) } as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
    );

    const tree = await service.findOrganizationTree('user-1', 'a');

    const ids: string[] = [];
    const walk = (node: { id: string; children: unknown[] }) => {
      ids.push(node.id);
      for (const child of node.children) walk(child as typeof node);
    };
    if (!tree) throw new Error('expected a tree');
    walk(tree.root);
    expect(ids).toEqual(['a', 'b']);
  });
});
