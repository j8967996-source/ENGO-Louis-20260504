-- Migration v3d: 新增客服通知群組 ID
-- 在 Supabase SQL Editor 中執行此腳本

ALTER TABLE ai_config
  ADD COLUMN notify_group_id TEXT DEFAULT NULL;
