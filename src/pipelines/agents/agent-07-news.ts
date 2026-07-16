import { runWebSearch } from "../research/search-orchestrator";
import { enrichSearchResults, formatEnrichedResults } from "../research/web-loader";
import { ANTI_HALLUCINATION_PROMPT } from "../quality/hallucination-guard";
import { extractJson } from "../shared/json-utils";
import { buildAgentQueries } from "../shared/queries";
import { llmClient } from "../providers/llm-client";
import type { AgentInput, AgentOutput } from "./domain-types";

const year = new Date().getFullYear();
const QUERIES = (input: AgentInput) => buildAgentQueries(input, [
  `news ${year} ${year + 1}`,
  "latest updates announcement",
  "milestones timeline history",
  "press release",
]);

const SYSTEM_PROMPT = `You are a news researcher. Extract timeline events, news, and recent signals.
${ANTI_HALLUCINATION_PROMPT}

Output ONLY valid JSON (use null/[] only when genuinely no signal exists):
{
  "timeline": [{"date":"YYYY-MM-DD","event":"string","description":"string","sourceUrl":"url","category":"Funding|Product|Leadership|Partnership|Milestone|Legal","impact":"string"}],
  "news": [{"headline":"string","source":"TechCrunch|VentureBeat|PRNewswire|etc","date":"YYYY-MM-DD","summary":"string","url":"url","categories":["funding|product|partnership|hiring"]."isUnverified":false,"sentiment":"positive|neutral|negative"}],
  "latestSignal": [{"headline":"string","abstract":"string","publisher":"string","date":"YYYY-MM-DD","url":"url"}],
  "sources": [{"claim":"...","sourceName":"...","url":"...","dateAccessed":"YYYY-MM-DD","verified":true}]
}`;

export async function runNewsAgent(input: AgentInput): Promise<AgentOutput> {
  const searchResults = await Promise.all(
    QUERIES(input).map(q => runWebSearch(q, input.tempId).catch(() => ({ provider: "none", query: q, results: [] })))
  );

  // Scrape top search results for full page content
  const allResults = searchResults.flatMap(r => r.results);
  const searchResultUrls = allResults.map(r => r.url).filter(Boolean);
  const enriched = await enrichSearchResults(allResults, 5, 8000);
  const scrapedUrls = enriched.filter(r => r.scrapeSuccess).map(r => r.url);
  const webText = formatEnrichedResults(enriched);

  const response = await llmClient.call({
    userPrompt: `Company: ${input.name} (${input.industry})\n\n${webText || "NO SEARCH RESULTS. Do NOT invent data — return empty/null/[] for everything.\nOnly include facts explicitly stated in the provided content.\nIf no content exists, output {\"timeline\":[],\"news\":[],\"latestSignal\":[],\"sources\":[]} and nothing else."}\n\nExtract news data ONLY from the content above. Every entry MUST have a real source URL from the content. Do NOT use your training knowledge.`,
    systemPrompt: SYSTEM_PROMPT,

    temperature: 0.3,
    maxTokens: 4000,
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
      agent: "News Agent",
      message: `Extracted ${parsed.news?.length || 0} news articles, ${parsed.timeline?.length || 0} timeline events for ${input.name} | Scraped ${scrapedUrls.length} pages`,
      timestamp: new Date().toISOString(),
    }],
  };
}
