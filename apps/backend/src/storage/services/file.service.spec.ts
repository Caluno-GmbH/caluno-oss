import { beforeEach, describe, expect, it, mock } from 'bun:test';
import { ForbiddenException } from '@nestjs/common';
import { PERMISSIONS } from '../../auth/constants';
import { MAX_IMAGE_BYTES } from '../constants/purpose-validation';
import { FilePurpose, FileStatus, FileVisibility } from '../enums';
import { FileService } from './file.service';
import {
  type FileDownloadPolicy,
  FileDownloadPolicyRegistry,
} from './file-download-policy.registry';

type FileRow = {
  id: string;
  storageKey: string;
  visibility: FileVisibility;
  purpose: FilePurpose;
  status: FileStatus;
  publicUrl: string | null;
  organizationUnitId: string | null;
  uploadedByUserId: string;
  filename: string;
};

function buildService(
  overrides: {
    file?: FileRow;
    policy?: FileDownloadPolicy;
    hasPermission?: (userId: string, unitId: string, keys: string[]) => boolean;
  } = {},
) {
  const file: FileRow = overrides.file ?? {
    id: 'file-1',
    storageKey: 'private/unit-1/user-uploader/abc-doc.pdf',
    visibility: FileVisibility.PRIVATE,
    purpose: FilePurpose.DOCUMENT,
    status: FileStatus.UPLOADED,
    publicUrl: null,
    organizationUnitId: 'unit-1',
    uploadedByUserId: 'user-uploader',
    filename: 'abc-doc.pdf',
  };

  const s3 = {
    isConfigured: () => true,
    createPresignedDownloadUrl: mock(() =>
      Promise.resolve('https://signed.example/get'),
    ),
    getObjectBytes: mock(() => Promise.resolve(Buffer.from('%PDF'))),
    buildPublicUrl: (key: string) => `https://public.example/${key}`,
  };

  const authService = {
    hasRequiredPermissions: mock(
      (userId: string, unitId: string, keys: string[]) =>
        Promise.resolve(
          overrides.hasPermission?.(userId, unitId, keys) ?? false,
        ),
    ),
  };

  const db = {
    query: {
      files: {
        findFirst: () => Promise.resolve(file),
      },
    },
  };

  const registry = new FileDownloadPolicyRegistry();
  if (overrides.policy) registry.register(overrides.policy);

  const service = new FileService(
    db as never,
    s3 as never,
    authService as never,
    { capture: () => undefined } as never,
    registry,
  );

  return { service, s3, authService, file, registry };
}

