import { LLMClient, LLMClientOptions } from "../shared/types";
import { ChatOpenAI } from "@langchain/openai";
import { ChatGoogleGenerativeAI } from "@langchain/google-genai";

const brokenOpenRouterModels = new Set<string>();
const rateLimitedOpenRouterModels = new Map<string, number>();
const brokenGeminiKeys = new Set<string>();
const workingOpenRouterConfig = new Map<string, { key: string; model: string }>();
let openRouterOutOfCredits = false;
let nvidiaNimOutOfCredits = false;
const brokenNvidiaNimModels = new Set<string>();
const geminiSemaphore = { permits: 2, queue: [] as (() => void)[], async acquire() { if (this.permits > 0) { this.permits--; return; } await new Promise<void>(r => this.queue.push(r)); }, release() { if (this.queue.length > 0) { const next = this.queue.shift()!; next(); } else { this.permits++; } } };
const preferredProviderForPipeline = new Map<string, 'gemini' | 'openrouter' | 'nvidia'>();

function getErrorMessage(err: any): string {
  if (!err) return "Unknown error";
  if (typeof err === "string") return err;
  const msg = err.message;
  if (typeof msg === "string" && msg.trim()) return msg;
  return String(err);
}

function isModelBroken(model: string): boolean {
  return brokenOpenRouterModels.has(model);
}

function isModelRateLimited(model: string): boolean {
  const until = rateLimitedOpenRouterModels.get(model);
  return until ? Date.now() < until : false;
}

async function callOpenRouterSingle(
  apiKey: string,
  model: string,
  systemPrompt?: string,
  userPrompt?: string,
  options: { temperature?: number; maxTokens?: number; responseJson?: boolean } = {}
): Promise<string> {
  const chat = new ChatOpenAI({
    model,
    apiKey,
    temperature: options.temperature ?? 0.6,
    maxTokens: options.maxTokens ?? 4096,
    configuration: { baseURL: "https://openrouter.ai/api/v1" },
    modelKwargs: options.responseJson ? { response_format: { type: "json_object" } } : undefined,
  });

  const messages = [];
  if (systemPrompt) messages.push({ role: "system", content: systemPrompt });
  if (userPrompt) messages.push({ role: "user", content: userPrompt });

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 180000);

  try {
    const response = await chat.invoke(messages, { signal: controller.signal });
    clearTimeout(timeoutId);
    const text = typeof response.content === "string" ? response.content : JSON.stringify(response.content);
    if (!text) throw new Error(`OpenRouter returned empty content for model ${model}`);
    return text;
  } catch (err: any) {
    clearTimeout(timeoutId);
    const errText = String(err.message || err);
    if (errText.includes("401") || errText.includes("Key Invalid")) throw new Error(`OpenRouter Key Invalid (401)`);
    if (errText.includes("402") || errText.toLowerCase().includes("credits") || errText.toLowerCase().includes("afford") || errText.toLowerCase().includes("billing")) throw new Error("OpenRouter out of credits (402)");
    if (errText.includes("429") || errText.toLowerCase().includes("rate limit")) {
      rateLimitedOpenRouterModels.set(model, Date.now() + 45000);
    }
    if (errText.includes("404") || errText.toLowerCase().includes("no endpoints found") || errText.toLowerCase().includes("unavailable")) {
      brokenOpenRouterModels.add(model);
    }
    throw err;
  }
}

async function callOpenRouterWithFallback(options: LLMClientOptions): Promise<string> {
  const hasOpenRouterKey = !!process.env.OPENROUTER_API_KEY && process.env.OPENROUTER_API_KEY.trim() !== "";
  if (!hasOpenRouterKey) throw new Error("No OpenRouter key");

  const openRouterKeys = [
    process.env.OPENROUTER_API_KEY,
    process.env.OPENROUTER_API_KEY_BACKUP,
  ].filter((k): k is string => !!k && k.trim() !== "");

  if (options.tempId && workingOpenRouterConfig.has(options.tempId)) {
    const wrk = workingOpenRouterConfig.get(options.tempId)!;
    try {
      return await callOpenRouterSingle(wrk.key, wrk.model, options.systemPrompt, options.userPrompt, options);
    } catch {
      workingOpenRouterConfig.delete(options.tempId);
    }
  }

  const favModel = process.env.OPENROUTER_MODEL || "openrouter/free";
  const fallbackModels = [
    favModel,
    "openrouter/free",
    "meta-llama/llama-3.2-3b-instruct"
  ].filter((m, i, a) => a.indexOf(m) === i && m && m.trim() !== "");

  let lastError: Error | null = null;
  for (const apiKey of openRouterKeys) {
    for (const model of fallbackModels) {
      if (isModelBroken(model) || isModelRateLimited(model)) continue;
      try {
        const result = await callOpenRouterSingle(apiKey, model, options.systemPrompt, options.userPrompt, options);
        openRouterOutOfCredits = false;
        if (options.tempId) {
          workingOpenRouterConfig.set(options.tempId, { key: apiKey, model });
        }
        return result;
      } catch (err: any) {
        lastError = err;
        const errText = String(err.message || err);
        if (errText.includes("Key Invalid") || errText.includes("401")) continue;
        if (errText.includes("out of credits") || errText.includes("402")) { openRouterOutOfCredits = true; continue; }
      }
    }
  }

  if (options.tempId) workingOpenRouterConfig.delete(options.tempId);
  throw lastError || new Error("All OpenRouter attempts failed");
}

