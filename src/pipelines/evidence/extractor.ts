import { WebSearchResponse, SearchResult, EvidenceClaim, EvidenceSource, EvidenceBundle } from "../shared/types";
import { llmClient } from "../providers/llm-client";

function extractDateFromSnippet(snippet: string): Date | null {
  const patterns = [
    /(\d{4}-\d{2}-\d{2})/,
    /(\d{1,2}\/\d{1,2}\/\d{4})/,
    /(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]* \d{1,2},? \d{4}/i,
    /(\d{4})/
  ];

  for (const pattern of patterns) {
    const match = snippet.match(pattern);
    if (match) {
      const date = new Date(match[1]);
      if (!isNaN(date.getTime())) return date;
    }
  }
  return null;
}

function calculateRecencyDays(snippet: string): number | undefined {
  const date = extractDateFromSnippet(snippet);
  if (!date) return undefined;
  return Math.floor((Date.now() - date.getTime()) / (1000 * 60 * 60 * 24));
}

function calculateRelevance(claim: string, snippet: string): number {
  const claimWords = claim.toLowerCase().split(/\s+/).filter(w => w.length > 3);
  const snippetLower = snippet.toLowerCase();
  let matches = 0;
  for (const word of claimWords) {
    if (snippetLower.includes(word)) matches++;
  }
  return claimWords.length > 0 ? matches / claimWords.length : 0;
}