describe('FileService download authz', () => {
  beforeEach(() => {
    mock.restore();
  });

  it('delegates DOCUMENT downloads to the registered policy', async () => {
    const canDownload = mock(() => Promise.resolve(true));
    const { service, s3 } = buildService({
      policy: { purpose: FilePurpose.DOCUMENT, canDownload },
    });

    const result = await service.presignDownload('volunteer-1', 'file-1');

    expect(result.downloadUrl).toBe('https://signed.example/get');
    expect(canDownload).toHaveBeenCalled();
    expect(s3.createPresignedDownloadUrl).toHaveBeenCalled();
  });

  it('rejects when the registered policy denies', async () => {
    const { service } = buildService({
      policy: {
        purpose: FilePurpose.DOCUMENT,
        canDownload: () => Promise.resolve(false),
      },
    });

    await expect(
      service.presignDownload('stranger', 'file-1'),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('never returns a permanent public URL when the policy opts out', async () => {
    const { service, s3 } = buildService({
      policy: {
        purpose: FilePurpose.DOCUMENT,
        neverPublicUrl: true,
        canDownload: () => Promise.resolve(true),
      },
      file: {
        id: 'file-1',
        storageKey: 'public/unit-1/document/abc-doc.pdf',
        visibility: FileVisibility.PUBLIC,
        purpose: FilePurpose.DOCUMENT,
        status: FileStatus.UPLOADED,
        publicUrl: 'https://public.example/public/unit-1/document/abc-doc.pdf',
        organizationUnitId: 'unit-1',
        uploadedByUserId: 'volunteer-1',
        filename: 'abc-doc.pdf',
      },
    });

    const result = await service.presignDownload('volunteer-1', 'file-1');

    expect(result.downloadUrl).toBe('https://signed.example/get');
    expect(s3.createPresignedDownloadUrl).toHaveBeenCalled();
  });

  it('presignDownload for EXPORT allows a caller with an export permission', async () => {
    const { service } = buildService({
      file: {
        id: 'file-1',
        storageKey: 'private/unit-1/user-uploader/export.csv',
        visibility: FileVisibility.PRIVATE,
        purpose: FilePurpose.EXPORT,
        status: FileStatus.UPLOADED,
        publicUrl: null,
        organizationUnitId: 'unit-1',
        uploadedByUserId: 'user-uploader',
        filename: 'export.csv',
      },
      hasPermission: (_userId, _unitId, keys) =>
        keys.includes(PERMISSIONS.SHIFT_EDIT),
    });

    const result = await service.presignDownload('actor-1', 'file-1', 'unit-1');

    expect(result.downloadUrl).toBe('https://signed.example/get');
  });

  it('presignDownload for EXPORT rejects a caller without export permissions', async () => {
    const { service } = buildService({
      file: {
        id: 'file-1',
        storageKey: 'private/unit-1/user-uploader/export.csv',
        visibility: FileVisibility.PRIVATE,
        purpose: FilePurpose.EXPORT,
        status: FileStatus.UPLOADED,
        publicUrl: null,
        organizationUnitId: 'unit-1',
        uploadedByUserId: 'user-uploader',
        filename: 'export.csv',
      },
      hasPermission: () => false,
    });

    await expect(
      service.presignDownload('actor-1', 'file-1', 'unit-1'),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('presignDownload for a USERS export requires volunteer:edit', async () => {
    const { service } = buildService({
      file: {
        id: 'file-1',
        storageKey: 'private/unit-1/user-uploader/users-export.csv',
        visibility: FileVisibility.PRIVATE,
        purpose: FilePurpose.EXPORT,
        status: FileStatus.UPLOADED,
        publicUrl: null,
        organizationUnitId: 'unit-1',
        uploadedByUserId: 'user-uploader',
        filename: 'users-Lesepaten-export-20261118-1200.csv',
      },
      hasPermission: (_userId, _unitId, keys) =>
        keys.includes(PERMISSIONS.SHIFT_EDIT),
    });

    await expect(
      service.presignDownload('actor-1', 'file-1', 'unit-1'),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('presignDownload for a USERS export allows volunteer:edit', async () => {
    const { service } = buildService({
      file: {
        id: 'file-1',
        storageKey: 'private/unit-1/user-uploader/users-export.csv',
        visibility: FileVisibility.PRIVATE,
        purpose: FilePurpose.EXPORT,
        status: FileStatus.UPLOADED,
        publicUrl: null,
        organizationUnitId: 'unit-1',
        uploadedByUserId: 'user-uploader',
        filename: 'users-Lesepaten-export-20261118-1200.csv',
      },
      hasPermission: (_userId, _unitId, keys) =>
        keys.includes(PERMISSIONS.VOLUNTEER_EDIT),
    });

    const result = await service.presignDownload('actor-1', 'file-1', 'unit-1');

    expect(result.downloadUrl).toBe('https://signed.example/get');
  });

  it('presignDownload for a SHIFTS export rejects a volunteer-only caller', async () => {
    const { service } = buildService({
      file: {
        id: 'file-1',
        storageKey: 'private/unit-1/user-uploader/shifts-export.csv',
        visibility: FileVisibility.PRIVATE,
        purpose: FilePurpose.EXPORT,
        status: FileStatus.UPLOADED,
        publicUrl: null,
        organizationUnitId: 'unit-1',
        uploadedByUserId: 'user-uploader',
        filename: 'shifts-Lesepaten-export-20261118-1200.csv',
      },
      hasPermission: (_userId, _unitId, keys) =>
        keys.includes(PERMISSIONS.VOLUNTEER_EDIT),
    });

    await expect(
      service.presignDownload('actor-1', 'file-1', 'unit-1'),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('presignDownload for an untyped legacy export keeps either permission', async () => {
    const { service } = buildService({
      file: {
        id: 'file-1',
        storageKey: 'private/unit-1/user-uploader/export.csv',
        visibility: FileVisibility.PRIVATE,
        purpose: FilePurpose.EXPORT,
        status: FileStatus.UPLOADED,
        publicUrl: null,
        organizationUnitId: 'unit-1',
        uploadedByUserId: 'user-uploader',
        filename: 'export.csv',
      },
      hasPermission: (_userId, _unitId, keys) =>
        keys.includes(PERMISSIONS.SHIFT_EDIT),
    });

    const result = await service.presignDownload('actor-1', 'file-1', 'unit-1');

    expect(result.downloadUrl).toBe('https://signed.example/get');
  });

  it('presignDownload for EXPORT rejects a caller from another unit', async () => {
    const { service } = buildService({
      file: {
        id: 'file-1',
        storageKey: 'private/unit-1/user-uploader/export.csv',
        visibility: FileVisibility.PRIVATE,
        purpose: FilePurpose.EXPORT,
        status: FileStatus.UPLOADED,
        publicUrl: null,
        organizationUnitId: 'unit-1',
        uploadedByUserId: 'user-uploader',
        filename: 'export.csv',
      },
      hasPermission: () => true,
    });

    await expect(
      service.presignDownload('actor-1', 'file-1', 'unit-2'),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });
});

describe('FileService completeUpload failures', () => {
  function build(object: { contentLength: number; contentType: string }) {
    const file = {
      id: 'file-1',
      storageKey: 'public/unit-1/user-1/abc-logo.png',
      visibility: FileVisibility.PUBLIC,
      purpose: FilePurpose.ORG_LOGO,
      status: FileStatus.PENDING,
      mimeType: object.contentType,
      uploadedByUserId: 'user-1',
    };
    const where = mock(() => Promise.resolve());
    const s3 = {
      headObject: mock(() => Promise.resolve(object)),
      getObjectBytes: mock(() => Promise.resolve(Buffer.from('not an image'))),
      deleteObject: mock(() => Promise.resolve()),
    };
    const db = {
      query: { files: { findFirst: () => Promise.resolve(file) } },
      update: () => ({ set: () => ({ where }) }),
    };
    const service = new FileService(
      db as never,
      s3 as never,
      {} as never,
      { capture: () => undefined } as never,
      new FileDownloadPolicyRegistry(),
    );
    return { service, s3, file };
  }

  it('deletes the object when the size is invalid', async () => {
    const { service, s3, file } = build({
      contentLength: MAX_IMAGE_BYTES + 1,
      contentType: 'image/png',
    });
    await expect(service.completeUpload('user-1', file.id)).rejects.toThrow(
      'size is invalid',
    );
    expect(s3.deleteObject).toHaveBeenCalledWith(file.storageKey);
  });

  it('deletes the object when the MIME type is invalid', async () => {
    const { service, s3, file } = build({
      contentLength: 1000,
      contentType: 'image/heic',
    });
    await expect(service.completeUpload('user-1', file.id)).rejects.toThrow(
      'MIME type is invalid',
    );
    expect(s3.deleteObject).toHaveBeenCalledWith(file.storageKey);
  });

  it('deletes the object when the image cannot be processed', async () => {
    const { service, s3, file } = build({
      contentLength: 1000,
      contentType: 'image/png',
    });
    await expect(service.completeUpload('user-1', file.id)).rejects.toThrow(
      'could not be processed',
    );
    expect(s3.deleteObject).toHaveBeenCalledWith(file.storageKey);
  });

  it('still reports the original error when deletion fails', async () => {
    const { service, s3, file } = build({
      contentLength: 1000,
      contentType: 'image/heic',
    });
    s3.deleteObject.mockImplementation(() => Promise.reject(new Error('boom')));
    await expect(service.completeUpload('user-1', file.id)).rejects.toThrow(
      'MIME type is invalid',
    );
  });
});

describe('FileService presignUpload', () => {
  it.each([FilePurpose.DOCUMENT, FilePurpose.EXPORT])(
    'rejects a client presign for server-generated %s files',
    async (purpose) => {
      const { service, s3 } = buildService();
      const createPresignedUploadUrl = mock(() =>
        Promise.resolve('https://signed.example/put'),
      );
      Object.assign(s3, { createPresignedUploadUrl });

      await expect(
        service.presignUpload('user-1', {
          purpose,
          filename: 'contract.pdf',
          mimeType: 'application/pdf',
          byteSize: 1024,
          organizationUnitId: 'unit-1',
        }),
      ).rejects.toThrow('This file purpose is generated server-side');
      expect(createPresignedUploadUrl).not.toHaveBeenCalled();
    },
  );
});
