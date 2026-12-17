import { Parent, ResolveField, Resolver } from '@nestjs/graphql';
import { OrganizationUnitDataService } from '../../organization/organization-unit-data.service';
import type { User } from '../../user/models/user.model';
import {
  hasConfiguredOrgUnitContact,
  orgUnitContactFromEntity,
} from '../membership-request-contact';
import { MembershipRequest } from '../models/membership-request.model';
import { MembershipRequestContact } from '../models/membership-request-contact.model';
import type { MembershipRequestEntity } from '../schemas/membership-request.schema';

type MembershipRequestParent = MembershipRequestEntity & {
  reviewedBy?: User | null;
  organizationUnit?: { id: string } | null;
};

@Resolver(() => MembershipRequest)
export class MembershipRequestFieldResolver {
  constructor(
    private readonly organizationUnitDataService: OrganizationUnitDataService,
  ) {}

  @ResolveField(() => MembershipRequestContact, { nullable: true })
  async contact(
    @Parent() request: MembershipRequestParent,
  ): Promise<MembershipRequestContact | null> {
    const organizationUnitId = request.organizationUnit?.id;
    if (!organizationUnitId) {
      return null;
    }

    const organizationUnit =
      await this.organizationUnitDataService.findById(organizationUnitId);

    // Only the unit's configured contact is exposed. Falling back to the first
    // admin's account email would leak personal data to any requester.
    if (!organizationUnit || !hasConfiguredOrgUnitContact(organizationUnit)) {
      return null;
    }

    return orgUnitContactFromEntity(organizationUnit);
  }
}