async function callNvidiaNimSingle(
  apiKey: string,
  model: string,
  systemPrompt?: string,
  userPrompt?: string,
  options: { temperature?: number; maxTokens?: number; responseJson?: boolean } = {}
): Promise<string> {
  const chat = new ChatOpenAI({
    model,
    apiKey,
    temperature: options.temperature ?? 0.6,
    maxTokens: options.maxTokens ?? 4096,
    configuration: { baseURL: "https://integrate.api.nvidia.com/v1" },
    modelKwargs: options.responseJson ? { response_format: { type: "json_object" } } : undefined,
  });

  const messages = [];
  if (systemPrompt) messages.push({ role: "system", content: systemPrompt });
  if (userPrompt) messages.push({ role: "user", content: userPrompt });

  try {
    const response = await chat.invoke(messages);
    const text = typeof response.content === "string" ? response.content : JSON.stringify(response.content);
    if (!text) throw new Error(`NVIDIA NIM returned empty content for model ${model}`);
    return text;
  } catch (err: any) {
    const errText = String(err.message || err);
    if (errText.includes("401") || errText.includes("Key Invalid")) throw new Error("NVIDIA NIM Key Invalid (401)");
    if (errText.includes("402") || errText.includes("403") || errText.toLowerCase().includes("credits") || errText.toLowerCase().includes("quota")) {
      throw new Error("NVIDIA NIM out of credits");
    }
    throw err;
  }
}

async function callNvidiaWithFallback(options: LLMClientOptions): Promise<string> {
  const nvidiaKeys = [
    process.env.NVIDIA_NIM_API_KEY,
    process.env.NVIDIA_NIM_API_KEY_BACKUP,
  ].filter((k): k is string => !!k && k.trim() !== "");

  if (nvidiaKeys.length === 0) throw new Error("No NVIDIA NIM key");

  const models = [
    process.env.NVIDIA_NIM_MODEL || "meta/llama-3.2-3b-instruct",
    "meta/llama-3.2-3b-instruct",
    "mistralai/mistral-7b-instruct-v0.3",
  ].filter((m, i, a) => a.indexOf(m) === i && m && m.trim() !== "");

  let lastError: Error | null = null;
  for (const apiKey of nvidiaKeys) {
    for (const model of models) {
      if (brokenNvidiaNimModels.has(model)) continue;
      try {
        return await callNvidiaNimSingle(apiKey, model, options.systemPrompt, options.userPrompt, options);
      } catch (err: any) {
        lastError = err;
        const errText = String(err.message || err);
        if (errText.includes("Key Invalid") || errText.includes("401")) continue;
        if (errText.includes("404") || errText.toLowerCase().includes("not found") || errText.toLowerCase().includes("unavailable")) {
          brokenNvidiaNimModels.add(model);
        }
        if (errText.includes("out of credits") || errText.includes("quota") || errText.includes("402") || errText.includes("403")) {
          nvidiaNimOutOfCredits = true;
          continue;
        }
      }
    }
  }

  throw lastError || new Error("All NVIDIA NIM attempts failed");
}

async function tryGeminiKey(
  options: LLMClientOptions,
  apiKey: string,
  keyLabel: string
): Promise<string | null> {
  try {
    await geminiSemaphore.acquire();
    try {
      const chat = new ChatGoogleGenerativeAI({
        model: "gemini-2.5-flash",
        apiKey,
        temperature: options.temperature ?? 0.6,
        maxOutputTokens: options.maxTokens,
      });

      const messages = [];
      if (options.systemPrompt) messages.push({ role: "system", content: options.systemPrompt });
      messages.push({ role: "user", content: options.userPrompt });

      const config: any = {};
      if (options.responseJson) {
        config.responseMimeType = "application/json";
      }

      const response = await chat.invoke(messages, config);
      const text = typeof response.content === "string" ? response.content : JSON.stringify(response.content);
      if (!text) throw new Error("Gemini returned empty text response");
      return text;
    } finally {
      geminiSemaphore.release();
    }
  } catch (err: any) {
    const errStr = getErrorMessage(err);
    if (errStr.includes("API_KEY_INVALID") || errStr.includes("API key not valid")) {
      brokenGeminiKeys.add(apiKey);
    }
    const isQuotaExceeded = errStr.toLowerCase().includes("exceeded your current quota") ||
      errStr.toLowerCase().includes("billing details") ||
      errStr.toLowerCase().includes("check your plan") ||
      errStr.toLowerCase().includes("out of credits") ||
      errStr.toLowerCase().includes("quota limit");
    if (isQuotaExceeded) brokenGeminiKeys.add(apiKey);
    return null;
  }
}

