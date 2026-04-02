-- 在 Supabase SQL Editor 中執行此腳本來建立資料表

-- 用戶狀態表：追蹤每個 LINE 用戶目前是 AI 服務還是真人服務
CREATE TABLE user_status (
  line_user_id TEXT PRIMARY KEY,
  status TEXT NOT NULL DEFAULT 'ai' CHECK (status IN ('ai', 'human')),
  display_name TEXT,
  tokens_used INT NOT NULL DEFAULT 0,
  tokens_reset_at TIMESTAMPTZ DEFAULT NOW(),
  switched_at TIMESTAMPTZ DEFAULT NOW(),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 對話紀錄表：儲存所有訊息
CREATE TABLE messages (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  line_user_id TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('user', 'assistant')),
  content TEXT NOT NULL,
  tokens INT DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 建立索引加速查詢
CREATE INDEX idx_messages_user_time ON messages (line_user_id, created_at DESC);
CREATE INDEX idx_user_status_status ON user_status (status);
