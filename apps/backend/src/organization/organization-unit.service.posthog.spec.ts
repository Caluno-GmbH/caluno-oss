import { describe, expect, it } from 'bun:test';
import {
  POSTHOG_EVENT,
  POSTHOG_SURFACE,
} from '../shared/observability/posthog.events';
import type { PostHogService } from '../shared/observability/posthog.service';
import { OrganizationUnitService } from './organization-unit.service';

describe('OrganizationUnitService.requestDeletion PostHog', () => {
  it('captures the deletion request with the requester as subject', async () => {
    const captures: unknown[] = [];
    const unit = {
      id: 'unit-1',
      organizationId: 'org-1',
      name: 'Unit',
      slug: 'unit',
    };
    const service = new OrganizationUnitService(
      {
        query: {
          organizations: {
            findFirst: async () => ({ id: 'org-1', name: 'Org' }),
          },
        },
      } as never,
      {} as never,
      { findById: async () => unit } as never,
      { assertResourceInScope: async () => {} } as never,
      {
        capture: (input: unknown) => {
          captures.push(input);
        },
      } as unknown as PostHogService,
      { enqueue: async () => ({ id: 'email-1' }) } as never,
      { createTranslator: () => ({ t: (key: string) => key }) } as never,
    );

    await service.requestDeletion(
      'unit-1',
      { id: 'user-1', name: 'Admin', email: 'admin@example.org' },
      undefined,
      'en',
      'unit-1',
    );

    expect(captures).toEqual([
      {
        event: POSTHOG_EVENT.ORGANIZATION_UNIT_DELETE,
        userId: 'user-1',
        properties: {
          surface: POSTHOG_SURFACE.BACKOFFICE,
          organization_id: 'org-1',
          organization_unit_id: 'unit-1',
        },
      },
    ]);
  });
});
