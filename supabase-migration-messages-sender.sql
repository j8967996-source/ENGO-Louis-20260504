-- Add sender column to messages table
-- NULL = AI bot reply, non-null = human staff name
ALTER TABLE public.messages ADD COLUMN IF NOT EXISTS sender TEXT DEFAULT NULL;
