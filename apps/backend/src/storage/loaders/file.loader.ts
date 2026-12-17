import { Injectable, Scope } from '@nestjs/common';
import DataLoader from 'dataloader';
import { RegisterLoader } from '../../graphql/interceptors';
import type { FileEntity } from '../schemas/file.schema';
import { FileService } from '../services/file.service';

/** Batches the per-field file lookups of one GraphQL request into one query. */
@RegisterLoader()
@Injectable({ scope: Scope.REQUEST })
export class FileLoader {
  constructor(private readonly fileService: FileService) {}

  public readonly fileById = new DataLoader<string, FileEntity | null>(
    async (ids) => {
      const files = await this.fileService.findByIds([...ids]);
      const byId = new Map(files.map((file) => [file.id, file]));
      return ids.map((id) => byId.get(id) ?? null);
    },
  );
}
