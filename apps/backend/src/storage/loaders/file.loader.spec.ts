import { describe, expect, it, mock } from 'bun:test';
import type { FileService } from '../services/file.service';
import { FileLoader } from './file.loader';

describe('FileLoader', () => {
  it('loads many files in one query and maps missing ids to null', async () => {
    const findByIds = mock(async () => [{ id: 'f2' }, { id: 'f1' }]);
    const loader = new FileLoader({ findByIds } as unknown as FileService);

    const [a, b, missing] = await Promise.all([
      loader.fileById.load('f1'),
      loader.fileById.load('f2'),
      loader.fileById.load('f3'),
    ]);

    expect(findByIds).toHaveBeenCalledTimes(1);
    expect(a).toEqual({ id: 'f1' });
    expect(b).toEqual({ id: 'f2' });
    expect(missing).toBeNull();
  });
});
