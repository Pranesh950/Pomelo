import { WebSearchResponse, SearchResult, ProgressCallback } from "../shared/types";
import { DuckDuckGoSearch, SafeSearchType } from "@langchain/community/tools/duckduckgo_search";

const MIN_DELAY_MS = 4000;
let lastRequestTime = 0;
const requestLock = { locked: false };

async function rateLimitedCall<T>(fn: () => Promise<T>): Promise<T> {
  while (requestLock.locked) {
    await new Promise(r => setTimeout(r, 500));
  }
  requestLock.locked = true;
  try {
    const now = Date.now();
    const elapsed = now - lastRequestTime;
    if (elapsed < MIN_DELAY_MS) {
      await new Promise(r => setTimeout(r, MIN_DELAY_MS - elapsed + Math.random() * 2000));
    }
    lastRequestTime = Date.now();
    return await fn();
  } finally {
    requestLock.locked = false;
  }
}

async function runDuckDuckGoSearch(query: string): Promise<SearchResult[]> {
  const tool = new DuckDuckGoSearch({
    maxResults: 8,
    searchOptions: { safeSearch: SafeSearchType.STRICT }
  });
  const resultJson = await rateLimitedCall(() => tool.invoke(query));
  const parsed = JSON.parse(resultJson);
  if (!Array.isArray(parsed)) return [];
  return parsed.map((r: any, idx: number) => ({
    title: r.title || "",
    url: r.link || "",
    snippet: r.snippet || "",
    provider: "DuckDuckGo",
    rank: idx + 1
  })).filter(r => r.title && r.url && r.snippet);
}

async function runBingSearch(query: string): Promise<SearchResult[]> {
  const bingKey = process.env.BING_API_KEY;
  if (!bingKey || bingKey.trim() === "") throw new Error("BING_API_KEY not configured");

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 5000);

  try {
    const resp = await fetch(`https://api.bing.microsoft.com/v7.0/search?q=${encodeURIComponent(query)}&count=8`, {
      method: "GET",
      headers: { "Ocp-Apim-Subscription-Key": bingKey },
      signal: controller.signal,
    });
    clearTimeout(timeoutId);
    if (!resp.ok) throw new Error(`Bing API returned ${resp.status}`);
    const data = await resp.json();
    return (data.webPages?.value || []).slice(0, 8).map((r: any, idx: number) => ({
      title: r.name || "",
      url: r.url || "",
      snippet: r.snippet || "",
      provider: "Bing",
      rank: idx + 1
    })).filter(r => r.title && r.url);
  } catch (e: any) {
    clearTimeout(timeoutId);
    throw e;
  }
}

async function runSerperSearch(query: string): Promise<SearchResult[]> {
  const serperKey = process.env.SERPER_API_KEY;
  if (!serperKey || serperKey.trim() === "") throw new Error("SERPER_API_KEY not configured");

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 3000);

  try {
    const resp = await fetch("https://google.serper.dev/search", {
      method: "POST",
      headers: { "X-API-KEY": serperKey, "Content-Type": "application/json" },
      body: JSON.stringify({ q: query, num: 8 }),
      signal: controller.signal,
    });
    clearTimeout(timeoutId);
    if (!resp.ok) throw new Error(`Serper returned ${resp.status}`);
    const data = await resp.json();
    return (data.organic || []).slice(0, 8).map((r: any, idx: number) => ({
      title: r.title || "",
      url: r.link || "",
      snippet: r.snippet || "",
      provider: "Serper",
      rank: idx + 1
    })).filter(r => r.title && r.url);
  } catch (e: any) {
    clearTimeout(timeoutId);
    throw e;
  }
}

async function runGoogleCustomSearch(query: string): Promise<SearchResult[]> {
  const { GoogleCustomSearch } = await import("@langchain/community/tools/google_custom_search");
  const tool = new GoogleCustomSearch();
  const resultJson = await tool.invoke(query);
  const parsed = JSON.parse(resultJson);
  if (!Array.isArray(parsed)) return [];
  return parsed.map((r: any, idx: number) => ({
    title: r.title || "",
    url: r.link || "",
    snippet: r.snippet || "",
    provider: "Google",
    rank: idx + 1
  })).filter(r => r.title && r.url);
}

class Semaphore {
  private permits: number;
  private waitQueue: Array<() => void> = [];

  constructor(permits: number) {
    this.permits = permits;
  }

  async acquire(): Promise<void> {
    if (this.permits > 0) {
      this.permits--;
      return;
    }
    return new Promise(resolve => this.waitQueue.push(resolve));
  }

  release(): void {
    this.permits++;
    if (this.waitQueue.length > 0) {
      const next = this.waitQueue.shift();
      if (next) {
        this.permits--;
        next();
      }
    }
  }

  async run<T>(fn: () => Promise<T>): Promise<T> {
    await this.acquire();
    try {
      return await fn();
    } finally {
      this.release();
    }
  }
}

const SEARCH_SEMAPHORE = new Semaphore(4);

export async function runWebSearch(query: string, tempId?: string, onProgress?: ProgressCallback): Promise<WebSearchResponse> {
  return SEARCH_SEMAPHORE.run(async () => {
    const providers: { name: string; fn: (q: string) => Promise<SearchResult[]> }[] = [
      { name: "DuckDuckGo", fn: runDuckDuckGoSearch },
      { name: "Bing", fn: runBingSearch },
      { name: "Serper", fn: runSerperSearch },
      { name: "Google", fn: runGoogleCustomSearch },
    ];

    for (const provider of providers) {
      try {
        if (onProgress) onProgress({ stage: `search:${provider.name}`, percent: 0, message: `Querying ${provider.name}: "${query}"` });
        const results = await provider.fn(query);
        if (results && results.length > 0) {
          if (onProgress) onProgress({ stage: `search:${provider.name}`, percent: 100, message: `${provider.name} succeeded with ${results.length} results` });
          return { provider: provider.name, query, results };
        }
        if (onProgress) onProgress({ stage: `search:${provider.name}`, percent: 0, message: `${provider.name} returned 0 results` });
      } catch (e: any) {
        if (onProgress) onProgress({ stage: `search:${provider.name}`, percent: 0, message: `${provider.name} failed: ${e.message}` });
      }
    }

    return { provider: "none", query, results: [], error: "All search providers unavailable" };
  });
}

export async function runParallelSearches(
  queries: string[],
  tempId?: string,
  onProgress?: ProgressCallback
): Promise<WebSearchResponse[]> {
  const results = await Promise.all(
    queries.map(q => runWebSearch(q, tempId, onProgress).catch(e => ({ provider: "none", query: q, results: [], error: String(e) })))
  );
  return results;
}

export function deduplicateSearchResults(responses: WebSearchResponse[]): WebSearchResponse[] {
  const seenUrls = new Set<string>();
  return responses.map(r => ({
    ...r,
    results: r.results.filter(res => {
      if (seenUrls.has(res.url)) return false;
      seenUrls.add(res.url);
      return true;
    })
  })).filter(r => r.results.length > 0);
}
