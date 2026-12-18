import path from 'path';
import dotenv from 'dotenv';
import { isStrictDeploymentEnv } from '../lib/env';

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
  corsOrigins: string[] | '*' | false;
  trustProxyHops: number;
  publicBaseUrl: string;
  redisUrl: string;
  supabaseUrl: string;
  supabaseServiceRoleKey: string;
  razorpayKeyId: string;
  razorpayKeySecret: string;
  razorpayWebhookSecret: string;
  checkoutTokenSecret: string;
  allowLegacyAuth: boolean;
  allowDevKyc: boolean;
}

function parseCorsOrigins(raw?: string, strict = false): string[] | '*' | false {
  if (!raw || raw.trim() === '*') {
    // In staging/production, disallow wildcard browser CORS; native mobile clients omit Origin.
    return strict ? false : '*';
  }
  const list = raw
    .split(',')
    .map((o) => o.trim())
    .filter((o) => Boolean(o) && o !== '*');
  if (list.length > 0) return list;
  return strict ? false : '*';
}

function normalizePublicBaseUrl(raw?: string): string {
  const trimmed = (raw || '').trim().replace(/\/+$/, '');
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return '';
    }
    return parsed.origin + parsed.pathname.replace(/\/+$/, '');
  } catch {
    return '';
  }
}

export function getBackendConfig(env: NodeJS.ProcessEnv = process.env): BackendConfig {
  const parsedPort = Number(env.PORT || 4000);
  const parsedProxyHops = Number(env.TRUST_PROXY_HOPS || 1);
  const strict = isStrictDeploymentEnv(env);
  const razorpayKeySecret = (env.RAZORPAY_KEY_SECRET || '').trim();
  const supabaseServiceRoleKey = (env.SUPABASE_SERVICE_ROLE_KEY || '').trim();

  return {
    port: Number.isFinite(parsedPort) && parsedPort > 0 ? parsedPort : 4000,
    nodeEnv: (env.NODE_ENV || 'development').trim(),
    appEnv: (env.APP_ENV || '').trim(),
    logLevel: (env.LOG_LEVEL || 'default').trim(),
    corsOrigins: parseCorsOrigins(env.CORS_ORIGIN, strict),
    trustProxyHops:
      Number.isFinite(parsedProxyHops) && parsedProxyHops >= 0 ? Math.floor(parsedProxyHops) : 1,
    publicBaseUrl: normalizePublicBaseUrl(env.PUBLIC_BASE_URL),
    redisUrl: env.REDIS_URL || 'redis://127.0.0.1:6379',
    supabaseUrl: (env.SUPABASE_URL || '').trim(),
    supabaseServiceRoleKey,
    razorpayKeyId: (env.RAZORPAY_KEY_ID || '').trim(),
    razorpayKeySecret,
    razorpayWebhookSecret: (env.RAZORPAY_WEBHOOK_SECRET || '').trim(),
    checkoutTokenSecret: (
      env.CHECKOUT_TOKEN_SECRET ||
      razorpayKeySecret ||
      supabaseServiceRoleKey ||
      ''
    ).trim(),
    allowLegacyAuth: !strict && env.ALLOW_LEGACY_AUTH === 'true',
    allowDevKyc: !strict && env.ALLOW_DEV_KYC === 'true',
  };
}

/**
 * Validates security-critical environment settings at startup and fails closed
 * in staging/production if unsafe dev flags are active.
 */
export function validateSecurityStartupConfig(env: NodeJS.ProcessEnv = process.env): void {
  if (!isStrictDeploymentEnv(env)) return;
  if (env.ALLOW_LEGACY_AUTH === 'true') {
    throw new Error('Security misconfiguration: ALLOW_LEGACY_AUTH=true is forbidden in staging/production');
  }
  if (env.ALLOW_DEV_KYC === 'true') {
    throw new Error('Security misconfiguration: ALLOW_DEV_KYC=true is forbidden in staging/production');
  }
}

export const config: BackendConfig = getBackendConfig();
