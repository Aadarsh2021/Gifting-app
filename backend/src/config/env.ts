import path from 'path';
import dotenv from 'dotenv';

// Load workspace-root .env first, then package-local .env if present.
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });
dotenv.config({ path: path.resolve(__dirname, '../../.env') });
dotenv.config();

/**
 * Centralized backend environment configuration.
 * All direct `process.env` reads should live here or in `lib/env.ts` so
 * environment defaults, parsing, and validation stay in one place.
 */
export interface BackendConfig {
  port: number;
  nodeEnv: string;
  appEnv: string;
  logLevel: string;
  corsOrigins: string[] | '*';
  redisUrl: string;
  supabaseUrl: string;
  supabaseServiceRoleKey: string;
  razorpayKeyId: string;
  razorpayKeySecret: string;
  allowLegacyAuth: boolean;
  allowDevKyc: boolean;
}

function parseCorsOrigins(raw?: string): string[] | '*' {
  if (!raw) return '*';
  const list = raw
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);
  return list.length > 0 ? list : '*';
}

export function getBackendConfig(env: NodeJS.ProcessEnv = process.env): BackendConfig {
  const parsedPort = Number(env.PORT || 4000);
  return {
    port: Number.isFinite(parsedPort) && parsedPort > 0 ? parsedPort : 4000,
    nodeEnv: (env.NODE_ENV || 'development').trim(),
    appEnv: (env.APP_ENV || '').trim(),
    logLevel: (env.LOG_LEVEL || 'default').trim(),
    corsOrigins: parseCorsOrigins(env.CORS_ORIGIN),
    redisUrl: env.REDIS_URL || 'redis://127.0.0.1:6379',
    supabaseUrl: env.SUPABASE_URL || '',
    supabaseServiceRoleKey: env.SUPABASE_SERVICE_ROLE_KEY || '',
    razorpayKeyId: env.RAZORPAY_KEY_ID || '',
    razorpayKeySecret: env.RAZORPAY_KEY_SECRET || '',
    allowLegacyAuth: env.ALLOW_LEGACY_AUTH === 'true',
    allowDevKyc: env.ALLOW_DEV_KYC === 'true',
  };
}

export const config: BackendConfig = getBackendConfig();
