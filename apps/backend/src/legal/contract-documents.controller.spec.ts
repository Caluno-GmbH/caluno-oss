import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { PATH_METADATA } from '@nestjs/common/constants';
import { ALLOW_UNACCEPTED_TERMS_KEY } from '../terms/guards/allow-unaccepted-terms.decorator';
import { contractDocumentController } from './contract-documents.controller';
import { ContractDocumentsService } from './contract-documents.service';

type Controller = {
  versions(): unknown;
  current(locale: string): { getHeaders(): { disposition?: string } };
  version(
    version: string,
    locale: string,
    res: { setHeader(name: string, value: string): void },
  ): { getHeaders(): { disposition?: string } };
};

const recordHeaders = () => {
  const headers: Record<string, string> = {};
  return {
    headers,
    res: {
      setHeader: (name: string, value: string) => {
        headers[name] = value;
      },
    },
  };
};

const controllerFor = (files: string[]) => {
  const dir = mkdtempSync(join(tmpdir(), 'contract-docs-controller-'));
  for (const file of files) {
    writeFileSync(join(dir, file), file);
  }
  const Ctor = contractDocumentController('trial-terms') as new (
    service: ContractDocumentsService,
  ) => Controller;
  return { Ctor, controller: new Ctor(new ContractDocumentsService(dir)) };
};

describe('contractDocumentController', () => {
  it('mounts under /legal/<kind> with a readable class name', () => {
    const { Ctor } = controllerFor([]);

    expect(Reflect.getMetadata(PATH_METADATA, Ctor)).toBe('legal/trial-terms');
    expect(Ctor.name).toBe('TrialTermsController');
  });

  it('streams a version by number, falling back to German', () => {
    const { controller } = controllerFor(['trial-terms_1.0_2026-12-15_de.pdf']);

    const { res } = recordHeaders();

    expect(
      controller.version('1.0', 'en', res).getHeaders().disposition,
    ).toContain('trial-terms_1.0_2026-12-15_de.pdf');
  });

  it('pins a version for a year when the requested locale file exists', () => {
    const { controller } = controllerFor(['trial-terms_1.0_2026-12-15_de.pdf']);
    const { res, headers } = recordHeaders();

    controller.version('1.0', 'de', res);

    expect(headers['Cache-Control']).toBe(
      'public, max-age=31536000, immutable',
    );
  });

  it('does not pin the German fallback, so a later locale file takes over', () => {
    const { controller } = controllerFor(['trial-terms_1.0_2026-12-15_de.pdf']);
    const { res, headers } = recordHeaders();

    controller.version('1.0', 'en', res);

    expect(headers['Cache-Control']).toBe('public, max-age=0, must-revalidate');
  });

  it('streams the version in force for current', () => {
    const { controller } = controllerFor(['trial-terms_1.0_2000-01-01_de.pdf']);

    expect(controller.current('de').getHeaders().disposition).toContain(
      'trial-terms_1.0_2000-01-01_de.pdf',
    );
  });

  it('404s current while no version is in force yet', () => {
    const { controller } = controllerFor(['trial-terms_1.0_2999-01-01_de.pdf']);

    expect(() => controller.current('de')).toThrow(NotFoundException);
  });

  it('rejects unknown locales and versions', () => {
    const { controller } = controllerFor(['trial-terms_1.0_2000-01-01_de.pdf']);

    const { res } = recordHeaders();

    expect(() => controller.version('1.0', 'fr', res)).toThrow(
      BadRequestException,
    );
    expect(() => controller.version('2.0', 'de', res)).toThrow(
      NotFoundException,
    );
  });

  it('lists the version timeline', () => {
    const { controller } = controllerFor(['trial-terms_1.0_2000-01-01_de.pdf']);

    expect(controller.versions()).toEqual([
      {
        version: '1.0',
        validFrom: '2000-01-01',
        validUntil: null,
        locales: ['de'],
      },
    ]);
  });

  it('is reachable anonymously and by users with unaccepted terms', () => {
    const { Ctor } = controllerFor([]);
    for (const name of ['versions', 'current', 'version'] as const) {
      const handler = Ctor.prototype[name];
      expect(Reflect.getMetadata('PUBLIC', handler)).toBe(true);
      expect(Reflect.getMetadata(ALLOW_UNACCEPTED_TERMS_KEY, handler)).toBe(
        true,
      );
    }
  });
});
