import { SearchResult } from "../shared/types";
import { llmClient } from "../providers/llm-client";

export async function runSecGuard(
  entityName: string,
  industry: string,
  searchResults: SearchResult[],
  tempId?: string
): Promise<{ isPublic: boolean; decision: string }> {
  const searchBlock = searchResults && searchResults.length > 0
    ? "\nSEARCH RESULTS:\n" + searchResults.map((r, idx) => `[Result ${idx + 1}]:\nTitle: ${r.title}\nURL: ${r.url}\nSnippet: ${r.snippet}`).join("\n\n")
    : "No search results available.";
  
  const prompt = `You are Agent-0 (SEC Pre-Clearance Guard). Determine if "${entityName}" [industry: ${industry}] is a publicly traded corporation.

${searchBlock}

CRITICAL RULES:
1. A company is PUBLICLY TRADED only if there's explicit proof of an active stock ticker symbol (e.g. MSFT on NASDAQ)
2. If search is inconclusive or states the startup is private, classify as PRIVATE
3. Do NOT hallucinate a stock ticker or public status

Response MUST start with exactly one of:
DECISION: PUBLIC | TICKER: [symbol] | EXCHANGE: [exchange] | EVIDENCE: [1-sentence proof]
DECISION: PRIVATE`;

  const response = await llmClient.call({
    userPrompt: prompt,
    systemPrompt: "You are Agent-0, regulatory classification model. Output only the decision line.",
    temperature: 0.05,
    maxTokens: 500,
    tempId
  });

  const isPublic = response.toUpperCase().includes("DECISION: PUBLIC");
  return { isPublic, decision: response.trim() };
}