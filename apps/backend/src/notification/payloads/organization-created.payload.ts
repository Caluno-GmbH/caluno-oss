export interface OrganizationCreatedPayload {
  organizationUnitId: string;
  organizationName: string;
  userId: string;
  isFirstOrganization: boolean;
  estimatedVolunteerCount: number | null;
}
