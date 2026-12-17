import { describe, expect, it } from 'bun:test';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  CONTRACT_DOCUMENT_KINDS,
  contractDocumentTimeline,
  currentContractDocumentVersion,
  listContractDocumentFiles,
  parseContractDocumentFilename,
  pickContractDocumentFile,
  todayInBerlin,
} from './contract-document-files';
import { defaultPrivacyPolicyDirectory } from './privacy-policy-files';

const legalDir = (files: string[]) => {
  const dir = mkdtempSync(join(tmpdir(), 'contract-docs-'));
  for (const file of files) {
    writeFileSync(join(dir, file), file);
  }
  return dir;
};

describe('parseContractDocumentFilename', () => {
  it('parses kind, version, valid-from date and locale', () => {
    expect(parseContractDocumentFilename('avv_1.0_2026-12-15_de.pdf')).toEqual({
      kind: 'avv',
      version: '1.0',
      validFrom: '2026-12-15',
      locale: 'de',
      filename: 'avv_1.0_2026-12-15_de.pdf',
    });
  });

  it('ignores other legal documents and malformed names', () => {
    expect(parseContractDocumentFilename('terms_1.0_2026-10-06_de.pdf')).toBe(
      null,
    );
    expect(parseContractDocumentFilename('avv_1.0_de.pdf')).toBeNull();
    expect(
      parseContractDocumentFilename('trial-terms_1.0_2026-12-15_fr.pdf'),
    ).toBeNull();
  });
});

describe('contractDocumentTimeline', () => {
  it('orders versions by valid-from and closes each with the next one', () => {
    const dir = legalDir([
      'trial-terms_1.1_2027-03-01_de.pdf',
      'trial-terms_1.0_2026-12-15_de.pdf',
      'trial-terms_1.0_2026-12-15_en.pdf',
      'avv_1.0_2026-12-15_de.pdf',
    ]);

    expect(
      contractDocumentTimeline(listContractDocumentFiles(dir, 'trial-terms')),
    ).toEqual([
      {
        version: '1.0',
        validFrom: '2026-12-15',
        validUntil: '2027-03-01',
        locales: ['de', 'en'],
      },
      {
        version: '1.1',
        validFrom: '2027-03-01',
        validUntil: null,
        locales: ['de'],
      },
    ]);
  });

  it('rejects a version whose locale files disagree on the valid-from date', () => {
    const dir = legalDir([
      'avv_1.0_2026-12-15_de.pdf',
      'avv_1.0_2026-12-20_en.pdf',
    ]);

    expect(() =>
      contractDocumentTimeline(listContractDocumentFiles(dir, 'avv')),
    ).toThrow(/different valid-from/);
  });
});

describe('currentContractDocumentVersion', () => {
  const timeline = contractDocumentTimeline(
    listContractDocumentFiles(
      legalDir(['avv_1.0_2026-12-15_de.pdf', 'avv_1.1_2027-03-01_de.pdf']),
      'avv',
    ),
  );

  it('picks the newest version already in force', () => {
    expect(
      currentContractDocumentVersion(timeline, '2027-02-28')?.version,
    ).toBe('1.0');
    expect(
      currentContractDocumentVersion(timeline, '2027-03-01')?.version,
    ).toBe('1.1');
  });

  it('returns nothing before the first version takes effect', () => {
    expect(currentContractDocumentVersion(timeline, '2026-12-14')).toBe(
      undefined,
    );
  });
});

describe('pickContractDocumentFile', () => {
  const files = listContractDocumentFiles(
    legalDir([
      'services-and-fees_1.0_2026-12-15_de.pdf',
      'services-and-fees_1.1_2027-01-01_de.pdf',
      'services-and-fees_1.1_2027-01-01_en.pdf',
    ]),
    'services-and-fees',
  );

  it('returns the file for the requested locale', () => {
    expect(pickContractDocumentFile(files, '1.1', 'en')?.filename).toBe(
      'services-and-fees_1.1_2027-01-01_en.pdf',
    );
  });

  it('falls back to German when the locale has no translation', () => {
    expect(pickContractDocumentFile(files, '1.0', 'en')?.filename).toBe(
      'services-and-fees_1.0_2026-12-15_de.pdf',
    );
  });

  it('returns nothing for an unknown version', () => {
    expect(pickContractDocumentFile(files, '9.9', 'de')).toBeUndefined();
  });
});

describe('todayInBerlin', () => {
  it('uses the Berlin calendar day, not UTC', () => {
    expect(todayInBerlin(new Date('2026-12-14T23:30:00Z'))).toBe('2026-12-15');
  });
});

describe('committed legal documents', () => {
  it('ship version 1.0 of every contract document', () => {
    const dir = defaultPrivacyPolicyDirectory();
    for (const kind of CONTRACT_DOCUMENT_KINDS) {
      const timeline = contractDocumentTimeline(
        listContractDocumentFiles(dir, kind),
      );
      expect(timeline[0]?.version).toBe('1.0');
    }
  });
});
