-- Migration v3c: 把轉真人/轉AI的關鍵字從程式碼搬到 DB
-- 在 Supabase SQL Editor 中執行此腳本

-- 轉真人客服的觸發關鍵字（客人說的）
ALTER TABLE ai_config
  ADD COLUMN human_keywords TEXT[] NOT NULL DEFAULT ARRAY[
    '真人客服', '轉接客服', '轉客服', '找客服', '我要客服', '人工客服',
    '找真人', '轉真人', '我要真人',
    '人呢', '有人嗎', '有人在嗎',
    '我要預約', '我要報價'
  ];

-- 客服人員切回 AI 模式的關鍵字（客服人員說的，自然口吻）
ALTER TABLE ai_config
  ADD COLUMN ai_resume_keywords TEXT[] NOT NULL DEFAULT ARRAY[
    '小編下班', '小編告退', '交給AI', '交給ai', '/ai'
  ];
