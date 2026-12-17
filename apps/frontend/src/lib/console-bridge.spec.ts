import { describe, expect, it } from 'bun:test';
import { createPinoLogger } from '@repo/observability';
import {
  type BridgeLogger,
  type BridgeTarget,
  installConsoleBridge,
} from './console-bridge';

function makeTarget(calls: string[]): BridgeTarget {
  const record =
    (method: string) =>
    (...args: unknown[]) => {
      calls.push(`${method}:${args.join(' ')}`);
    };
  return {
    log: record('log'),
    info: record('info'),
    debug: record('debug'),
    warn: record('warn'),
    error: record('error'),
  };
}

function setup() {
  const lines: string[] = [];
  const logger = createPinoLogger({
    service: 'test',
    nodeEnv: 'production',
    logLevel: 'debug',
    stream: { write: (line) => void lines.push(line) },
  });
  const original: string[] = [];
  const fake = makeTarget(original);
  installConsoleBridge(logger, fake);
  const records = () =>
    lines.map((line) => JSON.parse(line) as Record<string, unknown>);
  return { records, original, fake, logger };
}

describe('installConsoleBridge', () => {
  it('maps console methods to logger levels', () => {
    const { records, fake } = setup();
    fake.log('a');
    fake.info('b');
    fake.debug('c');
    fake.warn('d');
    fake.error('e');
    expect(records().map((r) => [r.level, r.msg])).toEqual([
      ['info', 'a'],
      ['info', 'b'],
      ['debug', 'c'],
      ['warn', 'd'],
      ['error', 'e'],
    ]);
  });

  it('formats printf-style arguments into one message', () => {
    const { records, fake } = setup();
    fake.warn('retry %d of %s', 2, 'three', { a: 1 });
    expect(records()[0]?.msg).toBe('retry 2 of three { a: 1 }');
  });

  it('serializes an error with its stack into a single record', () => {
    const { records, fake } = setup();
    fake.error('request failed:', new Error('boom'));
    expect(records()).toHaveLength(1);
    const err = records()[0]?.err as { message: string; stack: string };
    expect(err.message).toBe('boom');
    expect(err.stack).toContain('Error: boom');
    expect(records()[0]?.msg).toBe('request failed:');
  });

  it('uses the error message when only an error is logged', () => {
    const { records, fake } = setup();
    fake.error(new Error('boom'));
    expect(records()[0]?.msg).toBe('boom');
  });

  it('keeps every error out of the message', () => {
    const { records, fake } = setup();
    fake.error('failed', new Error('first'), new Error('second'));
    const [record] = records();
    expect(record?.msg).toBe('failed');
    expect(record?.extraErrors).toEqual([
      expect.objectContaining({ message: 'second' }),
    ]);
  });

  it('falls back to the original method when the logger throws', () => {
    const original: string[] = [];
    const target = makeTarget(original);
    const throwing = {
      error: () => {
        throw new Error('logger down');
      },
    } as unknown as BridgeLogger;
    installConsoleBridge(throwing, target);
    target.error('still visible');
    expect(original).toContain('error:still visible');
  });

  it('uses the original method when logging re-enters the console', () => {
    const original: string[] = [];
    const target = makeTarget(original);
    const reentrant = {
      warn: () => target.warn('inner'),
    } as unknown as BridgeLogger;
    installConsoleBridge(reentrant, target);
    target.warn('outer');
    expect(original).toContain('warn:inner');
  });

  it('is idempotent', () => {
    const { records, fake, logger } = setup();
    installConsoleBridge(logger, fake);
    fake.log('x');
    expect(records()).toHaveLength(1);
  });
});
