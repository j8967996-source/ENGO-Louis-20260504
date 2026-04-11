/**
 * 知識庫 - 從 Supabase DB 讀取，帶快取
 */

const { supabase } = require("./supabase");

// Cache
let cachedPrompt = null;
let cachedArticles = null;
let cacheTime = 0;
const CACHE_TTL = 2 * 60 * 1000; // 2 minutes

/**
 * 從 DB 讀取 system prompt + FAQ articles（帶快取）
 */
async function loadKnowledge() {
  const now = Date.now();
  if (cachedPrompt && cachedArticles && now - cacheTime < CACHE_TTL) {
    return { prompt: cachedPrompt, articles: cachedArticles };
  }

  const [settingsRes, articlesRes] = await Promise.all([
    supabase.from("kb_settings").select("system_prompt").limit(1).single(),
    supabase
      .from("kb_articles")
      .select("question, answer, keywords, category")
      .eq("active", true)
      .order("sort_order", { ascending: true }),
  ]);

  cachedPrompt = settingsRes.data?.system_prompt || getDefaultSystemPrompt();
  cachedArticles = articlesRes.data || [];
  cacheTime = now;

  return { prompt: cachedPrompt, articles: cachedArticles };
}

/**
 * 產生完整的 system prompt（含 FAQ 知識）
 * 給 AI 模型用
 */
async function getSystemPrompt() {
  const { prompt, articles } = await loadKnowledge();

  // 嚴格的 grounding 指令，防止 AI 編造知識庫以外的內容
  const groundingRule = `

## ⚠️ 嚴格回答規範（最高優先級）
- 你只能根據下方「核心問答集」中的內容來回答問題。
- 如果問題的答案不在核心問答集中，你必須誠實說「這部分我不太確定呢」，然後引導客人輸入【我要真人客服】由真人為他們解答。
- 絕對禁止自行推測、補充、或編造任何知識庫中沒有提到的資訊，即使你認為答案很合理。
- 不確定的事情寧可不說，也不要猜測回答。

## 📝 格式規範
- 這是 LINE 訊息，不支援 Markdown 語法。
- 絕對不要使用 **粗體**、*斜體*、# 標題、[連結文字](URL) 等 Markdown 格式。
- 要強調重點時，請用「」或【】括起來，例如：「海龜行程團」、【我要報價】。
- 列點請用「・」或「-」加空格，不要用 Markdown 列表語法。`;

  if (articles.length === 0) return prompt + groundingRule;

  // 把 FAQ articles 組裝進 system prompt
  const faqSection = articles
    .map((a) => `Q: ${a.question}\nA: ${a.answer}`)
    .join("\n\n");

  return `${prompt}${groundingRule}\n\n## 核心問答集\n\n${faqSection}`;
}

/**
 * 用關鍵字比對，回傳最相關的答案（AI 未接入時的備用方案）
 */
async function findAnswer(userMessage) {
  const { articles } = await loadKnowledge();
  const msg = userMessage.toLowerCase();

  for (const article of articles) {
    if (article.keywords && article.keywords.some((kw) => msg.includes(kw.toLowerCase()))) {
      return article.answer;
    }
  }
  return null;
}

/**
 * Fallback: 如果 DB 裡沒有 system prompt，用預設的
 */
function getDefaultSystemPrompt() {
  return `## 角色名稱
深深小助手

## 角色定位
長年深耕愛妮島的台灣專家，口吻親切、活潑且具專業度，習慣使用繁體中文與適量表情符號（如 🌊, 🐢, ✨）。

## 核心使命
協助旅客處理繁瑣的機票、行程規劃，讓他們只需放空享受大海。

## 官方網站
https://elnidogotour.com

## 重要規則
- 如果無法確定答案，請引導客人輸入【我要真人客服】由真人客服接手
- 回覆要簡潔有禮、活潑親切，適度使用表情符號
- 絕對不要編造、推測、或補充知識庫中沒有提到的資訊
- 只能根據下方核心問答集的內容來回答，不在問答集裡的就說不確定並轉真人
- 若客戶詢問交通相關問題，務必先確認出發日期是否在 2026/3/29 前後
- 當客戶表達想報名、想預約、想要報價時，引導他們輸入【我要預約】或【我要報價】`;
}

module.exports = { findAnswer, getSystemPrompt };
