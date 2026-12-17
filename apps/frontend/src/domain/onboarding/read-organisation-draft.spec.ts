import { describe, expect, it } from 'bun:test';
import { readOrganisationDraft } from './read-organisation-draft';

describe('readOrganisationDraft', () => {
  it('keeps name and volunteerCount, trims, drops empty optionals', () => {
    const fd = new FormData();
    fd.set('name', '  Altonaer Lesepaten ');
    fd.set('volunteerCount', '15');
    fd.set('phone', '');
    fd.set('contactEmail', '  kontakt@verein.de ');
    expect(readOrganisationDraft(fd)).toEqual({
      name: 'Altonaer Lesepaten',
      contactEmail: 'kontakt@verein.de',
      volunteerCount: '15',
    });
  });

  it('defaults name to an empty string when absent', () => {
    expect(readOrganisationDraft(new FormData())).toEqual({ name: '' });
  });
});
