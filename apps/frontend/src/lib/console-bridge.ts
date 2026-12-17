import { format } from 'node:util';
import type { PinoLogger } from '@repo/observability';

/** The logger levels the bridge writes to. */
export type BridgeLogger = Pick<
  PinoLogger,
  'debug' | 'info' | 'warn' | 'error'
>;

type ConsoleMethod = 'log' | 'info' | 'debug' | 'warn' | 'error';

/** The slice of `Console` the bridge patches. */
export type BridgeTarget = Pick<Console, ConsoleMethod>;

const METHOD_TO_LEVEL: Record<ConsoleMethod, keyof BridgeLogger> = {
  log: 'info',
  info: 'info',
  debug: 'debug',
  warn: 'warn',
  error: 'error',
};

const installedTargets = new WeakSet<object>();

function serializeError(error: Error) {
  return { type: error.name, message: error.message, stack: error.stack };
}

/**
 * Split console arguments into a log record and message. The first `Error`
 * becomes `err` (pino's serializer puts type, message and stack into one JSON
 * string); further errors become `extraErrors` so no stack is ever flattened
 * into a multi-line message. Everything else is formatted into `msg`.
 */
function toRecord(args: unknown[]): { fields: object; msg: string } {
  const errors = args.filter((arg): arg is Error => arg instanceof Error);
  const rest = args.filter((arg) => !(arg instanceof Error));
  const [err, ...extra] = errors;
  if (!err) {
    return { fields: {}, msg: format(...args) };
  }
  return {
    fields: {
      err,
      ...(extra.length > 0 && { extraErrors: extra.map(serializeError) }),
    },
    msg: rest.length > 0 ? format(...rest) : err.message,
  };
}

/**
 * Route `console.*` through the structured logger so third-party output
 * (Next.js error printing, Sentry, stray `console.warn` calls) becomes single
 * JSON records instead of raw multi-line text, including stack traces which
 * otherwise show up as one log entry per line.
 *
 * Safe by construction: if the logger throws, or logging re-enters the
 * patched console, the original console method is used instead.
 *
 * SERVER ONLY. Idempotent: a second call on the same console is a no-op.
 */
export function installConsoleBridge(
  logger: BridgeLogger,
  target: BridgeTarget = console,
): void {
  if (installedTargets.has(target)) return;
  installedTargets.add(target);

  let logging = false;
  for (const method of Object.keys(METHOD_TO_LEVEL) as ConsoleMethod[]) {
    const original = target[method].bind(target);
    const level = METHOD_TO_LEVEL[method];
    target[method] = (...args: unknown[]) => {
      if (logging) {
        original(...args);
        return;
      }
      logging = true;
      try {
        const { fields, msg } = toRecord(args);
        logger[level](fields, msg);
      } catch {
        original(...args);
      } finally {
        logging = false;
      }
    };
  }
}
