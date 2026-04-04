-- ============================================================
-- DEV SCHEMA — mirrors public schema for development/testing
-- Run this AFTER the main schema (supabase-backoffice-schema.sql)
-- ============================================================

CREATE SCHEMA IF NOT EXISTS dev;

-- ============================================================
-- Replicate all tables into dev schema
-- ============================================================

-- Master Data
CREATE TABLE dev.backoffice_users (LIKE public.backoffice_users INCLUDING ALL);
CREATE TABLE dev.transaction_codes (LIKE public.transaction_codes INCLUDING ALL);
CREATE TABLE dev.tour_types (LIKE public.tour_types INCLUDING ALL);
CREATE TABLE dev.guides (LIKE public.guides INCLUDING ALL);
CREATE TABLE dev.service_items (LIKE public.service_items INCLUDING ALL);
CREATE TABLE dev.tour_type_templates (LIKE public.tour_type_templates INCLUDING ALL);
CREATE TABLE dev.service_item_prices (LIKE public.service_item_prices INCLUDING ALL);

-- Groups
CREATE TABLE dev.groups (LIKE public.groups INCLUDING ALL);
CREATE TABLE dev.group_guides (LIKE public.group_guides INCLUDING ALL);

-- Bookings
CREATE TABLE dev.bookings (LIKE public.bookings INCLUDING ALL);
CREATE TABLE dev.booking_guides (LIKE public.booking_guides INCLUDING ALL);
CREATE TABLE dev.guests (LIKE public.guests INCLUDING ALL);
CREATE TABLE dev.flights (LIKE public.flights INCLUDING ALL);
CREATE TABLE dev.hotel_reservations (LIKE public.hotel_reservations INCLUDING ALL);
CREATE TABLE dev.order_items (LIKE public.order_items INCLUDING ALL);

-- Folio
CREATE TABLE dev.sales_remittances (LIKE public.sales_remittances INCLUDING ALL);
CREATE TABLE dev.folio_lines (LIKE public.folio_lines INCLUDING ALL);

-- Change Logs
CREATE TABLE dev.change_logs (LIKE public.change_logs INCLUDING ALL);

-- ============================================================
-- Re-create FK constraints (LIKE INCLUDING ALL copies indexes/defaults but not FKs)
-- ============================================================

-- service_items → transaction_codes
ALTER TABLE dev.service_items
  ADD CONSTRAINT fk_service_items_tx_code FOREIGN KEY (transaction_code_id) REFERENCES dev.transaction_codes(id);

-- tour_type_templates
ALTER TABLE dev.tour_type_templates
  ADD CONSTRAINT fk_ttt_tour_type FOREIGN KEY (tour_type_id) REFERENCES dev.tour_types(id) ON DELETE CASCADE,
  ADD CONSTRAINT fk_ttt_service_item FOREIGN KEY (service_item_id) REFERENCES dev.service_items(id) ON DELETE CASCADE;

-- service_item_prices
ALTER TABLE dev.service_item_prices
  ADD CONSTRAINT fk_sip_service_item FOREIGN KEY (service_item_id) REFERENCES dev.service_items(id) ON DELETE CASCADE,
  ADD CONSTRAINT fk_sip_tour_type FOREIGN KEY (tour_type_id) REFERENCES dev.tour_types(id) ON DELETE CASCADE;

-- groups
ALTER TABLE dev.groups
  ADD CONSTRAINT fk_groups_tour_type FOREIGN KEY (tour_type_id) REFERENCES dev.tour_types(id);

-- group_guides
ALTER TABLE dev.group_guides
  ADD CONSTRAINT fk_gg_group FOREIGN KEY (group_id) REFERENCES dev.groups(id) ON DELETE CASCADE,
  ADD CONSTRAINT fk_gg_guide FOREIGN KEY (guide_id) REFERENCES dev.guides(id);

-- bookings
ALTER TABLE dev.bookings
  ADD CONSTRAINT fk_bookings_group FOREIGN KEY (group_id) REFERENCES dev.groups(id),
  ADD CONSTRAINT fk_bookings_tour_type FOREIGN KEY (tour_type_id) REFERENCES dev.tour_types(id);

-- booking_guides
ALTER TABLE dev.booking_guides
  ADD CONSTRAINT fk_bg_booking FOREIGN KEY (booking_id) REFERENCES dev.bookings(id) ON DELETE CASCADE,
  ADD CONSTRAINT fk_bg_guide FOREIGN KEY (guide_id) REFERENCES dev.guides(id);

-- guests
ALTER TABLE dev.guests
  ADD CONSTRAINT fk_guests_booking FOREIGN KEY (booking_id) REFERENCES dev.bookings(id) ON DELETE CASCADE;

-- flights
ALTER TABLE dev.flights
  ADD CONSTRAINT fk_flights_booking FOREIGN KEY (booking_id) REFERENCES dev.bookings(id) ON DELETE CASCADE;

