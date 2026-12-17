jest.mock('nanoid', () => ({
  customAlphabet: () => () => 'abcdefghijkl',
}));

jest.mock('@thallesp/nestjs-better-auth', () => ({
  AllowAnonymous: () => jest.fn(),
  Session: () => jest.fn(),
}));

import type { UserSession } from '@thallesp/nestjs-better-auth';
import { PublicUserMapper } from '../../user/mappers/public-user.mapper';
import type { EventEntity } from '../schemas/event.schema';
import { EventFieldResolver } from './event-field.resolver';
import type { EventInviteLoader } from './event-invite.loader';

const event = (overrides: Partial<EventEntity> = {}): EventEntity =>
  ({ id: 'event-1', organizationUnitId: 'org-1', ...overrides }) as EventEntity;

const newResolver = (overrides: { hasRequiredPermissions?: jest.Mock } = {}) =>
  new EventFieldResolver(
    new PublicUserMapper(),
    {
      hasRequiredPermissions:
        overrides.hasRequiredPermissions ?? jest.fn().mockResolvedValue(false),
    } as never,
    {} as never,
    {} as never,
  );

describe('EventFieldResolver', () => {
  describe('organizer / organizerEmail', () => {
    const organizerEntity = {
      id: 'user-9',
      name: 'Org Anizer',
      email: 'organizer@example.org',
      image: null,
      checkInId: 'check-in-1',
      locale: 'de',
    };
    const loader = {
      userById: { load: jest.fn().mockResolvedValue(organizerEntity) },
    } as never;
    const session = { user: { id: 'user-1' } } as UserSession;

    it('returns only id, name and image for the organizer', async () => {
      const result = await newResolver().organizer(event(), session, loader);

      expect(result).toEqual({ id: 'user-9', name: 'Org Anizer', image: null });
      expect(result).not.toHaveProperty('email');
      expect(result).not.toHaveProperty('checkInId');
    });

    it('returns no organizer for anonymous callers', async () => {
      const result = await newResolver().organizer(
        event(),
        null as unknown as UserSession,
        loader,
      );

      expect(result).toBeNull();
    });

    it('hides the organizer email without volunteer:view in the unit', async () => {
      const hasRequiredPermissions = jest.fn().mockResolvedValue(false);
      const result = await newResolver({
        hasRequiredPermissions,
      }).organizerEmail(event(), session, loader);

      expect(result).toBeNull();
      expect(hasRequiredPermissions).toHaveBeenCalledWith('user-1', 'org-1', [
        'volunteer:view',
      ]);
    });

    it('returns the organizer email with volunteer:view in the unit', async () => {
      const result = await newResolver({
        hasRequiredPermissions: jest.fn().mockResolvedValue(true),
      }).organizerEmail(event(), session, loader);

      expect(result).toBe('organizer@example.org');
    });
  });

  describe('myInvitedAt', () => {
    it('returns null without loading when there is no session user', async () => {
      const resolver = newResolver();
      const load = jest.fn();
      const loader = {
        inviteByEventIdAndUserId: { load },
      } as unknown as EventInviteLoader;

      const result = await resolver.myInvitedAt(
        event({ id: 'event-1' }),
        null as unknown as UserSession,
        loader,
      );

      expect(result).toBeNull();
      expect(load).not.toHaveBeenCalled();
    });

    it('returns null when the user has no invite for the event', async () => {
      const resolver = newResolver();
      const load = jest.fn().mockResolvedValue(null);
      const loader = {
        inviteByEventIdAndUserId: { load },
      } as unknown as EventInviteLoader;
      const session = { user: { id: 'user-1' } } as UserSession;

      const result = await resolver.myInvitedAt(
        event({ id: 'event-1' }),
        session,
        loader,
      );

      expect(result).toBeNull();
      expect(load).toHaveBeenCalledWith('event-1:user-1');
    });

    it('returns the invite createdAt for an invited user', async () => {
      const resolver = newResolver();
      const createdAt = new Date('2026-08-12T10:00:00Z');
      const load = jest.fn().mockResolvedValue({ createdAt });
      const loader = {
        inviteByEventIdAndUserId: { load },
      } as unknown as EventInviteLoader;
      const session = { user: { id: 'user-1' } } as UserSession;

      const result = await resolver.myInvitedAt(
        event({ id: 'event-1' }),
        session,
        loader,
      );

      expect(result).toEqual(createdAt);
    });
  });

  describe('myInviteStatus', () => {
    it('returns null without loading when there is no session user', async () => {
      const resolver = newResolver();
      const load = jest.fn();
      const loader = {
        inviteByEventIdAndUserId: { load },
      } as unknown as EventInviteLoader;

      const result = await resolver.myInviteStatus(
        event({ id: 'event-1' }),
        null as unknown as UserSession,
        loader,
      );

      expect(result).toBeNull();
      expect(load).not.toHaveBeenCalled();
    });

    it('returns the raw invite status for the current user', async () => {
      const resolver = newResolver();
      const load = jest
        .fn()
        .mockResolvedValue({ status: 'VOLUNTEER_CANCELLED' });
      const loader = {
        inviteByEventIdAndUserId: { load },
      } as unknown as EventInviteLoader;
      const session = { user: { id: 'user-1' } } as UserSession;

      const result = await resolver.myInviteStatus(
        event({ id: 'event-1' }),
        session,
        loader,
      );

      expect(result).toBe('VOLUNTEER_CANCELLED');
      expect(load).toHaveBeenCalledWith('event-1:user-1');
    });
  });
});
