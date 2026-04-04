-- ============================================================
-- HHG-ENGO Back Office Schema Migration v2
-- Run in Supabase SQL Editor AFTER initial schema
--
-- Changes:
--   1. Add category/subcategory to service_items (hierarchical)
--   2. Add capacity fields to service_items (room types)
--   3. Add is_custom flag to bookings (custom group marker)
--   4. Add Cloudbeds config table
-- ============================================================

-- 1. Service Items: hierarchical categories
ALTER TABLE service_items ADD COLUMN IF NOT EXISTS category TEXT;
ALTER TABLE service_items ADD COLUMN IF NOT EXISTS subcategory TEXT;
ALTER TABLE service_items ADD COLUMN IF NOT EXISTS capacity_min INT;
ALTER TABLE service_items ADD COLUMN IF NOT EXISTS capacity_max INT;

-- 2. Bookings: custom group marker
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS is_custom BOOLEAN DEFAULT false;

-- 3. Cloudbeds API config (one row = one API key, can access multiple properties)
CREATE TABLE IF NOT EXISTS cloudbeds_config (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  label TEXT NOT NULL DEFAULT 'default',   -- friendly name for this config
  api_key TEXT NOT NULL,
  base_url TEXT NOT NULL DEFAULT 'https://hotels.cloudbeds.com/api/v1.2',
  active BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- RLS for cloudbeds_config
ALTER TABLE cloudbeds_config ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Authenticated access" ON cloudbeds_config FOR ALL TO authenticated USING (true) WITH CHECK (true);

-- Trigger for updated_at
CREATE TRIGGER set_updated_at BEFORE UPDATE ON cloudbeds_config
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

-- 4. Notifications table (in-app notifications)
CREATE TABLE IF NOT EXISTS notifications (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  type TEXT NOT NULL,                 -- 'room_change', 'reservation_modified', etc.
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  booking_id UUID REFERENCES bookings(id) ON DELETE CASCADE,
  hotel_reservation_id UUID REFERENCES hotel_reservations(id) ON DELETE CASCADE,
  metadata JSONB,                     -- old_room, new_room, etc.
  is_read BOOLEAN DEFAULT false,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_notifications_unread ON notifications(is_read, created_at DESC);

ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Authenticated access" ON notifications FOR ALL TO authenticated USING (true) WITH CHECK (true);

-- 5. LINE push config (which group to notify)
ALTER TABLE cloudbeds_config ADD COLUMN IF NOT EXISTS line_group_id TEXT;
