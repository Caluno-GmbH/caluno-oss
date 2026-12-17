import { createReadStream } from 'node:fs';
import { Inject, Injectable, StreamableFile } from '@nestjs/common';
import {
  type ContractDocumentKind,
  type ContractDocumentLocale,
  type ContractDocumentVersion,
  contractDocumentTimeline,
  currentContractDocumentVersion,
  listContractDocumentFiles,
  pickContractDocumentFile,
  todayInBerlin,
} from './contract-document-files';
import { PRIVACY_POLICY_DIRECTORY } from './legal.service';

export class ContractDocumentNotFoundError extends Error {}

@Injectable()
export class ContractDocumentsService {
  constructor(
    @Inject(PRIVACY_POLICY_DIRECTORY)
    private readonly directory: string,
  ) {}

  timeline(kind: ContractDocumentKind): ContractDocumentVersion[] {
    return contractDocumentTimeline(
      listContractDocumentFiles(this.directory, kind),
    );
  }

  currentVersion(
    kind: ContractDocumentKind,
    now: Date = new Date(),
  ): ContractDocumentVersion | undefined {
    return currentContractDocumentVersion(
      this.timeline(kind),
      todayInBerlin(now),
    );
  }

  stream(
    kind: ContractDocumentKind,
    version: string,
    locale: ContractDocumentLocale,
  ): { file: StreamableFile; fellBack: boolean } {
    const file = pickContractDocumentFile(
      listContractDocumentFiles(this.directory, kind),
      version,
      locale,
    );
    if (!file) {
      throw new ContractDocumentNotFoundError(
        `No ${kind} document for version ${version}`,
      );
    }
    return {
      file: new StreamableFile(createReadStream(file.path), {
        type: 'application/pdf',
        disposition: `inline; filename="${file.filename}"`,
      }),
      // The requested locale has no file yet, so this is the fallback copy.
      fellBack: file.locale !== locale,
    };
  }
}
