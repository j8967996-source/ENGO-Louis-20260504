const { messagingApi, middleware, validateSignature } = require("@line/bot-sdk");
const { getAIReply } = require("../lib/ai-service");

const config = {
  channelAccessToken: process.env.LINE_CHANNEL_ACCESS_TOKEN,
  channelSecret: process.env.LINE_CHANNEL_SECRET,
};

const client = new messagingApi.MessagingApiClient({
  channelAccessToken: config.channelAccessToken,
});

/**
 * 處理單一 LINE event
 */
async function handleEvent(event) {
  // 只處理文字訊息
  if (event.type !== "message" || event.message.type !== "text") {
    return null;
  }

  const userMessage = event.message.text;
  console.log(`收到訊息: ${userMessage}`);

  try {
    const replyText = await getAIReply(userMessage);

    return client.replyMessage({
      replyToken: event.replyToken,
      messages: [{ type: "text", text: replyText }],
    });
  } catch (err) {
    console.error("回覆失敗:", err);
    return client.replyMessage({
      replyToken: event.replyToken,
      messages: [
        {
          type: "text",
          text: "抱歉，系統暫時無法處理您的訊息，請稍後再試或撥打客服專線。",
        },
      ],
    });
  }
}

/**
 * Vercel Serverless Function handler
 */
module.exports = async (req, res) => {
  // 處理 GET 請求（用於健康檢查）
  if (req.method === "GET") {
    return res.status(200).json({ status: "ok", message: "HHG LINE Bot is running" });
  }

  // 只接受 POST
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  // 驗證 LINE signature
  const signature = req.headers["x-line-signature"];
  const body = JSON.stringify(req.body);

  if (!validateSignature(body, config.channelSecret, signature)) {
    console.error("Invalid signature");
    return res.status(401).json({ error: "Invalid signature" });
  }

  // 處理所有 events
  try {
    const events = req.body.events || [];
    await Promise.all(events.map(handleEvent));
    return res.status(200).json({ success: true });
  } catch (err) {
    console.error("Webhook error:", err);
    return res.status(500).json({ error: "Internal server error" });
  }
};
