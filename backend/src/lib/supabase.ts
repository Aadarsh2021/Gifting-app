import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { config } from '../config/env';

export const supabase: SupabaseClient | null =
  config.supabaseUrl && config.supabaseServiceRoleKey
    ? createClient(config.supabaseUrl, config.supabaseServiceRoleKey)
    : null;

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export function isUuid(val?: string | null): val is string {
  return Boolean(val && UUID_REGEX.test(val));
}

export interface DbErrorLike {
  code?: string | null;
  message?: string | null;
  details?: string | null;
}

/**
 * Returns true when PostgREST or PostgreSQL reports a missing table, column, or RPC
 * (commonly seen when backend code targets a newer migration than the live database).
 */
export function isMissingDbObjectError(error: DbErrorLike | null | undefined): boolean {
  if (!error) return false;
  const code = String(error.code || '').trim();
  if (
    code === '42P01' ||
    code === '42703' ||
    code === '42883' ||
    code === 'PGRST202' ||
    code === 'PGRST204' ||
    code === 'PGRST205'
  ) {
    return true;
  }
  const msg = String(error.message || '');
  return (
    /does not exist/i.test(msg) ||
    /could not find the (function|table)/i.test(msg) ||
    /could not find .* column .* in the schema cache/i.test(msg)
  );
}

/**
 * Returns true when an INSERT .. ON CONFLICT target lacks a matching unique index/constraint
 * (PostgreSQL SQLSTATE 42P10, e.g. v12 follows/blocked_users before v16 unique indexes).
 */
export function isMissingOnConflictConstraintError(
  error: DbErrorLike | null | undefined,
): boolean {
  if (!error) return false;
  if (String(error.code || '').trim() === '42P10') return true;
  return /no unique or exclusion constraint matching/i.test(String(error.message || ''));
}
