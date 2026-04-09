const { messagingApi, validateSignature } = require("@line/bot-sdk");
const { getAIReply } = require("../lib/ai-service");
const {
  supabase,
  getUserStatus,
  isOverLimit,
  switchToHuman,
  switchToAI,
  saveMessage,
} = require("../lib/supabase");

// ============================================
// LINE Config: 從 DB 讀取，帶快取
// ============================================
let cachedLineConfig = null;
let lineConfigTime = 0;
const LINE_CACHE_TTL = 60 * 1000; // 1 minute

async function getLineConfig() {
  const now = Date.now();
  if (cachedLineConfig && now - lineConfigTime < LINE_CACHE_TTL) {
    return cachedLineConfig;
  }

  const { data } = await supabase
    .from("ai_config")
    .select("line_channel_access_token, line_channel_secret")
    .limit(1)
    .single();

  if (data && data.line_channel_access_token && data.line_channel_secret) {
    cachedLineConfig = {
      channelAccessToken: data.line_channel_access_token,
      channelSecret: data.line_channel_secret,
    };
  } else {
    // Fallback to env vars
    cachedLineConfig = {
      channelAccessToken: process.env.LINE_CHANNEL_ACCESS_TOKEN || "",
      channelSecret: process.env.LINE_CHANNEL_SECRET || "",
    };
  }

  lineConfigTime = now;
  return cachedLineConfig;
}

// 觸發轉真人的關鍵字
const HUMAN_KEYWORDS = ["我要真人客服", "真人客服"];

// 真人客服切回 AI 的指令（由客服人員輸入）
const AI_RESUME_KEYWORD = "/ai";

/**
 * 處理單一 LINE event
 */
async function handleEvent(event, client) {
  if (event.type !== "message" || event.message.type !== "text") {
    return null;
  }

  const userMessage = event.message.text.trim();
  const userId = event.source.userId;

  console.log(`[${userId}] 收到: ${userMessage}`);

  const { status, tokensUsed } = await getUserStatus(userId);

  // --- 真人客服模式 ---
  if (status === "human") {
    if (userMessage === AI_RESUME_KEYWORD) {
      await switchToAI(userId);
      return client.replyMessage({
        replyToken: event.replyToken,
        messages: [
          {
            type: "text",
            text: "已切換回 AI 小助手模式 🤖 有任何問題都可以問我喔！",
          },
        ],
      });
    }

    // 真人模式下，AI 不回覆，儲存訊息供真人客服參考
    await saveMessage(userId, "user", userMessage);
    return null;
  }

  // --- AI 模式 ---

  // 檢查是否要轉真人客服
  if (HUMAN_KEYWORDS.some((kw) => userMessage.includes(kw))) {
    await switchToHuman(userId);
    await saveMessage(userId, "user", userMessage);
    return client.replyMessage({
      replyToken: event.replyToken,
      messages: [
        {
          type: "text",
          text: "好的，已為您轉接真人客服 🙋 請稍候，我們的客服人員會盡快回覆您！",
        },
      ],
    });
  }

  // 檢查 token 額度
  if (isOverLimit(tokensUsed)) {
    await switchToHuman(userId);
    await saveMessage(userId, "user", userMessage);
    return client.replyMessage({
      replyToken: event.replyToken,
      messages: [
        {
          type: "text",
          text: "感謝您的耐心詢問 ✨ 為了提供您更好的服務品質，接下來將由真人客服為您服務，請稍候！",
        },
      ],
    });
  }

  // AI 回覆
  try {
    const { reply } = await getAIReply(userId, userMessage);
    return client.replyMessage({
      replyToken: event.replyToken,
      messages: [{ type: "text", text: reply }],
    });
  } catch (err) {
    console.error("AI 回覆失敗:", err);
    return client.replyMessage({
      replyToken: event.replyToken,
      messages: [
        {
          type: "text",
          text: "抱歉，系統暫時忙碌中 😅 請稍後再試，或輸入「真人客服」由專人為您服務！",
        },
      ],
    });
  }
}

/**
 * Vercel Serverless Function handler
 */
module.exports = async (req, res) => {
  if (req.method === "GET") {
    return res
      .status(200)
      .json({ status: "ok", message: "深深小助手 LINE Bot is running" });
  }

  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  // 從 DB 讀取 LINE config
  const config = await getLineConfig();

  const signature = req.headers["x-line-signature"];
  const body = JSON.stringify(req.body);

  if (!validateSignature(body, config.channelSecret, signature)) {
    console.error("Invalid signature");
    return res.status(401).json({ error: "Invalid signature" });
  }

  // 每次 request 建立 client（config 可能隨時更新）
  const client = new messagingApi.MessagingApiClient({
    channelAccessToken: config.channelAccessToken,
  });

  try {
    const events = req.body.events || [];
    await Promise.all(events.map((event) => handleEvent(event, client)));
    return res.status(200).json({ success: true });
  } catch (err) {
    console.error("Webhook error:", err);
    return res.status(500).json({ error: "Internal server error" });
  }
};
