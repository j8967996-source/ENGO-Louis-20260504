-- Migration v3b: 把 LINE 設定加進 ai_config（從 env 搬到 DB）
-- 在 Supabase SQL Editor 中執行此腳本

ALTER TABLE ai_config
  ADD COLUMN line_channel_access_token TEXT NOT NULL DEFAULT '',
  ADD COLUMN line_channel_secret TEXT NOT NULL DEFAULT '';
