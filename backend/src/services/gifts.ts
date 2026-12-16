import { supabase } from '../lib/supabase';
import { logger } from '../lib/logger';
import { GIFT_CATALOG } from '../lib/constants';

let giftsCatalogSeeded = false;

export async function ensureGiftsCatalogSeeded(force = false): Promise<string | null> {
  if (!supabase) return 'Supabase service client not configured';
  if (giftsCatalogSeeded && !force) return null;
  try {
    const rows = Object.entries(GIFT_CATALOG).map(([id, g]) => ({
      id: Number(id),
      name: g.name,
      coin_cost: g.coinCost,
      is_lucky: g.isLucky,
      max_multiplier: g.maxMultiplier,
    }));
    const { error } = await supabase.from('gifts').upsert(rows, { onConflict: 'id' });
    if (!error) {
      giftsCatalogSeeded = true;
      logger.info('gifts', 'catalog_synced', { count: rows.length });
      return null;
    }
    logger.warn('gifts', 'catalog_upsert_failed', { error: error.message });
    return error.message;
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    logger.warn('gifts', 'catalog_seed_error', { error: msg });
    return msg;
  }
}
