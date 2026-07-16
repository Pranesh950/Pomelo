import { runWebSearch } from "../research/search-orchestrator";
import { enrichSearchResults, formatEnrichedResults } from "../research/web-loader";
import { ANTI_HALLUCINATION_PROMPT } from "../quality/hallucination-guard";
import { extractJson } from "../shared/json-utils";
import { buildAgentQueries } from "../shared/queries";
import { llmClient } from "../providers/llm-client";
import type { AgentInput, AgentOutput } from "./domain-types";

const QUERIES = (input: AgentInput) => buildAgentQueries(input, [
  "company overview",
  "about description history",
  "founders founding story",
]);

const SYSTEM_PROMPT = `You are a startup identity researcher. Extract company identity facts from search results.
${ANTI_HALLUCINATION_PROMPT}

Output ONLY valid JSON with these fields (use null/[] only when no signal exists in search results or your training data):
{
  "header": { "logo": "a relevant emoji", "name": "exact company name", "tagline": "short tagline", "foundedYear": "YYYY", "hq": "City, Country", "employeeCount": "string like 10-50 or 500+", "website": "url", "stage": "Seed|Series A|B|C|Late|Public" },
  "theTake": "one crisp sentence summarizing what this company does and why it matters",
  "about": "2-3 sentence description",
  "quickStats": [{"label":"STAGE|EMPLOYEES|FOUNDED|HQ|FUNDING","value":"string","verified":true}],
  "sources": [{"claim":"...","sourceName":"...","url":"...","dateAccessed":"YYYY-MM-DD","verified":true}]
}`;

export async function runIdentityAgent(input: AgentInput): Promise<AgentOutput> {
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
    userPrompt: `Company: ${input.name} (${input.industry})\n\n${input.context ? `SCRAPED CONTEXT:\n${input.context}\n\n` : ""}${webText || "NO SEARCH RESULTS. Do NOT invent data — return empty/null/[] for everything.\nOnly include facts explicitly stated in the search results above.\nIf no search results exist, output {\"header\":{\"name\":\"${input.name}\"},\"sources\":[]} and nothing else."}\n\nExtract identity facts ONLY from the content above. If a fact is not in the provided content, do NOT include it. Do NOT use your training knowledge.`,
    systemPrompt: SYSTEM_PROMPT,
    temperature: 0.3,
    maxTokens: 2000,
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
      agent: "Identity Agent",
      message: `Extracted identity for ${input.name}: stage=${parsed.header?.stage || "?"}, founded=${parsed.header?.foundedYear || "?"}, hq=${parsed.header?.hq || "?"} | Scraped ${scrapedUrls.length} pages`,
      timestamp: new Date().toISOString(),
    }],
  };
}
