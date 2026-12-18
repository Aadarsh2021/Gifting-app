-- Indigo V9 DB Constraints (Social Defense-in-depth)
-- Run in Supabase SQL Editor

-- Prevent self-follow at DB level
ALTER TABLE public.follows
  DROP CONSTRAINT IF EXISTS follows_no_self;

ALTER TABLE public.follows
  ADD CONSTRAINT follows_no_self CHECK (follower_id <> target_user_id);

-- Prevent self-block at DB level
ALTER TABLE public.blocked_users
  DROP CONSTRAINT IF EXISTS blocked_users_no_self;

ALTER TABLE public.blocked_users
  ADD CONSTRAINT blocked_users_no_self CHECK (blocker_id <> blocked_id);
