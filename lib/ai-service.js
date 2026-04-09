const Anthropic = require("@anthropic-ai/sdk");
const { getSystemPrompt } = require("./hotel-knowledge");
const { supabase, getRecentMessages, saveMessage, addTokenUsage } = require("./supabase");

// ============================================
// Model Selection (rotation strategies)
// ============================================

let cachedModels = null;
let cachedConfig = null;
let cacheTime = 0;
const CACHE_TTL = 60 * 1000; // 1 minute

async function getActiveModelsAndConfig() {
  const now = Date.now();
  if (cachedModels && cachedConfig && now - cacheTime < CACHE_TTL) {
    return { models: cachedModels, config: cachedConfig };
  }

  const [modelsRes, configRes] = await Promise.all([
    supabase
      .from("ai_models")
      .select("*")
      .eq("active", true)
      .order("weight", { ascending: false }),
    supabase.from("ai_config").select("*").limit(1).single(),
  ]);

  cachedModels = modelsRes.data || [];
  cachedConfig = configRes.data || { rotation_strategy: "primary_fallback", last_model_index: 0 };
  cacheTime = now;

  return { models: cachedModels, config: cachedConfig };
}

/**
 * 根據策略選擇一個模型
 */
async function selectModel() {
  const { models, config } = await getActiveModelsAndConfig();

  if (models.length === 0) {
    // Fallback: 用環境變數的 Anthropic key（向後相容）
    return {
      provider: "anthropic",
      model_id: "claude-sonnet-4-6-20250514",
      api_key: process.env.ANTHROPIC_API_KEY,
      base_url: null,
      max_tokens: 500,
    };
  }

  if (models.length === 1) return models[0];

  switch (config.rotation_strategy) {
    case "round_robin": {
      const idx = (config.last_model_index + 1) % models.length;
      // Update index (fire-and-forget)
      supabase
        .from("ai_config")
        .update({ last_model_index: idx })
        .eq("id", config.id)
        .then(() => {});
      cachedConfig = { ...config, last_model_index: idx };
      return models[idx];
    }

    case "random": {
      // Weighted random
      const totalWeight = models.reduce((sum, m) => sum + m.weight, 0);
      let rand = Math.random() * totalWeight;
      for (const model of models) {
        rand -= model.weight;
        if (rand <= 0) return model;
      }
      return models[0];
    }

    case "weighted": {
      // Same as random (weighted probability)
      const total = models.reduce((sum, m) => sum + m.weight, 0);
      let r = Math.random() * total;
      for (const model of models) {
        r -= model.weight;
        if (r <= 0) return model;
      }
      return models[0];
    }

    case "primary_fallback":
    default:
      // Already sorted by weight desc, first one is primary
      return models[0];
  }
}

// ============================================
// Provider-specific API calls
// ============================================

/**
 * Call Anthropic Claude API
 */
async function callAnthropic(model, systemPrompt, messages) {
  const client = new Anthropic({ apiKey: model.api_key });
  const response = await client.messages.create({
    model: model.model_id,
    max_tokens: model.max_tokens || 500,
    system: systemPrompt,
    messages,
  });

  return {
    reply: response.content[0].text,
    totalTokens: response.usage.input_tokens + response.usage.output_tokens,
  };
}

/**
 * Call OpenAI-compatible API (DeepSeek, OpenAI, custom)
 */
async function callOpenAICompatible(model, systemPrompt, messages) {
  const baseUrl = model.base_url || "https://api.openai.com/v1";
  const url = `${baseUrl}/chat/completions`;

  const body = {
    model: model.model_id,
    max_tokens: model.max_tokens || 500,
    messages: [
      { role: "system", content: systemPrompt },
      ...messages,
    ],
  };

  const res = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${model.api_key}`,
    },
    body: JSON.stringify(body),
  });

  const data = await res.json();

  if (data.error) {
    throw new Error(data.error.message || JSON.stringify(data.error));
  }

  return {
    reply: data.choices[0].message.content,
    totalTokens: (data.usage?.total_tokens) || (data.usage?.prompt_tokens + data.usage?.completion_tokens) || 0,
  };
}

/**
 * 根據 provider 呼叫對應的 API
 */
async function callModel(model, systemPrompt, messages) {
  if (model.provider === "anthropic") {
    return callAnthropic(model, systemPrompt, messages);
  }
  // deepseek, openai, custom all use OpenAI-compatible API
  return callOpenAICompatible(model, systemPrompt, messages);
}

// ============================================
// Main entry point
// ============================================

/**
 * 用 AI API + 對話紀錄產生回覆
 * 支援多 provider 輪巡 + fallback
 * 回傳 { reply, totalTokens, modelUsed }
 */
async function getAIReply(lineUserId, userMessage) {
  const [history, systemPrompt] = await Promise.all([
    getRecentMessages(lineUserId),
    getSystemPrompt(),
  ]);

  const messages = [
    ...history.map((msg) => ({
      role: msg.role,
      content: msg.content,
    })),
    { role: "user", content: userMessage },
  ];

  // Try selected model, fallback to others if it fails
  const { models } = await getActiveModelsAndConfig();
  const selectedModel = await selectModel();

  let lastError = null;

  // Try selected model first
  const tryOrder = [selectedModel, ...models.filter((m) => m.id !== selectedModel.id)];

  for (const model of tryOrder) {
    try {
      console.log(`[AI] Trying model: ${model.name || model.model_id} (${model.provider})`);
      const { reply, totalTokens } = await callModel(model, systemPrompt, messages);

      // Save messages & track tokens
      await saveMessage(lineUserId, "user", userMessage, 0);
      await saveMessage(lineUserId, "assistant", reply, totalTokens);
      await addTokenUsage(lineUserId, totalTokens);

      return { reply, totalTokens, modelUsed: model.name || model.model_id };
    } catch (err) {
      console.error(`[AI] Model ${model.name || model.model_id} failed:`, err.message);
      lastError = err;
      // Clear cache so next request re-fetches models
      cachedModels = null;
    }
  }

  // All models failed
  throw lastError || new Error("No AI models available");
}

module.exports = { getAIReply };
