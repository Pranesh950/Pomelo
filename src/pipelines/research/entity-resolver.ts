import { WebSearchResponse, SearchResult, ProgressCallback } from "../shared/types";
import { runWebSearch } from "./search-orchestrator";

export interface ResolvedEntity {
  canonicalName: string;
  domain?: string;
  crunchbaseId?: string;
  aliases: string[];
  confidence: number;
  industry?: string;
}

async function searchEntity(name: string, tempId?: string): Promise<WebSearchResponse> {
  const queries = [
    `"${name}" official website`,
    `"${name}" company`,
    `"${name}" Crunchbase`,
    `"${name}" LinkedIn company`,
  ];
  
  const results = await Promise.all(
    queries.map(q => runWebSearch(q, tempId).catch(() => ({ provider: "none", query: q, results: [], error: "failed" })))
  );
  return { provider: "combined", query: name, results: results.flatMap(r => r.results) };
}

function extractDomain(url: string): string | null {
  try {
    return new URL(url).hostname.replace("www.", "");
  } catch {
    return null;
  }
}

function scoreEntityMatch(name: string, results: SearchResult[]): { domain?: string; confidence: number; aliases: string[] } {
  const nameLower = name.toLowerCase();
  const domains = new Map<string, number>();
  const aliases = new Set<string>();
  
  for (const r of results) {
    const domain = extractDomain(r.url);
    if (domain) {
      const score = domains.get(domain) || 0;
      domains.set(domain, score + 1);
    }
    
    const titleLower = r.title.toLowerCase();
    const snippetLower = r.snippet.toLowerCase();
    
    if (titleLower.includes(nameLower) || snippetLower.includes(nameLower)) {
      const words = titleLower.split(/\s+/).filter(w => w.length > 2);
      for (const w of words) aliases.add(w);
    }
  }
  
  let bestDomain: string | undefined;
  let bestScore = 0;
  for (const [domain, score] of domains) {
    if (score > bestScore) {
      bestScore = score;
      bestDomain = domain;
    }
  }
  
  return {
    domain: bestDomain,
    confidence: Math.min(bestScore / 3, 1),
    aliases: Array.from(aliases).slice(0, 10)
  };
}

export async function resolveEntity(
  name: string,
  websiteUrl?: string,
  tempId?: string,
  onProgress?: ProgressCallback
): Promise<ResolvedEntity> {
  if (onProgress) onProgress({ stage: "entity-resolve", percent: 10, message: `Resolving entity: ${name}` });
  
  const providedDomain = websiteUrl ? extractDomain(websiteUrl) : undefined;
  const searchResults = await searchEntity(name, tempId);
  
  if (onProgress) onProgress({ stage: "entity-resolve", percent: 60, message: "Scoring entity matches" });
  
  const { domain, confidence, aliases } = scoreEntityMatch(name, searchResults.results);
  
  const finalDomain = providedDomain || domain;
  const finalConfidence = providedDomain ? Math.max(confidence, 0.9) : confidence;
  
  if (onProgress) onProgress({ stage: "entity-resolve", percent: 100, message: `Resolved: ${name} → ${finalDomain || "unknown domain"} (confidence: ${Math.round(finalConfidence * 100)}%)` });
  
  return {
    canonicalName: name,
    domain: finalDomain,
    aliases,
    confidence: finalConfidence,
    industry: undefined
  };
}