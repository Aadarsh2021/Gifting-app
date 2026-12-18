-- Indigo V8 DB Constraints (Defense-in-depth)
-- Run in Supabase SQL Editor

ALTER TABLE public.cp_bonds
  DROP CONSTRAINT IF EXISTS cp_bonds_no_self;

ALTER TABLE public.cp_bonds
  ADD CONSTRAINT cp_bonds_no_self CHECK (user_id <> partner_id);

ALTER TABLE public.user_inventory
  DROP CONSTRAINT IF EXISTS user_inventory_item_type_check;

ALTER TABLE public.user_inventory
  ADD CONSTRAINT user_inventory_item_type_check
  CHECK (item_type IN ('frame', 'ride', 'chat_bubble', 'mic_wave'));
