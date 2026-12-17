import { FilePurpose } from '../enums';
import {
  DOCUMENT_PREVIEW_MIME_TYPES,
  isMimeTypeAllowed,
  MAX_IMAGE_BYTES,
  PURPOSE_VALIDATION_RULES,
} from './purpose-validation';

const IMAGE_PURPOSES = [
  FilePurpose.ORG_LOGO,
  FilePurpose.ORGANIZATION_LOGO,
  FilePurpose.EVENT_IMAGE,
  FilePurpose.SHIFT_IMAGE,
  FilePurpose.PROFILE_PICTURE,
] as const;

const DOCUMENT_PURPOSES = [
  FilePurpose.REQUIREMENT_DOCUMENT,
  FilePurpose.FORM_DOCUMENT,
] as const;

describe('purpose-validation DOCUMENT visibility', () => {
  it('stores generated contract/timesheet PDFs as private', () => {
    expect(PURPOSE_VALIDATION_RULES[FilePurpose.DOCUMENT].visibility).toBe(
      'private',
    );
  });

  it.each([FilePurpose.DOCUMENT, FilePurpose.EXPORT])(
    'only lets the server create %s files',
    (purpose) => {
      expect(PURPOSE_VALIDATION_RULES[purpose].serverGeneratedOnly).toBe(true);
    },
  );
});

describe('purpose-validation document MIME restrictions', () => {
  it.each(DOCUMENT_PURPOSES)(
    'allows previewable MIME types for %s',
    (purpose) => {
      const rule = PURPOSE_VALIDATION_RULES[purpose];
      for (const mimeType of DOCUMENT_PREVIEW_MIME_TYPES) {
        expect(isMimeTypeAllowed(rule, mimeType)).toBe(true);
      }
    },
  );

  it.each(DOCUMENT_PURPOSES)(
    'rejects non-previewable MIME types for %s',
    (purpose) => {
      const rule = PURPOSE_VALIDATION_RULES[purpose];
      expect(
        isMimeTypeAllowed(
          rule,
          'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        ),
      ).toBe(false);
      expect(
        isMimeTypeAllowed(
          rule,
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        ),
      ).toBe(false);
      expect(isMimeTypeAllowed(rule, 'image/heic')).toBe(false);
      expect(isMimeTypeAllowed(rule, 'image/svg+xml')).toBe(false);
      expect(isMimeTypeAllowed(rule, 'text/plain')).toBe(false);
    },
  );
});

describe('purpose-validation image MIME restrictions', () => {
  it.each(IMAGE_PURPOSES)('rejects non-image MIME types for %s', (purpose) => {
    const rule = PURPOSE_VALIDATION_RULES[purpose];
    expect(isMimeTypeAllowed(rule, 'application/pdf')).toBe(false);
    expect(isMimeTypeAllowed(rule, 'text/plain')).toBe(false);
  });

  it.each(IMAGE_PURPOSES)(
    'allows common image MIME types for %s',
    (purpose) => {
      const rule = PURPOSE_VALIDATION_RULES[purpose];
      expect(isMimeTypeAllowed(rule, 'image/png')).toBe(true);
      expect(isMimeTypeAllowed(rule, 'image/webp')).toBe(true);
      expect(isMimeTypeAllowed(rule, 'image/gif')).toBe(false);
      expect(isMimeTypeAllowed(rule, 'image/jpeg')).toBe(true);
    },
  );
});

describe('purpose-validation image size limit', () => {
  it.each(IMAGE_PURPOSES)('allows images up to 10 MB for %s', (purpose) => {
    expect(PURPOSE_VALIDATION_RULES[purpose].maxByteSize).toBe(MAX_IMAGE_BYTES);
    expect(MAX_IMAGE_BYTES).toBe(10 * 1024 * 1024);
  });

  it('flags exactly the image purposes as images', () => {
    const flagged = Object.entries(PURPOSE_VALIDATION_RULES)
      .filter(([, rule]) => rule.isImage)
      .map(([purpose]) => purpose)
      .sort();
    expect(flagged).toEqual([...IMAGE_PURPOSES].sort());
  });
});

describe('purpose-validation image types', () => {
  it.each(IMAGE_PURPOSES)(
    'allows only JPEG, PNG and WebP for %s',
    (purpose) => {
      const rule = PURPOSE_VALIDATION_RULES[purpose];
      expect(isMimeTypeAllowed(rule, 'image/jpeg')).toBe(true);
      expect(isMimeTypeAllowed(rule, 'image/png')).toBe(true);
      expect(isMimeTypeAllowed(rule, 'image/heic')).toBe(false);
      expect(isMimeTypeAllowed(rule, 'image/heif')).toBe(false);
    },
  );
});

describe('purpose-validation EXPORT rules', () => {
  it('stores exports as private, server-generated CSV files', () => {
    const rule = PURPOSE_VALIDATION_RULES[FilePurpose.EXPORT];

    expect(rule.visibility).toBe('private');
    expect(rule.serverGeneratedOnly).toBe(true);
    expect(rule.requiresOrganizationUnitId).toBe(true);
    expect(isMimeTypeAllowed(rule, 'text/csv')).toBe(true);
    expect(isMimeTypeAllowed(rule, 'application/pdf')).toBe(false);
  });
});
