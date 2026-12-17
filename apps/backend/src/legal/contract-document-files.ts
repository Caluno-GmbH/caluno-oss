import { readdirSync } from 'node:fs';
import { join } from 'node:path';

export const CONTRACT_DOCUMENT_KINDS = [
  'trial-terms',
  'avv',
  'services-and-fees',
] as const;

export type ContractDocumentKind = (typeof CONTRACT_DOCUMENT_KINDS)[number];

export type ContractDocumentLocale = 'en' | 'de';

const FALLBACK_LOCALE: ContractDocumentLocale = 'de';

const FILENAME_PATTERN =
  /^(trial-terms|avv|services-and-fees)_(\d+\.\d+)_(\d{4}-\d{2}-\d{2})_(en|de)\.pdf$/;

export type ContractDocumentFile = {
  kind: ContractDocumentKind;
  version: string;
  validFrom: string;
  locale: ContractDocumentLocale;
  filename: string;
  path: string;
};

export type ContractDocumentVersion = {
  version: string;
  validFrom: string;
  validUntil: string | null;
  locales: ContractDocumentLocale[];
};

export function isContractDocumentLocale(
  value: string,
): value is ContractDocumentLocale {
  return value === 'en' || value === 'de';
}

export function parseContractDocumentFilename(
  filename: string,
): Omit<ContractDocumentFile, 'path'> | null {
  const match = filename.match(FILENAME_PATTERN);
  if (!match) {
    return null;
  }
  const [, kind, version, validFrom, locale] = match;
  return {
    kind: kind as ContractDocumentKind,
    version,
    validFrom,
    locale: locale as ContractDocumentLocale,
    filename,
  };
}

export function listContractDocumentFiles(
  directory: string,
  kind: ContractDocumentKind,
): ContractDocumentFile[] {
  return readdirSync(directory, { withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => parseContractDocumentFilename(entry.name))
    .filter(
      (parsed): parsed is Omit<ContractDocumentFile, 'path'> =>
        parsed?.kind === kind,
    )
    .map((parsed) => ({ ...parsed, path: join(directory, parsed.filename) }));
}

export function contractDocumentTimeline(
  files: ContractDocumentFile[],
): ContractDocumentVersion[] {
  const byVersion = new Map<string, ContractDocumentFile[]>();
  for (const file of files) {
    byVersion.set(file.version, [...(byVersion.get(file.version) ?? []), file]);
  }

  const versions = [...byVersion.entries()]
    .map(([version, group]) => {
      const validFrom = group.map((file) => file.validFrom).sort()[0];
      if (group.some((file) => file.validFrom !== validFrom)) {
        throw new Error(
          `Version ${version} has locale files with different valid-from dates`,
        );
      }
      return {
        version,
        validFrom,
        locales: group.map((file) => file.locale).sort(),
      };
    })
    .sort((a, b) => a.validFrom.localeCompare(b.validFrom));

  return versions.map((entry, index) => ({
    ...entry,
    validUntil: versions[index + 1]?.validFrom ?? null,
  }));
}

export function currentContractDocumentVersion(
  timeline: ContractDocumentVersion[],
  today: string,
): ContractDocumentVersion | undefined {
  return timeline.filter((entry) => entry.validFrom <= today).at(-1);
}

export function pickContractDocumentFile(
  files: ContractDocumentFile[],
  version: string,
  locale: ContractDocumentLocale,
): ContractDocumentFile | undefined {
  const forVersion = files.filter((file) => file.version === version);
  return (
    forVersion.find((file) => file.locale === locale) ??
    forVersion.find((file) => file.locale === FALLBACK_LOCALE)
  );
}

export function todayInBerlin(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Berlin',
  }).format(now);
}
