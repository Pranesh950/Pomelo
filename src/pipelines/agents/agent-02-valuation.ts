import { runWebSearch } from "../research/search-orchestrator";
import { enrichSearchResults, formatEnrichedResults } from "../research/web-loader";
import { ANTI_HALLUCINATION_PROMPT } from "../quality/hallucination-guard";
import { extractJson } from "../shared/json-utils";
import { buildAgentQueries } from "../shared/queries";
import { llmClient } from "../providers/llm-client";
import type { AgentInput, AgentOutput } from "./domain-types";

const QUERIES = (input: AgentInput) => buildAgentQueries(input, [
  "raised funding round",
  "series seed investors",
  "annual revenue ARR",
  "valuation cap table investors",
  "crunchbase pitchbook",
]);

const VALUATION_BENCHMARKS = `
REFERENCE: Typical valuation ranges by stage (US startups, 2024-2026):
  Pre-Seed:      $2M-$6M
  Seed:          $6M-$20M
  Series A:      $20M-$80M
  Series B:      $80M-$400M
  Series C+:     $400M-$2B+
  Late Stage:    $1B+ (unicorn)

  If a valuation number deviates significantly from these ranges, flag it.
  Never output a valuation without a direct source citation.`;

const SYSTEM_PROMPT = `You are a venture capital analyst. Extract funding and financial data from search results.

CRITICAL RULES:
1. ONLY include numbers explicitly stated in search results. Do NOT extrapolate stage to valuation.
2. Every funding round MUST have a sourceUrl pointing to the specific article/result.
3. For valuations: if the search results don't state a valuation, output null — do NOT estimate from stage.
4. For ARR/revenue: only include if explicitly stated. Do NOT calculate from funding or guesses.
5. If a number comes from your training knowledge (not search results), set "verified": false.
6. For keyFinancialMetrics: use "—" (em dash) for unknown values, not $0 or "N/A".
7. Check that amounts make sense — a Seed round should not be $500M.

${ANTI_HALLUCINATION_PROMPT}

${VALUATION_BENCHMARKS}

Output ONLY valid JSON with this exact structure (use null/[]/"" for unknowns):
{
  "fundingRounds": [{"date":"YYYY-MM-DD","roundType":"Pre-Seed|Seed|Series A|Series B|Series C|Series D|Grant|Debt|Convertible Note","amount":"$XM","leadInvestors":"Firm Name(s)","valuationAtRound":null,"sourceUrl":"https://...","roundNotes":""}],
  "valuationHistory": [{"round":"Seed","valuation":"$XM","date":"YYYY-MM-DD","impliedGrowth":""}],
  "keyFinancialMetrics": {"grossMargin":"—","ltvCac":"—","paybackPeriod":"—","arr":"—","burnMultiple":"—","revenueGrowth":"—"},
  "revenueStatus": {"text":"","sourced":false,"source":""},
  "capTableSummary": [],
  "investorCards": [{"firmName":"Name","tier":"lead|participant","roundsParticipated":["Seed"],"totalEstimatedCheck":"$XM","fundStageFocus":"Seed|Early|Growth","profileUrl":"","firmDescription":"","notablePortfolio":"","investorType":"VC|Angel|Corporate","partnerName":"","firmWebsite":""}],
  "roundByRound": [],
  "notableAngels": [],
  "sources": [{"claim":"exact number and what it represents","sourceName":"TechCrunch|Crunchbase|PR|etc","url":"https://...","dateAccessed":"YYYY-MM-DD","verified":true}]
}`;

export async function runValuationAgent(input: AgentInput): Promise<AgentOutput> {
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
    userPrompt: `Company: ${input.name} (${input.industry})\n\n${input.context ? `SCRAPED CONTEXT:\n${input.context}\n\n` : ""}${webText || "NO SEARCH RESULTS. Do NOT invent data — return empty/null/[] for everything.\nOnly include facts explicitly stated in the provided content.\nIf no content exists, output {\"fundingRounds\":[],\"valuationHistory\":[],\"keyFinancialMetrics\":{},\"sources\":[]} and nothing else."}\n\nExtract funding data ONLY from the content above. Every claim MUST have a working source URL from the content. Do NOT use your training knowledge.`,
    systemPrompt: SYSTEM_PROMPT,
    temperature: 0.15,
    maxTokens: 4000,
    tempId: input.tempId,
  });

  const parsed = extractJson(response);

  const sources = (parsed.sources || []).filter((s: any) => s?.url);
  delete parsed.sources;

  const fundingRounds = (parsed.fundingRounds || []).map((r: any) => {
    if (r.amount && typeof r.amount === "string") {
      const numMatch = r.amount.match(/[\d.]+/);
      if (numMatch) {
        const num = parseFloat(numMatch[0]);
        if (r.roundType?.toLowerCase().includes("seed") && num > 200) {
          r.amount = `$${num}M`;
        }
      }
    }
    return r;
  });

  const investorCards = (parsed.investorCards || []).map((c: any) => ({
    ...c,
    firmName: c.firmName || c.firmName,
    tier: c.tier || "participant",
  }));

  // Collect raw scraped page text for hallucination guard cross-referencing
  const scrapedContentText = enriched
    .filter(r => r.scrapedContent)
    .map(r => r.scrapedContent)
    .join("\n\n");

  return {
    sections: {
      fundingRounds,
      valuationHistory: parsed.valuationHistory || [],
      keyFinancialMetrics: parsed.keyFinancialMetrics || { grossMargin: "—", ltvCac: "—", paybackPeriod: "—", arr: "—", burnMultiple: "—", revenueGrowth: "—" },
      revenueStatus: parsed.revenueStatus || { text: "", sourced: false, source: "" },
      capTableSummary: parsed.capTableSummary || [],
      investorCards,
      roundByRound: parsed.roundByRound || [],
      notableAngels: parsed.notableAngels || [],
    },
    sources,
    searchResultUrls: [...searchResultUrls, ...scrapedUrls],
    scrapedContentText,
    agentLog: [{
      type: "research",
      agent: "Valuation Agent",
      message: `Extracted ${fundingRounds.length} funding rounds, ${investorCards.length} investors for ${input.name} | Scraped ${scrapedUrls.length} pages`,
      timestamp: new Date().toISOString(),
    }],
  };
}
