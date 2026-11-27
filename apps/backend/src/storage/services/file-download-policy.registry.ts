import { Injectable } from '@nestjs/common';
import { FilePurpose } from '../enums';
import type { FileEntity } from '../schemas/file.schema';

/**
 * Extension point for purposes whose download authorization is owned outside
 * core (e.g. EE accounting documents). Core `FileService` delegates to the
 * policy registered for a file's purpose; purposes without a policy use the
 * generic core rules.
 */
export interface FileDownloadPolicy {
  purpose: FilePurpose;
  /**
   * When true, `FileService.presignDownload` never returns a permanent public
   * URL for this purpose, even for legacy rows stored as public.
   */
  neverPublicUrl?: boolean;
  canDownload(
    userId: string,
    file: FileEntity,
    organizationUnitId?: string | null,
  ): Promise<boolean>;
}

@Injectable()
export class FileDownloadPolicyRegistry {
  private readonly policies = new Map<FilePurpose, FileDownloadPolicy>();

  register(policy: FileDownloadPolicy): void {
    this.policies.set(policy.purpose, policy);
  }

  get(purpose: FilePurpose): FileDownloadPolicy | undefined {
    return this.policies.get(purpose);
  }
}
