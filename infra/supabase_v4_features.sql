-- Indigo V4 Features Migration: Storage Bucket, Room Themes, Daily Rewards & Host Stats

-- 1. Public media bucket for avatars, moment photos, and room covers
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'media',
  'media',
  true,
  5242880,
  ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/gif']
)
ON CONFLICT (id) DO UPDATE SET public = true;

DROP POLICY IF EXISTS "Public read media" ON storage.objects;
CREATE POLICY "Public read media"
ON storage.objects FOR SELECT
USING (bucket_id = 'media');

DROP POLICY IF EXISTS "Authenticated upload own media" ON storage.objects;
CREATE POLICY "Authenticated upload own media"
ON storage.objects FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id = 'media'
  AND (storage.foldername(name))[1] = auth.uid()::text
);

DROP POLICY IF EXISTS "Authenticated update own media" ON storage.objects;
CREATE POLICY "Authenticated update own media"
ON storage.objects FOR UPDATE
TO authenticated
USING (
  bucket_id = 'media'
  AND (storage.foldername(name))[1] = auth.uid()::text
);

DROP POLICY IF EXISTS "Authenticated delete own media" ON storage.objects;
CREATE POLICY "Authenticated delete own media"
ON storage.objects FOR DELETE
TO authenticated
USING (
  bucket_id = 'media'
  AND (storage.foldername(name))[1] = auth.uid()::text
);

-- 2. Room theme persistence
ALTER TABLE public.rooms
  ADD COLUMN IF NOT EXISTS theme_id text NOT NULL DEFAULT 'midnight';

-- 3. Daily check-in, tasks, and host live duration stats on users
ALTER TABLE public.users
  ADD COLUMN IF NOT EXISTS check_in_streak integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS last_check_in date,
  ADD COLUMN IF NOT EXISTS daily_tasks_state jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS host_live_seconds integer NOT NULL DEFAULT 0;
