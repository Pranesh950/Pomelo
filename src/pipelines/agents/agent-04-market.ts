import { runWebSearch } from "../research/search-orchestrator";
import { enrichSearchResults, formatEnrichedResults } from "../research/web-loader";
import { ANTI_HALLUCINATION_PROMPT } from "../quality/hallucination-guard";
import { extractJson } from "../shared/json-utils";
import { buildAgentQueries } from "../shared/queries";
import { llmClient } from "../providers/llm-client";
import type { AgentInput, AgentOutput } from "./domain-types";

const QUERIES = (input: AgentInput) => buildAgentQueries(input, [
  "competitors alternatives",
  "market size TAM",
  "industry market trends",
]);

const SYSTEM_PROMPT = `You are a market research analyst. Extract market and competitive positioning data.
${ANTI_HALLUCINATION_PROMPT}

Output ONLY valid JSON (use null/[] only when genuinely no signal exists):
{
  "marketSize": {"tam":"string","sam":"string","som":"string","marketGrowthRate":"string"},
  "marketDrivers": [{"driver":"string","impact":"string"}],
  "competitiveMatrix": [{"name":"Competitor","type":"direct|indirect","funding":"$X","headcount":"X","keyDifferentiator":"string","moatSummary":"string","plainLanguageMoat":"string"}],
  "sources": [{"claim":"...","sourceName":"...","url":"...","dateAccessed":"YYYY-MM-DD","verified":true}]
}`;

export async function runMarketAgent(input: AgentInput): Promise<AgentOutput> {
  const searchResults = await Promise.all(
    QUERIES(input).map(q => runWebSearch(q, input.tempId).catch(() => ({ provider: "none", query: q, results: [] })))
  );

  // Collect all search result URLs for fact-checking
  const allResults = searchResults.flatMap(r => r.results);
  const searchResultUrls = allResults.map(r => r.url).filter(Boolean);

  // Scrape top search results for full page content
  const enriched = await enrichSearchResults(allResults, 4, 8000);
  const scrapedUrls = enriched.filter(r => r.scrapeSuccess).map(r => r.url);
  const webText = formatEnrichedResults(enriched);

  const response = await llmClient.call({
    userPrompt: `Company: ${input.name} (${input.industry})\n\n${input.context ? `SCRAPED CONTEXT:\n${input.context}\n\n` : ""}${webText || "NO SEARCH RESULTS. Do NOT invent data — return empty/null/[] for everything.\nOnly include facts explicitly stated in the provided content.\nIf no content exists, output {\"marketSize\":{},\"marketDrivers\":[],\"competitiveMatrix\":[],\"sources\":[]} and nothing else."}\n\nExtract market data ONLY from the content above. Do NOT use your training knowledge.`,
    systemPrompt: SYSTEM_PROMPT,

    temperature: 0.3,
    maxTokens: 3000,
    tempId: input.tempId,
  });

  const parsed = extractJson(response);
  const sources = (parsed.sources || []).filter((s: any) => s?.url);
  delete parsed.sources;

  // Collect raw scraped page text for hallucination guard cross-referencing
  const scrapedContentText = enriched
    .filter(r => r.scrapedContent)
    .map(r => r.scrapedContent)
    .join("\n\n");

  return {
    sections: parsed,
    sources,
    searchResultUrls: [...searchResultUrls, ...scrapedUrls],
    scrapedContentText,
    agentLog: [{
      type: "research",
      agent: "Market Agent",
      message: `Extracted market: TAM=${parsed.marketSize?.tam || "?"}, ${parsed.competitiveMatrix?.length || 0} competitors for ${input.name} | Scraped ${scrapedUrls.length} pages`,
      timestamp: new Date().toISOString(),
    }],
  };
}
