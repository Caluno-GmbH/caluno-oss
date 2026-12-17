import {
  index,
  numeric,
  snakeCase,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';
import { idColumn } from '../../database/database-columns';

/** Append-only platform-wide metric snapshots (not tenant-scoped). */
export const metrics = snakeCase.table(
  'metrics',
  {
    ...idColumn,
    recordedAt: timestamp('recorded_at').defaultNow().notNull(),
    key: text('key').notNull(),
    value: numeric('value', { mode: 'number' }).notNull(),
  },
  (table) => [
    index('idx_metrics_key_recorded_at').on(table.key, table.recordedAt),
  ],
);

export type MetricEntity = typeof metrics.$inferSelect;
export type MetricInsert = typeof metrics.$inferInsert;
