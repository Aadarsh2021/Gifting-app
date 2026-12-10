-- Indigo V1 Security Patch (Run in Supabase SQL Editor)
-- Tightens room_seats UPDATE policy with explicit WITH CHECK.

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
