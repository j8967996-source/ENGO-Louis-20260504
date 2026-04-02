const Anthropic = require("@anthropic-ai/sdk");
const { getSystemPrompt } = require("./hotel-knowledge");
const { getRecentMessages, saveMessage, addTokenUsage } = require("./supabase");

const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

/**
 * 用 Claude API + 對話紀錄產生回覆
 * 回傳 { reply, totalTokens }
 */
async function getAIReply(lineUserId, userMessage) {
  const history = await getRecentMessages(lineUserId);

  const messages = [
    ...history.map((msg) => ({
      role: msg.role,
      content: msg.content,
    })),
    { role: "user", content: userMessage },
  ];

  const response = await client.messages.create({
    model: "claude-sonnet-4-6-20250514",
    max_tokens: 500,
    system: getSystemPrompt(),
    messages,
  });

  const replyText = response.content[0].text;
  const totalTokens = response.usage.input_tokens + response.usage.output_tokens;

  // 儲存訊息 & 累加 token
  await saveMessage(lineUserId, "user", userMessage, 0);
  await saveMessage(lineUserId, "assistant", replyText, totalTokens);
  await addTokenUsage(lineUserId, totalTokens);

  return { reply: replyText, totalTokens };
}

module.exports = { getAIReply };
