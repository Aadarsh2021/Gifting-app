-- Indigo V12 Chat, Calls & Social Hardening (Additive Migration)
-- Run in Supabase SQL Editor after V11

-- 1. DM read-receipt columns + self-DM prevention
ALTER TABLE public.dm_messages
  ADD COLUMN IF NOT EXISTS is_read BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE public.dm_messages
  ADD COLUMN IF NOT EXISTS read_at TIMESTAMPTZ;

ALTER TABLE public.dm_messages
  DROP CONSTRAINT IF EXISTS dm_messages_no_self;

ALTER TABLE public.dm_messages
  ADD CONSTRAINT dm_messages_no_self CHECK (sender_id <> receiver_id);

CREATE INDEX IF NOT EXISTS idx_dm_unread
  ON public.dm_messages (receiver_id, sender_id, is_read)
  WHERE is_read = false;

-- Allow receiver to mark incoming DMs as read under RLS
DROP POLICY IF EXISTS dm_update_receiver ON public.dm_messages;
CREATE POLICY dm_update_receiver ON public.dm_messages
  FOR UPDATE
  USING ((select auth.uid()) = receiver_id)
  WITH CHECK ((select auth.uid()) = receiver_id);
