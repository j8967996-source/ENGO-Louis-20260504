-- Customer notes: staff can leave notes per customer, AI reads them before replying
CREATE TABLE IF NOT EXISTS public.customer_notes (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  line_user_id TEXT NOT NULL,
  content TEXT NOT NULL,
  created_by TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_customer_notes_user ON public.customer_notes (line_user_id, created_at DESC);

-- RLS
ALTER TABLE public.customer_notes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Authenticated access" ON public.customer_notes
  FOR ALL TO authenticated USING (true) WITH CHECK (true);

GRANT ALL ON public.customer_notes TO authenticated;
