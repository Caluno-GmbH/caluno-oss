import { describe, expect, it } from 'bun:test';
import * as schema from '../database/schema';
import { MetricService } from './metric.service';

function build() {
  const calls: { table: unknown; rows: unknown }[] = [];
  const db = {
    insert: (table: unknown) => ({
      values: async (rows: unknown) => {
        calls.push({ table, rows });
      },
    }),
  };
  return { service: new MetricService(db as never), calls };
}

describe('MetricService', () => {
  it('inserts one row per metric with a shared timestamp', async () => {
    const { service, calls } = build();
    const recordedAt = new Date('2026-12-11T10:00:00Z');

    await service.record({ userAccounts: 7, plannedHoursPast: 9 }, recordedAt);

    expect(calls).toEqual([
      {
        table: schema.metrics,
        rows: [
          { recordedAt, key: 'userAccounts', value: 7 },
          { recordedAt, key: 'plannedHoursPast', value: 9 },
        ],
      },
    ]);
  });

  it('defaults recordedAt to now', async () => {
    const { service, calls } = build();

    await service.record({ userAccounts: 1 });

    const rows = calls[0]?.rows as { recordedAt: Date }[];
    expect(rows[0]?.recordedAt).toBeInstanceOf(Date);
  });

  it('skips the insert when there is nothing to record', async () => {
    const { service, calls } = build();

    await service.record({});

    expect(calls).toEqual([]);
  });
});
