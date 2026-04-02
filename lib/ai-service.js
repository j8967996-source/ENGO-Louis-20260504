const { findAnswer, getSystemPrompt } = require("./hotel-knowledge");

/**
 * AI 回覆服務
 * 目前使用關鍵字比對，之後可替換為 Claude / OpenAI API
 */
async function getAIReply(userMessage) {
  // 第一層：關鍵字比對 FAQ
  const faqAnswer = findAnswer(userMessage);
  if (faqAnswer) {
    return faqAnswer;
  }

  // TODO: 接入 AI API 後，取消下方註解並選擇一個 AI 服務

  // --- Claude API ---
  // return await callClaude(userMessage);

  // --- OpenAI API ---
  // return await callOpenAI(userMessage);

  // 預設回覆（AI 接入前）
  return "感謝您的訊息！目前我是簡易自動回覆機器人。\n如需進一步協助，請撥打客服專線或留下您的聯絡方式，將有專人為您服務。";
}

/**
 * Claude API 呼叫（之後啟用）
 */
async function callClaude(userMessage) {
  const Anthropic = require("@anthropic-ai/sdk");
  const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

  const response = await client.messages.create({
    model: "claude-sonnet-4-6-20250514",
    max_tokens: 500,
    system: getSystemPrompt(),
    messages: [{ role: "user", content: userMessage }],
  });

  return response.content[0].text;
}

/**
 * OpenAI API 呼叫（之後啟用）
 */
async function callOpenAI(userMessage) {
  const OpenAI = require("openai");
  const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

  const response = await client.chat.completions.create({
    model: "gpt-4o-mini",
    max_tokens: 500,
    messages: [
      { role: "system", content: getSystemPrompt() },
      { role: "user", content: userMessage },
    ],
  });

  return response.choices[0].message.content;
}

module.exports = { getAIReply };
