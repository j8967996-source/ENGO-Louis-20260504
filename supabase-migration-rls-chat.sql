-- Migration: Create messages & user_status tables in public schema + RLS policies
-- The Chat Management page queries these tables via the backoffice client (anon key).

-- ============================================================
-- 1. Create tables (IF NOT EXISTS)
-- ============================================================

CREATE TABLE IF NOT EXISTS public.user_status (
  line_user_id TEXT PRIMARY KEY,
  status TEXT NOT NULL DEFAULT 'ai' CHECK (status IN ('ai', 'human')),
  display_name TEXT,
  tokens_used INT NOT NULL DEFAULT 0,
  tokens_reset_at TIMESTAMPTZ DEFAULT NOW(),
  switched_at TIMESTAMPTZ DEFAULT NOW(),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.messages (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  line_user_id TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('user', 'assistant')),
  content TEXT NOT NULL,
  tokens INT DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_messages_user_time ON public.messages (line_user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_user_status_status ON public.user_status (status);

-- ============================================================
-- 2. RLS policies — allow authenticated users full access
-- ============================================================

ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_status ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated access" ON public.messages
  FOR ALL TO authenticated USING (true) WITH CHECK (true);

CREATE POLICY "Authenticated access" ON public.user_status
  FOR ALL TO authenticated USING (true) WITH CHECK (true);

-- ============================================================
-- 3. Grant permissions (needed for Supabase client with anon/authenticated roles)
-- ============================================================

GRANT ALL ON public.messages TO authenticated;
GRANT ALL ON public.user_status TO authenticated;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO authenticated;
