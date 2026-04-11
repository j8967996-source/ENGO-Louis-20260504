-- Migration: Add draft/quoted status + line_user_id to bookings table
-- Flow: draft → quoted → open (deposit paid) → ongoing → completed

-- 1. Drop old CHECK constraint and add new one with draft/quoted
ALTER TABLE public.bookings DROP CONSTRAINT IF EXISTS bookings_status_check;
ALTER TABLE public.bookings ADD CONSTRAINT bookings_status_check
  CHECK (status IN ('draft', 'quoted', 'open', 'completed', 'cancelled'));

-- 2. Add line_user_id to link booking to LINE customer
ALTER TABLE public.bookings ADD COLUMN IF NOT EXISTS line_user_id TEXT DEFAULT NULL;
CREATE INDEX IF NOT EXISTS idx_bookings_line_user ON public.bookings (line_user_id);

-- 3. Also update dev schema if exists
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.schemata WHERE schema_name = 'dev') THEN
    ALTER TABLE dev.bookings DROP CONSTRAINT IF EXISTS bookings_status_check;
    ALTER TABLE dev.bookings ADD CONSTRAINT bookings_status_check
      CHECK (status IN ('draft', 'quoted', 'open', 'completed', 'cancelled'));
    ALTER TABLE dev.bookings ADD COLUMN IF NOT EXISTS line_user_id TEXT DEFAULT NULL;
  END IF;
END;
$$;
