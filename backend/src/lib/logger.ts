export type LogLevel = 'debug' | 'info' | 'warn' | 'error' | 'silent';

const LEVEL_WEIGHT: Record<LogLevel, number> = {
  debug: 10,
  info: 20,
  warn: 30,
  error: 40,
  silent: 100,
};

const SENSITIVE_KEY_RE = /(token|secret|password|authorization|cookie|apikey|api_key|service_role|jwt)/i;
const MAX_STRING_LEN = 500;
const MAX_THROTTLE_KEYS = 500;

interface ThrottleEntry {
  lastLoggedAt: number;
  suppressed: number;
}

const throttleMap = new Map<string, ThrottleEntry>();

export function resolveLogLevel(): LogLevel {
  const raw = String(process.env.LOG_LEVEL || '').trim().toLowerCase();
  if (raw === 'debug' || raw === 'info' || raw === 'warn' || raw === 'error' || raw === 'silent') {
    return raw;
  }
  if (process.env.NODE_ENV === 'test') {
    return 'error';
  }
  return 'info';
}

function truncateString(value: string): string {
  if (value.length <= MAX_STRING_LEN) return value;
  return `${value.slice(0, MAX_STRING_LEN)}...[truncated ${value.length - MAX_STRING_LEN} chars]`;
}

function sanitizeValue(value: unknown, depth = 0): unknown {
  if (value === null || value === undefined) return value;
  if (typeof value === 'string') return truncateString(value);
  if (typeof value === 'number' || typeof value === 'boolean') return value;
  if (value instanceof Error) {
    return {
      name: value.name,
      message: truncateString(value.message),
    };
  }
  if (depth >= 3) return '[max-depth]';
  if (Array.isArray(value)) {
    return value.slice(0, 20).map((item) => sanitizeValue(item, depth + 1));
  }
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (SENSITIVE_KEY_RE.test(k)) {
        out[k] = '[REDACTED]';
      } else {
        out[k] = sanitizeValue(v, depth + 1);
      }
    }
    return out;
  }
  return String(value);
}

export interface LogOptions {
  /** Deduplicate identical noisy events within this window (ms). */
  throttleKey?: string;
  throttleMs?: number;
}

function shouldEmit(level: Exclude<LogLevel, 'silent'>, options?: LogOptions): { emit: boolean; suppressed: number } {
  const minLevel = resolveLogLevel();
  if (LEVEL_WEIGHT[level] < LEVEL_WEIGHT[minLevel]) {
    return { emit: false, suppressed: 0 };
  }

  if (!options?.throttleKey) {
    return { emit: true, suppressed: 0 };
  }

  const windowMs = options.throttleMs ?? 30_000;
  const now = Date.now();
  const existing = throttleMap.get(options.throttleKey);

  if (existing && now - existing.lastLoggedAt < windowMs) {
    existing.suppressed += 1;
    return { emit: false, suppressed: 0 };
  }

  const suppressed = existing?.suppressed ?? 0;
  if (throttleMap.size >= MAX_THROTTLE_KEYS) {
    const oldestKey = throttleMap.keys().next().value;
    if (oldestKey) throttleMap.delete(oldestKey);
  }
  throttleMap.set(options.throttleKey, { lastLoggedAt: now, suppressed: 0 });
  return { emit: true, suppressed };
}

function emitLog(
  level: Exclude<LogLevel, 'silent'>,
  component: string,
  event: string,
  meta?: Record<string, unknown>,
  options?: LogOptions,
): void {
  const check = shouldEmit(level, options);
  if (!check.emit) return;

  const entry: Record<string, unknown> = {
    ts: new Date().toISOString(),
    level,
    component,
    event,
  };

  if (check.suppressed > 0) {
    entry.suppressedCount = check.suppressed;
  }

  if (meta && Object.keys(meta).length > 0) {
    const clean = sanitizeValue(meta);
    if (clean && typeof clean === 'object' && !Array.isArray(clean)) {
      Object.assign(entry, clean);
    }
  }

  const line = JSON.stringify(entry);
  if (level === 'error') {
    console.error(line);
  } else if (level === 'warn') {
    console.warn(line);
  } else if (level === 'info') {
    console.info(line);
  } else {
    console.debug(line);
  }
}

export const logger = {
  debug: (component: string, event: string, meta?: Record<string, unknown>, options?: LogOptions) =>
    emitLog('debug', component, event, meta, options),
  info: (component: string, event: string, meta?: Record<string, unknown>, options?: LogOptions) =>
    emitLog('info', component, event, meta, options),
  warn: (component: string, event: string, meta?: Record<string, unknown>, options?: LogOptions) =>
    emitLog('warn', component, event, meta, options),
  error: (component: string, event: string, meta?: Record<string, unknown>, options?: LogOptions) =>
    emitLog('error', component, event, meta, options),
  /** Test helper to clear throttle state between test cases. */
  _resetThrottleForTests: () => throttleMap.clear(),
};
