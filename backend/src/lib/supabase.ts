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
