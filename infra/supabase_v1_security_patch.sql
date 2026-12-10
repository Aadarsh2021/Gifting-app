-- Indigo V1 Security Patch (Run in Supabase SQL Editor)
-- 1. Tightens room_seats UPDATE policy with explicit WITH CHECK.
-- 2. Restricts public.users SELECT to the authenticated owner and exposes safe public_profiles view.

DROP POLICY IF EXISTS "room_seats_update_host_or_occupant" ON public.room_seats;
CREATE POLICY "room_seats_update_host_or_occupant" ON public.room_seats
  FOR UPDATE
  USING (
    auth.uid() = user_id
    OR (user_id IS NULL AND is_locked = FALSE AND auth.uid() IS NOT NULL)
    OR EXISTS (SELECT 1 FROM public.rooms r WHERE r.id = room_id AND r.host_id = auth.uid())
  )
  WITH CHECK (
    auth.uid() = user_id
    OR user_id IS NULL
    OR EXISTS (SELECT 1 FROM public.rooms r WHERE r.id = room_id AND r.host_id = auth.uid())
  );

CREATE OR REPLACE VIEW public.public_profiles AS
  SELECT id, uid, name, avatar_url, language, city, wealth_xp, charm_xp, is_vanity_id
  FROM public.users;

GRANT SELECT ON public.public_profiles TO anon, authenticated;

DROP POLICY IF EXISTS "users_select_public" ON public.users;
DROP POLICY IF EXISTS "users_select_own" ON public.users;
CREATE POLICY "users_select_own" ON public.users
  FOR SELECT USING (auth.uid() = id);