function normalizeUrl(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

interface RawClaim {
  fieldPath: string;
  claim: string;
  value: any;
  source: SearchResult;
  recencyDays?: number;
  relevanceScore: number;
}

const fieldPatterns: Record<string, RegExp[]> = {
  "profile.header.foundedYear": [/founded in (\d{4})/i, /founded\s*(\d{4})/i, /established (\d{4})/i, /since (\d{4})/i, /launched in (\d{4})/i],
  "profile.header.hq": [/headquartered in ([^,.]+)/i, /based in ([^,.]+)(?:,|\.|$)/i, /HQ in ([^,.]+)/i, /headquarters in ([^,.]+)/i],
  "profile.header.employeeCount": [/(\d+(?:,\d+)*)\s*employees?/i, /team of (\d+(?:,\d+)*)/i, /headcount.*?(\d+(?:,\d+)*)/i, /more than (\d+(?:,\d+)*) people/i, /over (\d+(?:,\d+)*) staff/i],
  "profile.header.stage": [/(series\s*[A-Z][a-z]?)/i, /stage:\s*(\w+(?:\s+\w+)?)/i, /at (\w+\s*stage)/i],
  "profile.fundingRounds": [/raised\s*\$?([\d.]+[BMK])/i, /series [A-Z]\s*.*?\$?([\d.]+[BMK])/i, /funding.*?\$?([\d.]+[BMK])/i, /\$([\d.]+[BMK])\s*(?:in|round|series)/i, /secured\s*\$?([\d.]+[BMK])/i],
  "profile.fundingRounds.investors": [/led by (\w+(?:\s+\w+)?)/i, /led by (Accel|Sequoia|Andreessen|a16z|Benchmark|Index|Insight|Tiger|SoftBank|Founders Fund|YC|Y Combinator|Kleiner|Bessemer|Greylock|Lightspeed|Redpoint|GV|GV|General Catalyst|NEA|Bond|Coatue|DST|Dragoneer|Fidelity|T\. Rowe|Sapphire)\b/i, /from (\w+(?:\s+\w+)?)/i],
  "profile.keyFinancialMetrics.arr": [/ARR.*?\$?([\d.]+[BMK])/i, /annual recurring revenue.*?\$?([\d.]+[BMK])/i, /revenue.*?\$?([\d.]+[BMK])/i, /run rate.*?\$?([\d.]+[BMK])/i],
  "profile.keyFinancialMetrics.grossMargin": [/gross margin.*?(\d+)%/i, /(\d+)%\s*gross margin/i],
  "profile.keyFinancialMetrics.ltvCac": [/LTV\/CAC.*?([\d.]+)/i, /ltv.*?cac.*?([\d.]+)/i],
  "profile.products": [/product[s]?\s*(?:called|named)\s+([^,.]+)/i, /platform\s+([^,.]+)/i, /launched\s+([^,.]+)(?:\s+(?:platform|product|tool|app))?/i, /offers?\s+(?:a\s+)?([^,.]+?)\s+(?:platform|product|solution)/i],
  "profile.leadership": [/(CEO|CTO|CFO|COO)\s+([A-Z][a-z]+(?:\s+[A-Z][a-z]+)?)/i, /(?:CEO|founder)\s+([A-Z][a-z]+(?:\s+[A-Z][a-z]+)?)/i, /founded by\s+([A-Z][a-z]+(?:\s+[A-Z][a-z]+)?)/i, /led by\s+([A-Z][a-z]+(?:\s+[A-Z][a-z]+)?)/i, /president\s+([A-Z][a-z]+(?:\s+[A-Z][a-z]+)?)/i, /executive\s+(?:team\s+)?includes?\s+([A-Z][a-z]+(?:\s+[A-Z][a-z]+)?)/i],
  "profile.competitiveMatrix": [/(?:competitors?|alternatives?|rivals?)\s+(?:include|are|:)\s+([A-Z][A-Za-z0-9]+(?:\s*,\s*[A-Z][A-Za-z0-9]+)*)/i, /compete[s]?\s+(?:with|against)\s+([A-Z][A-Za-z0-9]+)/i, /unlike\s+([A-Z][A-Za-z0-9]+)/i, /vs\.?\s*([A-Z][A-Za-z0-9]+)/i],
  "profile.marketSize.tam": [/TAM.*?\$?([\d.]+[BT])\b/i, /total addressable market.*?\$?([\d.]+[BT])/i, /market size.*?\$?([\d.]+[BT])/i],
  "profile.marketSize.sam": [/SAM.*?\$?([\d.]+[BM])/i, /serviceable addressable market.*?\$?([\d.]+[BM])/i, /serviceable obtainable market.*?\$?([\d.]+[BM])/i],
  "profile.marketSize.marketGrowthRate": [/(\d+)%\s*(?:CAGR|growth rate|annual growth)/i, /growing at (\d+)%/i, /compound.*?(\d+)%/i],
  "profile.news": [/(\d{4}-\d{2}-\d{2})\s*[:-]\s*(.+?)(?:\.|$)/i, /announced\s+(.+?)(?:\s+on|\s+in|\s+that)/i, /reported\s+(.+?)(?:\s+on|\s+in)/i, /unveiled\s+(.+?)(?:\.|$)/i],
  "profile.timeline": [/(\d{4}):\s*(.+?)(?:\.|$)/i, /milestone:\s*(.+?)(?:\.|$)/i, /in (\d{4}),\s*(.+?)(?:\.|,|$)/i, /since (\d{4}),\s*(.+?)(?:\.|,|$)/i],
  "profile.techStack": [/(?:uses?|built with|built on|powered by|runs on)\s+([A-Za-z0-9+]+(?:\s*[,+]\s*[A-Za-z0-9+]+)*)/i, /tech stack.*?(:|includes?)\s+([A-Za-z0-9+]+(?:\s*[,+]\s*[A-Za-z0-9+]+)*)/i, /stack:\s*([A-Za-z0-9+]+(?:\s*,\s*[A-Za-z0-9+]+)*)/i],
  "profile.customers": [/(\d+(?:\+|\s*\+)?)\s*(?:customers?|clients?|enterprises?)/i, /used by\s+([A-Z][A-Za-z0-9]+(?:\s*,\s*[A-Z][A-Za-z0-9]+)*)/i, /customers?\s+(?:include|like|such as)\s+([A-Z][A-Za-z0-9]+(?:\s*,\s*[A-Z][A-Za-z0-9]+)*)/i],
  "profile.revenueStatus": [/revenue.*?\$?([\d.]+[BMK])/i, /\$?([\d.]+[BMK])\s*(?:in|annual)?\s*revenue/i, /profitable|break-even|not yet profitable/i],
  "profile.keyFinancialMetrics.burnRate": [/burn.*?\$?([\d.]+[BMK])/i, /monthly burn.*?\$?([\d.]+[BMK])/i, /cash burn.*?\$?([\d.]+[BMK])/i],
  "profile.valuationHistory": [/valuation.*?\$?([\d.]+[BMK])/i, /valued at\s*\$?([\d.]+[BMK])/i, /unicorn.*?valuation/i, /worth\s*\$?([\d.]+[BMK])/i],
  "profile.gtmMotion": [/(?:go-to-market|gtm|sales motion)[\s:]*(.+?)(?:\.|$)/i, /enterprise sales|self-serve|freemium|land and expand|top-down|bottom-up/i],
  "profile.pricingModel": [/(?:pricing|pricing model)[\s:]*(.+?)(?:\.|$)/i, /usage-based|subscription|per-seat|freemium|enterprise pricing/i],
  "profile.knownCustomers": [/used by\s+([A-Z][A-Za-z0-9]+(?:\s*,\s*[A-Z][A-Za-z0-9]+)*)/i, /customers?\s+(?:include|like|such as)\s+([A-Z][A-Za-z0-9]+(?:\s*,\s*[A-Z][A-Za-z0-9]+)*)/i, /serves?\s+([A-Z][A-Za-z0-9]+)/i],
  "profile.partnershipEcosystem": [/(?:partners?|integrates?)\s+(?:with|using)\s+([A-Z][A-Za-z0-9]+)/i, /integration with\s+([A-Z][A-Za-z0-9]+)/i, /in partnership with\s+([A-Z][A-Za-z0-9]+)/i],
  "profile.targetCustomerSegments": [/targets?\s+(?:the\s+)?([A-Z][A-Za-z0-9]+(?:\s+\w+){0,5}\s+(?:market|segment|industry))/i, /customer segments?\s+(?:include|are)\s+(.+?)(?:\.|$)/i],
  "profile.distributionChannels": [/(?:sells?|distributed?)\s+(?:through|via)\s+(.+?)(?:\.|$)/i, /distribution channels?\s+(?:include|are)\s+(.+?)(?:\.|$)/i],
};

function deduplicateResults(results: SearchResult[]): SearchResult[] {
  const seenDomains = new Map<string, number>();
  return results.filter(r => {
    const host = normalizeUrl(r.url);
    const count = seenDomains.get(host) ?? 0;
    if (count >= 2) return false;
    seenDomains.set(host, count + 1);
    return true;
  });
}

function extractClaimsFromResults(responses: WebSearchResponse[], entityName: string): { claims: RawClaim[]; contextSnippets: string[] } {
  const claims: RawClaim[] = [];
  const contextSnippets: string[] = [];
  const contextSnippetsByDomain = new Map<string, number>();
  const CONTEXT_PER_DOMAIN = 2;
  const TOTAL_CONTEXT_CAP = 80;
  const entityLower = entityName.toLowerCase();
  const entityTokens = entityLower.split(/\s+/).filter(t => t.length > 1);

  const seenClaims = new Set<string>();

  for (const response of responses) {
    const deduped = deduplicateResults(response.results);

    for (const result of deduped) {
      const recencyDays = calculateRecencyDays(result.snippet);
      const titleAndSnippet = `${result.title} ${result.snippet}`.toLowerCase();

      const mentionsEntity = entityTokens.some(tok => titleAndSnippet.includes(tok));

      if (!mentionsEntity && response.provider !== "DuckDuckGo") {
        if (contextSnippetsByDomain.get(normalizeUrl(result.url)) === undefined) {
          contextSnippetsByDomain.set(normalizeUrl(result.url), 0);
        }
        continue;
      }

      let extractedForResult = false;

      for (const [fieldPath, patterns] of Object.entries(fieldPatterns)) {
        for (const pattern of patterns) {
          const matches = result.snippet.match(pattern);
          if (!matches) continue;

          const value = matches[1] || matches[0];
          const dedupeKey = `${fieldPath}|${value}|${normalizeUrl(result.url)}`;
          if (seenClaims.has(dedupeKey)) continue;
          seenClaims.add(dedupeKey);

          claims.push({
            fieldPath,
            claim: `${entityName} ${fieldPath}: ${matches[0]}`,
            value,
            source: result,
            recencyDays,
            relevanceScore: mentionsEntity ? calculateRelevance(fieldPath, result.snippet) : 0
          });
          extractedForResult = true;
        }
      }

      const domain = normalizeUrl(result.url);
      const domainCount = contextSnippetsByDomain.get(domain) ?? 0;

      if (extractedForResult || domainCount >= CONTEXT_PER_DOMAIN) {
        continue;
      }

      const snippet = (result.snippet || "").trim();
      if (!snippet) continue;
      if (snippet.length < 40) continue;

      const entry = `[${result.provider}] ${result.title}\nURL: ${result.url}\n${snippet}`;
      contextSnippets.push(entry);
      contextSnippetsByDomain.set(domain, domainCount + 1);

      if (contextSnippets.length >= TOTAL_CONTEXT_CAP) break;
    }
    if (contextSnippets.length >= TOTAL_CONTEXT_CAP) break;
  }

  return { claims, contextSnippets };
}

async function extractClaimsWithLLM(
  responses: WebSearchResponse[],
  entityName: string,
  tempId?: string
): Promise<EvidenceClaim[]> {
  try {
    const dedupedResults = responses.flatMap(r => deduplicateResults(r.results));
    if (dedupedResults.length === 0) return [];

    const searchResultsSummary = dedupedResults.map((r, i) => `Result [${i + 1}]:
Title: ${r.title}
URL: ${r.url}
Snippet: ${r.snippet}
Source: ${r.provider}`).join("\n\n");

    const prompt = `You are a startup evidence claims extractor. Your job is to extract factual, verifiable claims about the startup "${entityName}" from the web search results provided.

SEARCH RESULTS:
${searchResultsSummary}

LIST OF ALLOWED FIELD PATHS:
- profile.header.foundedYear (string, e.g., "2016")
- profile.header.hq (string, e.g., "San Francisco, CA, USA")
- profile.header.employeeCount (string, e.g., "10-50" or "500")
- profile.header.stage (string, e.g., "Seed", "Series A", "Series B", "Series C", "Late Stage", "Public")
- profile.fundingRounds (JSON array of funding rounds, e.g., [{"date": "2021-06-15", "roundType": "Series A", "amount": "$50M", "leadInvestors": "Sequoia Capital"}])
- profile.keyFinancialMetrics.arr (string, e.g., "$10M" or "Not disclosed")
- profile.keyFinancialMetrics.grossMargin (string, e.g., "80%")
- profile.keyFinancialMetrics.ltvCac (string, e.g., "3x")
- profile.products (JSON array of products, e.g., [{"name": "Platform X", "description": "AI-powered data platform", "category": "software", "deploymentStatus": "live"}])
- profile.leadership (JSON array of executives/leaders, e.g., [{"name": "Alexandr Wang", "title": "CEO", "initials": "AW", "background": "MIT dropout"}])
- profile.competitiveMatrix (JSON array of competitors, e.g., [{"name": "Competitor Y", "type": "direct", "funding": "$100M", "moatSummary": "Strong Moat"}])
- profile.marketSize.tam (string, e.g., "$10B")
- profile.marketSize.sam (string, e.g., "$3B")
- profile.marketSize.marketGrowthRate (string, e.g., "15%")
- profile.news (JSON array of recent news, e.g., [{"headline": "Scale AI raises $600M", "source": "TechCrunch", "date": "2024-05-21", "url": "..."}])
- profile.timeline (JSON array of timeline events, e.g., [{"date": "2016-06-01", "event": "Company Founded", "description": "Scale AI founded by Alexandr Wang"}])
- profile.techStack (JSON array of tech stack, e.g., [{"category": "Cloud", "technologies": ["AWS", "GCP"]}])
- profile.pricingModel (string)
- profile.gtmMotion (string)
- profile.knownCustomers (JSON array, e.g., [{"name": "OpenAI", "description": "Using data labeling services"}])

Extract all claims/facts you can find that directly match any of these field paths. Do not fabricate or extrapolate anything; only extract what is explicitly stated or strongly supported by the search snippets.

For each extracted claim, output a JSON object with:
- "fieldPath": the matching path from the list above (e.g., "profile.header.foundedYear")
- "claim": a brief 1-sentence description of the claim, mentioning the value and the source info (e.g., "Scale AI was founded in 2016 according to TechCrunch.")
- "value": the raw value extracted (can be a string, number, or structured object/array matching the schema field)
- "sourceUrl": the URL of the search result where this was found (must match one of the URLs in the search results)

Return ONLY a JSON array in this format:
[
  {
    "fieldPath": "...",
    "claim": "...",
    "value": ...,
    "sourceUrl": "..."
  },
  ...
]`;

    const response = await llmClient.call({
      userPrompt: prompt,
      systemPrompt: "You are a factual claim extractor. Output only valid JSON. Do not extrapolate.",
      responseJson: true,
      temperature: 0.1,
      tempId
    });

    if (!response || response.trim().length === 0) return [];
    
    let cleaned = response.trim();
    cleaned = cleaned.replace(/^```(?:json)?\s*/i, "").replace(/\s*```/i, "").trim();
    
    const parsed = JSON.parse(cleaned);
    if (!Array.isArray(parsed)) return [];

    const claims: EvidenceClaim[] = [];
    for (const c of parsed) {
      if (!c.fieldPath || !c.claim || !c.sourceUrl) continue;
      const match = dedupedResults.find(r => r.url === c.sourceUrl);
      
      const source: EvidenceSource = {
        url: c.sourceUrl,
        title: match?.title || "Search Result",
        snippet: match?.snippet || "",
        provider: match?.provider || "LLM Extracted",
        rank: match?.rank || 1,
        recencyDays: match ? calculateRecencyDays(match.snippet) : undefined,
        relevanceScore: 1.0
      };

      claims.push({
        claim: c.claim,
        value: c.value,
        confidence: 0.85,
        sources: [source],
        contradictedBy: [],
        status: "estimated",
        fieldPath: c.fieldPath
      });
    }
    return claims;
  } catch (err: any) {
    console.warn("[Evidence Extractor] LLM claim extraction failed:", err.message);
    return [];
  }
}

export async function extractEvidenceClaims(
  responses: WebSearchResponse[],
  entityName: string,
  tempId?: string
): Promise<EvidenceBundle> {
  const { claims: rawClaims, contextSnippets } = extractClaimsFromResults(responses, entityName);

  const regexClaims: EvidenceClaim[] = rawClaims.map(rc => {
    const confidence = rc.relevanceScore > 0
      ? Math.min(0.4 + rc.relevanceScore * 0.5, 0.95)
      : 0.3;

    return {
      claim: rc.claim,
      value: rc.value,
      confidence,
      sources: [{
        url: rc.source.url,
        title: rc.source.title,
        snippet: rc.source.snippet,
        provider: rc.source.provider,
        rank: rc.source.rank,
        recencyDays: rc.recencyDays,
        relevanceScore: rc.relevanceScore
      }],
      contradictedBy: [],
      status: "estimated",
      fieldPath: rc.fieldPath
    };
  });

  const llmClaims = await extractClaimsWithLLM(responses, entityName, tempId);
  const combinedClaims = [...regexClaims, ...llmClaims];

  return {
    claims: combinedClaims,
    entityName,
    extractedAt: new Date().toISOString(),
    rawContext: contextSnippets
  } as EvidenceBundle & { rawContext: string[] };
}
