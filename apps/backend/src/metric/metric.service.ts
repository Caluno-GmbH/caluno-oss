import { Inject, Injectable } from '@nestjs/common';
import type { Database } from '../database/database.module';
import { DATABASE_CONNECTION } from '../database/database-connection';
import * as schema from '../database/schema';
import type { MetricKey } from './metric-key';

/** Writes platform-wide, append-only metric snapshots. */
@Injectable()
export class MetricService {
  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly db: Database,
  ) {}

  /** Appends one row per entry; all rows share `recordedAt` (default: now). */
  async record(
    values: Partial<Record<MetricKey, number>>,
    recordedAt: Date = new Date(),
  ): Promise<void> {
    const rows = Object.entries(values).map(([key, value]) => ({
      recordedAt,
      key,
      value,
    }));
    if (rows.length === 0) {
      return;
    }
    await this.db.insert(schema.metrics).values(rows);
  }
}
