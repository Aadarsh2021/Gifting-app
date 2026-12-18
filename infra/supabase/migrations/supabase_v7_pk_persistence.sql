CREATE TABLE IF NOT EXISTS public.pk_sessions (
    room_id TEXT PRIMARY KEY,
    mode TEXT DEFAULT 'voice',
    opponent_name TEXT,
    red_score INT DEFAULT 0,
    blue_score INT DEFAULT 0,
    four_way_scores JSONB DEFAULT '[0,0,0,0]',
    ends_at TIMESTAMPTZ NOT NULL,
    status TEXT DEFAULT 'running',
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Enable RLS (select only for anon, backend uses service_role to write)
ALTER TABLE public.pk_sessions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Allow read access for all" ON public.pk_sessions;
CREATE POLICY "Allow read access for all" ON public.pk_sessions FOR SELECT USING (true);
