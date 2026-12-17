// biome-ignore-all lint/suspicious/noExplicitAny: partial DB mocks in unit tests
import { describe, expect, it } from 'bun:test';
import { OrganizationUnitDataService } from './organization-unit-data.service';

describe('OrganizationUnitDataService.listInclusiveAncestorUnitIds', () => {
  it('resolves the whole chain with a single query, nearest first', async () => {
    let calls = 0;
    const db = {
      execute: async () => {
        calls += 1;
        return { rows: [{ id: 'leaf' }, { id: 'mid' }, { id: 'root' }] };
      },
    };
    const service = new OrganizationUnitDataService(db as never);

    await expect(service.listInclusiveAncestorUnitIds('leaf')).resolves.toEqual(
      ['leaf', 'mid', 'root'],
    );
    expect(calls).toBe(1);
  });

  it('returns an empty chain for an unknown unit', async () => {
    const db = { execute: async () => ({ rows: [] }) };
    const service = new OrganizationUnitDataService(db as never);

    await expect(service.listInclusiveAncestorUnitIds('x')).resolves.toEqual(
      [],
    );
  });

  it('returns an empty chain without querying when no unit id is given', async () => {
    let calls = 0;
    const db = {
      execute: async () => {
        calls += 1;
        return { rows: [] };
      },
    };
    const service = new OrganizationUnitDataService(db as never);

    await expect(service.listInclusiveAncestorUnitIds('')).resolves.toEqual([]);
    expect(calls).toBe(0);
  });
});
