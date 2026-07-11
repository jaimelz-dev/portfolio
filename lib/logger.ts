/**
 * Minimal, dependency-free logging seam.
 *
 * This is intentionally console-backed and structurally stable: `debug`,
 * `info`, `warn`, `error`, and `child(context)` form the interface that Hito
 * 12 (security hardening) will later swap for a production-grade backend
 * (e.g. pino) without touching any call site. Nothing outside this file
 * should assume a console implementation.
 */

type LogMeta = Record<string, unknown>;

export interface Logger {
  debug(message: string, meta?: LogMeta): void;
  info(message: string, meta?: LogMeta): void;
  warn(message: string, meta?: LogMeta): void;
  error(message: string, meta?: LogMeta): void;
  /** Returns a new logger that merges `context` into every subsequent call. */
  child(context: LogMeta): Logger;
}

const CONSOLE_METHOD = {
  debug: "debug",
  info: "info",
  warn: "warn",
  error: "error",
} as const;

type Level = keyof typeof CONSOLE_METHOD;

function createLogger(boundContext: LogMeta): Logger {
  function log(level: Level, message: string, meta?: LogMeta): void {
    const merged = { ...boundContext, ...meta };
    const write = console[CONSOLE_METHOD[level]];

    if (Object.keys(merged).length === 0) {
      write(message);
    } else {
      write(message, merged);
    }
  }

  return {
    debug: (message, meta) => log("debug", message, meta),
    info: (message, meta) => log("info", message, meta),
    warn: (message, meta) => log("warn", message, meta),
    error: (message, meta) => log("error", message, meta),
    child: (context) => createLogger({ ...boundContext, ...context }),
  };
}

export const logger: Logger = createLogger({});
