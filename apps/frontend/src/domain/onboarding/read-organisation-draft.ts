import type { OrganisationDraft } from './draft';

const OPTIONAL_FIELDS: (keyof OrganisationDraft)[] = [
  'description',
  'logoFileId',
  'contactEmail',
  'phone',
  'websiteUrl',
  'street',
  'zipCode',
  'city',
  'volunteerCount',
];

function read(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === 'string' ? value.trim() : '';
}

export function readOrganisationDraft(formData: FormData): OrganisationDraft {
  const draft: OrganisationDraft = { name: read(formData, 'name') };
  for (const field of OPTIONAL_FIELDS) {
    const value = read(formData, field);
    if (value) draft[field] = value;
  }
  return draft;
}