-- hotel_reservations
ALTER TABLE dev.hotel_reservations
  ADD CONSTRAINT fk_hotel_booking FOREIGN KEY (booking_id) REFERENCES dev.bookings(id) ON DELETE CASCADE;

-- order_items
ALTER TABLE dev.order_items
  ADD CONSTRAINT fk_oi_booking FOREIGN KEY (booking_id) REFERENCES dev.bookings(id) ON DELETE CASCADE,
  ADD CONSTRAINT fk_oi_service_item FOREIGN KEY (service_item_id) REFERENCES dev.service_items(id);

-- folio_lines
ALTER TABLE dev.folio_lines
  ADD CONSTRAINT fk_fl_booking FOREIGN KEY (booking_id) REFERENCES dev.bookings(id) ON DELETE CASCADE,
  ADD CONSTRAINT fk_fl_tx_code FOREIGN KEY (transaction_code_id) REFERENCES dev.transaction_codes(id),
  ADD CONSTRAINT fk_fl_remittance FOREIGN KEY (remittance_id) REFERENCES dev.sales_remittances(id);

-- ============================================================
-- Triggers (updated_at)
-- ============================================================

DO $$
DECLARE
  t TEXT;
BEGIN
  FOR t IN
    SELECT unnest(ARRAY[
      'backoffice_users',
      'transaction_codes', 'tour_types', 'guides', 'service_items',
      'tour_type_templates', 'service_item_prices',
      'bookings', 'guests', 'flights', 'hotel_reservations', 'order_items',
      'groups', 'sales_remittances', 'folio_lines'
    ])
  LOOP
    EXECUTE format(
      'CREATE TRIGGER set_updated_at BEFORE UPDATE ON dev.%I FOR EACH ROW EXECUTE FUNCTION public.update_updated_at()',
      t
    );
  END LOOP;
END;
$$;

-- ============================================================
-- RLS — allow authenticated users
-- ============================================================

DO $$
DECLARE
  t TEXT;
BEGIN
  FOR t IN
    SELECT unnest(ARRAY[
      'backoffice_users',
      'transaction_codes', 'tour_types', 'guides', 'service_items',
      'tour_type_templates', 'service_item_prices',
      'bookings', 'booking_guides', 'guests', 'flights',
      'hotel_reservations', 'order_items',
      'groups', 'group_guides',
      'sales_remittances', 'folio_lines', 'change_logs'
    ])
  LOOP
    EXECUTE format('ALTER TABLE dev.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format(
      'CREATE POLICY "Authenticated access" ON dev.%I FOR ALL TO authenticated USING (true) WITH CHECK (true)',
      t
    );
  END LOOP;
END;
$$;

-- ============================================================
-- Grant usage to anon & authenticated roles (required for Supabase client)
-- ============================================================

GRANT USAGE ON SCHEMA dev TO anon, authenticated, service_role;
GRANT ALL ON ALL TABLES IN SCHEMA dev TO anon, authenticated, service_role;
GRANT ALL ON ALL SEQUENCES IN SCHEMA dev TO anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA dev GRANT ALL ON TABLES TO anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA dev GRANT ALL ON SEQUENCES TO anon, authenticated, service_role;

-- ============================================================
-- SNAPSHOT HELPER: Copy production data to dev
-- Usage: SELECT dev.snapshot_from_public();
-- ============================================================

CREATE OR REPLACE FUNCTION dev.snapshot_from_public()
RETURNS void AS $$
DECLARE
  t TEXT;
BEGIN
  -- Truncate all dev tables (in reverse FK order)
  FOR t IN
    SELECT unnest(ARRAY[
      'change_logs', 'folio_lines', 'sales_remittances',
      'order_items', 'hotel_reservations', 'flights', 'guests',
      'booking_guides', 'bookings',
      'group_guides', 'groups',
      'service_item_prices', 'tour_type_templates',
      'service_items', 'guides', 'tour_types', 'transaction_codes',
      'backoffice_users'
    ])
  LOOP
    EXECUTE format('TRUNCATE dev.%I CASCADE', t);
  END LOOP;

  -- Copy data (in FK order)
  FOR t IN
    SELECT unnest(ARRAY[
      'backoffice_users', 'transaction_codes', 'tour_types', 'guides',
      'service_items', 'tour_type_templates', 'service_item_prices',
      'groups', 'group_guides',
      'bookings', 'booking_guides', 'guests', 'flights',
      'hotel_reservations', 'order_items',
      'sales_remittances', 'folio_lines', 'change_logs'
    ])
  LOOP
    EXECUTE format('INSERT INTO dev.%I SELECT * FROM public.%I', t, t);
  END LOOP;
END;
$$ LANGUAGE plpgsql;
