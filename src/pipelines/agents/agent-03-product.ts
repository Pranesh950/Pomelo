import { runWebSearch } from "../research/search-orchestrator";
import { enrichSearchResults, formatEnrichedResults } from "../research/web-loader";
import { ANTI_HALLUCINATION_PROMPT } from "../quality/hallucination-guard";
import { extractJson } from "../shared/json-utils";
import { buildAgentQueries } from "../shared/queries";
import { llmClient } from "../providers/llm-client";
import type { AgentInput, AgentOutput } from "./domain-types";

const QUERIES = (input: AgentInput) => buildAgentQueries(input, [
  "product platform features",
  "technology stack",
  "patents intellectual property",
  "pricing model",
]);

const SYSTEM_PROMPT = `You are a product researcher. Extract product, technology, and IP data from search results.
${ANTI_HALLUCINATION_PROMPT}

Output ONLY valid JSON (use null/[] only when genuinely no signal exists):
{
  "products": [{"name":"string","description":"string","category":"software|hardware|platform|service","deploymentStatus":"live|beta|development","longDescription":"string","keySpecs":"string","knownCustomers":["string"],"differentiators":"string","plainEnglishExplanation":"string"}],
  "platforms": [{"name":"string","description":"string","howItWorks":"string","productsItPowers":["string"]}],
  "pricingModel": "string (e.g. usage-based, subscription, freemium, enterprise)",
  "techStack": [{"category":"Infrastructure|Frontend|Backend|AI/ML|Data","technologies":["string"],"plainEnglishExplanation":"string"}],
  "proprietaryTech": [{"name":"string","description":"string","category":"AI/ML|Infrastructure|Hardware|Software","keySpecs":"string","differentiators":"string","plainEnglishExplanation":"string"}],
  "coreIP": {"patents":[{"title":"string","status":"granted|pending","url":"url"}],"proprietarySystems":["string"],"keyClaims":["string"],"plainLanguageSummary":"string"},
  "integrationEcosystem": [{"name":"string","description":"string","integrationType":"native|API|partnership"}],
  "differentiationFlags": {"technicallyNovel":["string"],"commerciallyPositioned":["string"],"summarySentence":"string"},
  "sources": [{"claim":"...","sourceName":"...","url":"...","dateAccessed":"YYYY-MM-DD","verified":true}]
}`;

export async function runProductAgent(input: AgentInput): Promise<AgentOutput> {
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
    userPrompt: `Company: ${input.name} (${input.industry})\n\n${input.context ? `SCRAPED CONTEXT:\n${input.context}\n\n` : ""}${webText || "NO SEARCH RESULTS. Do NOT invent data — return empty/null/[] for everything.\nOnly include facts explicitly stated in the provided content.\nIf no content exists, output {\"products\":[],\"techStack\":[],\"coreIP\":{},\"sources\":[]} and nothing else."}\n\nExtract product data ONLY from the content above. Do NOT use your training knowledge.`,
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
      agent: "Product Agent",
      message: `Extracted ${parsed.products?.length || 0} products, ${parsed.techStack?.length || 0} tech categories for ${input.name} | Scraped ${scrapedUrls.length} pages`,
      timestamp: new Date().toISOString(),
    }],
  };
}
