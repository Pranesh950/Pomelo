import { runWebSearch } from "../research/search-orchestrator";
import { enrichSearchResults, formatEnrichedResults } from "../research/web-loader";
import { ANTI_HALLUCINATION_PROMPT } from "../quality/hallucination-guard";
import { extractJson } from "../shared/json-utils";
import { buildAgentQueries } from "../shared/queries";
import { llmClient } from "../providers/llm-client";
import type { AgentInput, AgentOutput } from "./domain-types";

const QUERIES = (input: AgentInput) => buildAgentQueries(input, [
  "customers clients",
  "go-to-market strategy sales",
  "partnerships integrations",
  "pricing model",
]);

const SYSTEM_PROMPT = `You are a GTM researcher. Extract go-to-market, customer, and partnership data.
${ANTI_HALLUCINATION_PROMPT}

Output ONLY valid JSON (use null/[] only when genuinely no signal exists):
{
  "gtmMotion": "string description of sales motion (e.g. enterprise sales, self-serve, top-down, PLG)",
  "targetCustomerSegments": [{"segment":"SMB|Mid-Market|Enterprise|Specific Industry","tags":["tag"],"segmentSize":"string"}],
  "distributionChannels": [{"channel":"Direct Sales|Partners|Online|Marketplace","efficiency":"High|Medium|Low"}],
  "salesCycleSignal": {"estimatedCycleLength":"string","dealSizeRange":"string","winRate":"string"},
  "knownCustomers": [{"name":"Customer Name","description":"how they use the product","isPublic":true,"useCase":"string"}],
  "partnershipEcosystem": [{"partner":"Name","type":"Technology|Channel|Integration","description":"string","maturity":"Early|Growing|Mature"}],
  "sources": [{"claim":"...","sourceName":"...","url":"...","dateAccessed":"YYYY-MM-DD","verified":true}]
}`;

export async function runGtmAgent(input: AgentInput): Promise<AgentOutput> {
  const searchResults = await Promise.all(
    QUERIES(input).map(q => runWebSearch(q, input.tempId).catch(() => ({ provider: "none", query: q, results: [] })))
  );

  // Scrape top search results for full page content
  const allResults = searchResults.flatMap(r => r.results);
  const searchResultUrls = allResults.map(r => r.url).filter(Boolean);
  const enriched = await enrichSearchResults(allResults, 4, 8000);
  const scrapedUrls = enriched.filter(r => r.scrapeSuccess).map(r => r.url);
  const webText = formatEnrichedResults(enriched);

  const response = await llmClient.call({
    userPrompt: `Company: ${input.name} (${input.industry})\n\n${input.context ? `SCRAPED CONTEXT:\n${input.context}\n\n` : ""}${webText || "NO SEARCH RESULTS. Do NOT invent data — return empty/null/[] for everything.\nOnly include facts explicitly stated in the provided content.\nIf no content exists, output {\"gtmMotion\":\"\",\"targetCustomerSegments\":[],\"knownCustomers\":[],\"partnershipEcosystem\":[],\"sources\":[]} and nothing else."}\n\nExtract GTM data ONLY from the content above. Do NOT use your training knowledge.`,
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
      agent: "GTM Agent",
      message: `Extracted GTM: ${parsed.targetCustomerSegments?.length || 0} segments, ${parsed.knownCustomers?.length || 0} customers, ${parsed.partnershipEcosystem?.length || 0} partnerships for ${input.name} | Scraped ${scrapedUrls.length} pages`,
      timestamp: new Date().toISOString(),
    }],
  };
}
