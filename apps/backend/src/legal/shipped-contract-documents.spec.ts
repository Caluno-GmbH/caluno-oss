import { join } from 'node:path';
import { getBackendRoot } from './backend-root';
import {
  CONTRACT_DOCUMENT_KINDS,
  contractDocumentTimeline,
  listContractDocumentFiles,
} from './contract-document-files';

// Guards the PDFs actually committed in apps/backend/legal, so a bad file name
// fails CI instead of returning a 500 from the endpoints after deploy.
const directory = join(getBackendRoot(), 'legal');

describe.each(CONTRACT_DOCUMENT_KINDS)('shipped %s documents', (kind) => {
  const files = listContractDocumentFiles(directory, kind);

  it('has a consistent timeline (one valid-from date per version)', () => {
    expect(() => contractDocumentTimeline(files)).not.toThrow();
  });

  it('has a German file for every version, which the locale fallback needs', () => {
    for (const entry of contractDocumentTimeline(files)) {
      expect(entry.locales).toContain('de');
    }
  });

  it('has no two versions taking effect on the same day', () => {
    const dates = contractDocumentTimeline(files).map((e) => e.validFrom);

    expect(new Set(dates).size).toBe(dates.length);
  });
});
