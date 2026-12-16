-- Indigo V13 Moments, Likes, Comments, Gifts & Media Bucket Audio/Image Support
-- Run in Supabase SQL Editor after V12

-- 1. Expand public `media` bucket MIME types to support voice notes / audio + images
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'media',
  'media',
  true,
  5242880,
  ARRAY[
    'image/jpeg',
    'image/png',
    'image/webp',
    'image/gif',
    'audio/mp4',
    'audio/m4a',
    'audio/x-m4a',
    'audio/mpeg',
    'audio/mp3',
    'audio/aac',
    'audio/webm',
    'audio/ogg',
    'audio/wav',
    'video/mp4'
  ]
)
ON CONFLICT (id) DO UPDATE SET
  public = true,
  file_size_limit = 5242880,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

-- 2. Add comments_count and gifts_count to public.moments
ALTER TABLE public.moments
  ADD COLUMN IF NOT EXISTS comments_count INT NOT NULL DEFAULT 0 CHECK (comments_count >= 0);

ALTER TABLE public.moments
  ADD COLUMN IF NOT EXISTS gifts_count INT NOT NULL DEFAULT 0 CHECK (gifts_count >= 0);

-- 3. Unique per-user moment likes
CREATE TABLE IF NOT EXISTS public.moment_likes (
  moment_id UUID NOT NULL REFERENCES public.moments(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (moment_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_moment_likes_user ON public.moment_likes (user_id, created_at DESC);

ALTER TABLE public.moment_likes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS moment_likes_select_all ON public.moment_likes;
CREATE POLICY moment_likes_select_all ON public.moment_likes
  FOR SELECT USING (true);

DROP POLICY IF EXISTS moment_likes_insert_own ON public.moment_likes;
CREATE POLICY moment_likes_insert_own ON public.moment_likes
  FOR INSERT WITH CHECK ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS moment_likes_delete_own ON public.moment_likes;
CREATE POLICY moment_likes_delete_own ON public.moment_likes
  FOR DELETE USING ((select auth.uid()) = user_id);

-- Atomic toggle_moment_like RPC (idempotent per-user like/unlike)
CREATE OR REPLACE FUNCTION public.toggle_moment_like(
  p_moment_id UUID,
  p_user_id UUID DEFAULT auth.uid()
)
RETURNS TABLE(liked BOOLEAN, likes_count INT)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_deleted INT;
  v_count INT;
BEGIN
  IF p_user_id IS NULL THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  DELETE FROM public.moment_likes
  WHERE moment_id = p_moment_id AND user_id = p_user_id;
  GET DIAGNOSTICS v_deleted = ROW_COUNT;

  IF v_deleted > 0 THEN
    UPDATE public.moments
    SET likes_count = GREATEST(0, likes_count - 1)
    WHERE id = p_moment_id
    RETURNING public.moments.likes_count INTO v_count;
    RETURN QUERY SELECT false, COALESCE(v_count, 0);
  ELSE
    INSERT INTO public.moment_likes (moment_id, user_id)
    VALUES (p_moment_id, p_user_id)
    ON CONFLICT DO NOTHING;

    UPDATE public.moments
    SET likes_count = likes_count + 1
    WHERE id = p_moment_id
    RETURNING public.moments.likes_count INTO v_count;
    RETURN QUERY SELECT true, COALESCE(v_count, 0);
  END IF;
END;
$$;

-- 4. Persistent moment comments
CREATE TABLE IF NOT EXISTS public.moment_comments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  moment_id UUID NOT NULL REFERENCES public.moments(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  author_name TEXT NOT NULL DEFAULT 'Indigo User',
  author_avatar TEXT,
  text TEXT NOT NULL CHECK (char_length(trim(text)) BETWEEN 1 AND 300),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_moment_comments_moment ON public.moment_comments (moment_id, created_at ASC);

ALTER TABLE public.moment_comments ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS moment_comments_select_all ON public.moment_comments;
CREATE POLICY moment_comments_select_all ON public.moment_comments
  FOR SELECT USING (true);

DROP POLICY IF EXISTS moment_comments_insert_own ON public.moment_comments;
CREATE POLICY moment_comments_insert_own ON public.moment_comments
  FOR INSERT WITH CHECK ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS moment_comments_delete_own ON public.moment_comments;
CREATE POLICY moment_comments_delete_own ON public.moment_comments
  FOR DELETE USING ((select auth.uid()) = user_id);
