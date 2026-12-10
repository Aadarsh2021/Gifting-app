-- Enable Supabase Realtime replication for live rooms, DMs, moments, and user wallet/profile updates
alter publication supabase_realtime add table public.rooms, public.dm_messages, public.moments, public.users;
