import {
  BadRequestException,
  Controller,
  Get,
  Header,
  NotFoundException,
  Param,
  Res,
  StreamableFile,
  type Type,
} from '@nestjs/common';
import { AllowAnonymous } from '@thallesp/nestjs-better-auth';
import { AllowUnacceptedTerms } from '../terms/guards/allow-unaccepted-terms.decorator';
import {
  CONTRACT_DOCUMENT_KINDS,
  type ContractDocumentKind,
  type ContractDocumentVersion,
  isContractDocumentLocale,
} from './contract-document-files';
import {
  ContractDocumentNotFoundError,
  ContractDocumentsService,
} from './contract-documents.service';

const REVALIDATE_CACHE_CONTROL = 'public, max-age=0, must-revalidate';
const IMMUTABLE_CACHE_CONTROL = 'public, max-age=31536000, immutable';

type HeaderSink = { setHeader(name: string, value: string): unknown };

export function contractDocumentController(
  kind: ContractDocumentKind,
): Type<unknown> {
  @Controller(`legal/${kind}`)
  class ContractDocumentController {
    constructor(readonly documents: ContractDocumentsService) {}

    @Get('versions')
    @AllowAnonymous()
    @AllowUnacceptedTerms()
    @Header('Cache-Control', 'no-store')
    versions(): ContractDocumentVersion[] {
      return this.documents.timeline(kind);
    }

    @Get('current/:locale')
    @AllowAnonymous()
    @AllowUnacceptedTerms()
    @Header('Cache-Control', REVALIDATE_CACHE_CONTROL)
    current(@Param('locale') locale: string): StreamableFile {
      const current = this.documents.currentVersion(kind);
      if (!current) {
        throw new NotFoundException(`No ${kind} version is in force yet`);
      }
      return this.stream(current.version, locale).file;
    }

    @Get(':version/:locale')
    @AllowAnonymous()
    @AllowUnacceptedTerms()
    version(
      @Param('version') version: string,
      @Param('locale') locale: string,
      @Res({ passthrough: true }) res: HeaderSink,
    ): StreamableFile {
      const { file, fellBack } = this.stream(version, locale);
      // A fallback copy must not be pinned: the real locale file may still
      // be added to this version, and caches would keep serving the fallback.
      res.setHeader(
        'Cache-Control',
        fellBack ? REVALIDATE_CACHE_CONTROL : IMMUTABLE_CACHE_CONTROL,
      );
      return file;
    }

    private stream(
      version: string,
      locale: string,
    ): { file: StreamableFile; fellBack: boolean } {
      if (!isContractDocumentLocale(locale)) {
        throw new BadRequestException('Unsupported locale');
      }
      try {
        return this.documents.stream(kind, version, locale);
      } catch (error) {
        if (error instanceof ContractDocumentNotFoundError) {
          throw new NotFoundException(error.message);
        }
        throw error;
      }
    }
  }

  Object.defineProperty(ContractDocumentController, 'name', {
    value: `${kind.replace(/(^|-)(\w)/g, (_, __, c: string) => c.toUpperCase())}Controller`,
  });
  return ContractDocumentController;
}

export const CONTRACT_DOCUMENT_CONTROLLERS = CONTRACT_DOCUMENT_KINDS.map(
  contractDocumentController,
);