async function executeDirectGemini(options: LLMClientOptions): Promise<string> {
  const allKeys = [
    { key: process.env.GEMINI_API_KEY, label: "primary" },
    { key: process.env.GEMINI_API_KEY_BACKUP, label: "backup" },
  ].filter(k => k.key && k.key.trim() !== "");

  if (allKeys.length === 0) throw new Error("No Gemini keys");

  for (const { key, label } of allKeys) {
    if (brokenGeminiKeys.has(key!)) continue;
    const result = await tryGeminiKey(options, key!, label);
    if (result !== null) return result;
  }

  throw new Error("All Gemini keys failed");
}

async function streamOpenRouter(
  options: LLMClientOptions,
  onToken: (token: string) => void
): Promise<string> {
  const hasOpenRouterKey = !!process.env.OPENROUTER_API_KEY && process.env.OPENROUTER_API_KEY.trim() !== "";
  if (!hasOpenRouterKey) throw new Error("No OpenRouter key for streaming");

  const openRouterKeys = [
    process.env.OPENROUTER_API_KEY,
    process.env.OPENROUTER_API_KEY_BACKUP,
  ].filter((k): k is string => !!k && k.trim() !== "");

  const favModel = process.env.OPENROUTER_MODEL || "openrouter/free";
  const models = [favModel, "openrouter/free"].filter((m, i, a) => a.indexOf(m) === i);

  for (const apiKey of openRouterKeys) {
    for (const model of models) {
      if (isModelBroken(model) || isModelRateLimited(model)) continue;
      try {
        const chat = new ChatOpenAI({
          model,
          apiKey,
          temperature: options.temperature ?? 0.6,
          maxTokens: options.maxTokens ?? 4096,
          configuration: { baseURL: "https://openrouter.ai/api/v1" },
          streaming: true,
        });

        const messages = [];
        if (options.systemPrompt) messages.push({ role: "system", content: options.systemPrompt });
        messages.push({ role: "user", content: options.userPrompt });

        let fullText = "";
        const stream = await chat.stream(messages);
        for await (const chunk of stream) {
          const token = typeof chunk.content === "string" ? chunk.content : "";
          if (token) {
            fullText += token;
            onToken(token);
          }
        }

        if (options.tempId) {
          workingOpenRouterConfig.set(options.tempId, { key: apiKey, model });
        }
        return fullText;
      } catch {
        continue;
      }
    }
  }

  throw new Error("All OpenRouter streaming attempts failed");
}

export const llmClient: LLMClient = {
  async call(options: LLMClientOptions): Promise<string> {
    const hasGeminiKey = !!process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim() !== "";
    const hasOpenRouterKey = !!process.env.OPENROUTER_API_KEY && process.env.OPENROUTER_API_KEY.trim() !== "";
    const hasNvidiaKey = !!process.env.NVIDIA_NIM_API_KEY && process.env.NVIDIA_NIM_API_KEY.trim() !== "";

    const preferred = options.tempId ? preferredProviderForPipeline.get(options.tempId) : undefined;

    if (hasOpenRouterKey && preferred !== 'gemini' && preferred !== 'nvidia' && !openRouterOutOfCredits) {
      try {
        const result = await callOpenRouterWithFallback(options);
        if (options.tempId) preferredProviderForPipeline.set(options.tempId, 'openrouter');
        return result;
      } catch (err: any) {
        if (options.tempId && preferred === 'openrouter') preferredProviderForPipeline.delete(options.tempId);
      }
    }

    if (hasNvidiaKey && preferred !== 'gemini' && preferred !== 'openrouter' && !nvidiaNimOutOfCredits) {
      try {
        const result = await callNvidiaWithFallback(options);
        if (options.tempId) preferredProviderForPipeline.set(options.tempId, 'nvidia');
        return result;
      } catch (err: any) {
        if (options.tempId && preferred === 'nvidia') preferredProviderForPipeline.delete(options.tempId);
      }
    }

    if (hasGeminiKey && preferred !== 'openrouter' && preferred !== 'nvidia') {
      try {
        const result = await executeDirectGemini(options);
        if (options.tempId) preferredProviderForPipeline.set(options.tempId, 'gemini');
        return result;
      } catch (err) {
        if (options.tempId && preferred === 'gemini') preferredProviderForPipeline.delete(options.tempId);
      }
    }

    throw new Error("No available API keys");
  },

  async stream(options: LLMClientOptions, onToken: (token: string) => void): Promise<string> {
    const hasOpenRouterKey = !!process.env.OPENROUTER_API_KEY && process.env.OPENROUTER_API_KEY.trim() !== "";
    if (!hasOpenRouterKey) throw new Error("Streaming only available via OpenRouter");

    return streamOpenRouter(options, onToken);
  }
};

export function clearPipelineState(tempId: string) {
  preferredProviderForPipeline.delete(tempId);
  workingOpenRouterConfig.delete(tempId);
}
