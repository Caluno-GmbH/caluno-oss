import { Int, Parent, ResolveField, Resolver } from '@nestjs/graphql';
import {
  AllowAnonymous,
  Session,
  type UserSession,
} from '@thallesp/nestjs-better-auth';
import { AuthService } from '../../auth/auth.service';
import { PERMISSIONS } from '../../auth/constants';
import { Loader } from '../../graphql/decorators/loader.decorator';
import { RequiredFormRef } from '../../organization/models/organization-unit-required-form.model';
import { RequiredFormRefMapper } from '../../requirement-profile/mappers/required-form-ref.mapper';
import { JoinStatus } from '../../shared/enums/join-status.enum';
import { Shift } from '../../shift/models/shift.model';
import { PublicUserMapper } from '../../user/mappers/public-user.mapper';
import { PublicUser } from '../../user/models/public-user.model';
import { EventInviteStatus } from '../enums';
import { EventService } from '../event.service';
import { Event } from '../models/event.model';
import { EventOrganizationUnit } from '../models/event-organization-unit.model';
import type { EventEntity } from '../schemas/event.schema';
import { EventInviteLoader } from './event-invite.loader';
import { EventInviteCountLoader } from './event-invite-count.loader';
import { EventOrganizationUnitLoader } from './event-organization-unit.loader';
import { EventOrganizerLoader } from './event-organizer.loader';
import { EventRequiredFormsLoader } from './event-required-forms.loader';
import { EventShiftsLoader } from './loader';

@Resolver(() => Event)
export class EventFieldResolver {
  constructor(
    private readonly publicUserMapper: PublicUserMapper,
    private readonly authService: AuthService,
    private readonly eventService: EventService,
    private readonly requiredFormRefMapper: RequiredFormRefMapper,
  ) {}

  @AllowAnonymous()
  @ResolveField(() => PublicUser, { nullable: true })
  async organizer(
    @Parent() event: EventEntity,
    @Session() session: UserSession,
    @Loader(EventOrganizerLoader) loader: EventOrganizerLoader,
  ): Promise<PublicUser | null> {
    if (!session?.user) {
      return null;
    }

    const organizer = await loader.userById.load(event.createdById);
    return this.publicUserMapper.toModel(organizer);
  }

  @AllowAnonymous()
  @ResolveField(() => String, { nullable: true })
  async organizerEmail(
    @Parent() event: EventEntity,
    @Session() session: UserSession,
    @Loader(EventOrganizerLoader) loader: EventOrganizerLoader,
  ): Promise<string | null> {
    if (!session?.user) {
      return null;
    }

    const canViewVolunteers = await this.authService.hasRequiredPermissions(
      session.user.id,
      event.organizationUnitId,
      [PERMISSIONS.VOLUNTEER_VIEW],
    );
    if (!canViewVolunteers) {
      return null;
    }

    const organizer = await loader.userById.load(event.createdById);
    return organizer?.email ?? null;
  }

  @AllowAnonymous()
  @ResolveField(() => Int)
  async shiftsCount(
    @Parent() event: EventEntity,
    @Loader(EventShiftsLoader) loader: EventShiftsLoader,
    @Session() session: UserSession,
  ): Promise<number> {
    return loader.countByEventId.load({
      eventId: event.id,
      userId: session?.user?.id,
    });
  }

  @AllowAnonymous()
  @ResolveField(() => Int)
  async requiredFormsCount(
    @Parent() event: EventEntity,
    @Loader(EventRequiredFormsLoader) loader: EventRequiredFormsLoader,
  ): Promise<number> {
    return loader.countByEventId.load(event.id);
  }

  @AllowAnonymous()
  @ResolveField(() => Int)
  async signedUpCount(
    @Parent() event: EventEntity,
    @Loader(EventInviteCountLoader) loader: EventInviteCountLoader,
  ): Promise<number> {
    return loader.countByEventId.load(event.id);
  }

  /**
   * Full membership-aware join state for the event. Replaces the older
   * `isFollowing` boolean by also surfacing pending/rejected membership.
   */
  @AllowAnonymous()
  @ResolveField(() => JoinStatus)
  async myJoinStatus(
    @Parent() event: EventEntity,
    @Session() session: UserSession,
    @Loader(EventInviteLoader) loader: EventInviteLoader,
  ): Promise<JoinStatus> {
    if (!session?.user) {
      return JoinStatus.NONE;
    }

    const invite = await loader.inviteByEventIdAndUserId.load(
      `${event.id}:${session.user.id}`,
    );

    return this.eventService.resolveEventJoinStatus(
      session.user.id,
      event.organizationUnitId,
      invite,
    );
  }

  @AllowAnonymous()
  @ResolveField(() => EventInviteStatus, { nullable: true })
  async myInviteStatus(
    @Parent() event: EventEntity,
    @Session() session: UserSession,
    @Loader(EventInviteLoader) loader: EventInviteLoader,
  ): Promise<EventInviteStatus | null> {
    if (!session?.user) {
      return null;
    }

    const invite = await loader.inviteByEventIdAndUserId.load(
      `${event.id}:${session.user.id}`,
    );

    return invite?.status ?? null;
  }

  @AllowAnonymous()
  @ResolveField(() => Date, { nullable: true })
  async myInvitedAt(
    @Parent() event: EventEntity,
    @Session() session: UserSession,
    @Loader(EventInviteLoader) loader: EventInviteLoader,
  ): Promise<Date | null> {
    if (!session?.user) {
      return null;
    }
    const invite = await loader.inviteByEventIdAndUserId.load(
      `${event.id}:${session.user.id}`,
    );
    return invite?.createdAt ?? null;
  }

  @AllowAnonymous()
  @ResolveField(() => [Shift])
  async shifts(
    @Parent() event: EventEntity,
    @Loader(EventShiftsLoader) loader: EventShiftsLoader,
    @Session() session: UserSession,
  ): Promise<Shift[]> {
    return loader.shiftsByEventId.load({
      eventId: event.id,
      userId: session?.user?.id,
    });
  }

  @AllowAnonymous()
  @ResolveField(() => String, { nullable: true })
  coverImageUrl(@Parent() event: EventEntity): string | null {
    return event.coverUrl ?? null;
  }

  @AllowAnonymous()
  @ResolveField(() => EventOrganizationUnit, { nullable: true })
  async organizationUnit(
    @Parent() event: EventEntity,
    @Loader(EventOrganizationUnitLoader) loader: EventOrganizationUnitLoader,
  ): Promise<EventOrganizationUnit | null> {
    return loader.organizationUnitById.load(event.organizationUnitId);
  }

  @AllowAnonymous()
  @ResolveField(() => [RequiredFormRef])
  async requiredForms(
    @Parent() event: EventEntity,
    @Loader(EventRequiredFormsLoader) loader: EventRequiredFormsLoader,
  ): Promise<RequiredFormRef[]> {
    const requiredForms = await loader.requiredFormsByEventId.load(event.id);

    return this.requiredFormRefMapper.toArray(requiredForms);
  }
}
