import { EvidenceBundle } from "../shared/types";
import { llmClient } from "../providers/llm-client";

export async function runSchemaCompilation(
  entityName: string,
  industry: string,
  tagline: string,
  evidence: EvidenceBundle,
  financialVars: Record<string, string>,
  bullThesis: string,
  bearThesis: string,
  tempId?: string,
  context?: string
): Promise<any> {
  const evidenceSummary = evidence.claims
    .filter(c => c.status === "verified" || c.status === "estimated")
    .map(c => `${c.fieldPath}: ${c.claim} [${c.status}]`)
    .join("\n");

  const prompt = `You are Agent-4, Lead Editor at StartupWiki. Compile the final startup profile JSON.

COMPANY: ${entityName} | Industry: ${industry} | Tagline: ${tagline}

EVIDENCE:
${evidenceSummary}

FINANCIAL MODELING:
- LTV/CAC: ${financialVars.LTV_CAC_RATIO || "?"}
- Payback: ${financialVars.PAYBACK_MONTHS || "?"}mo
- Runway: ${financialVars.RUNWAY_MONTHS || "?"}mo
- TAM: $${financialVars.TAM_USD_BILLIONS || "?"}B
- Gross Margin: ${financialVars.GROSS_MARGIN_PCT || "?"}%
- Burn: $${financialVars.MONTHLY_BURN_USD || "?"}/mo

BULL THESIS: ${bullThesis}

BEAR THESIS: ${bearThesis}

${context ? `ADDITIONAL CONTEXT FROM USER:\n${context}\n` : ""}RULES:
- Output ONLY valid JSON matching the schema below.
- Populate fields using content from the evidence. If there is absolutely no evidence or context available for a field or array, set its value to null or an empty array [] respectively. Do NOT fabricate or make up details.
- For quickStats, provide up to 6 entries covering STAGE, EMPLOYEES, FOUNDED, HQ, VALUATION, FUNDING (BACKERS). If a stat is completely unknown and cannot be estimated, set its value to null or omit it.
- For sources, include the URLs of the actual search results used. Do not fabricate URLs.
- Use "estimated: true" or "verified: false" for inferred/estimated values.
- TONE: Objective, dry, Economist-style.
- AVOID: generic hype words like "disruptive", "revolutionary", "game-changing", "cutting-edge", "innovative".
- AVOID: placeholder text like "string", "not disclosed", "unknown", "tbd".
- FILL STRATEGY: prefer real but incomplete data over empty. If you only know the CEO name, still output the leadership array with that one entry. If you only know one funding round, still output fundingRounds with that one entry.

SCHEMA:
{
  "header": {"logo": "emoji", "name": "${entityName}", "tagline": "string", "foundedYear": "YYYY", "hq": "City, Country", "employeeCount": "string", "website": "url", "stage": "Seed|Series A|Series B|Series C|Late Stage|Public"},
  "theTake": "1-sentence crisp summary",
  "quickStats": [{"label": "string", "value": "string", "verified": boolean}],
  "about": "2-3 sentence description",
  "latestSignal": [{"headline": "string", "abstract": "string", "publisher": "string", "date": "YYYY-MM-DD", "url": "url"}],
  "fundingRounds": [{"date": "YYYY-MM-DD", "roundType": "string", "amount": "string", "leadInvestors": "string", "valuationAtRound": "string", "sourceUrl": "url"}],
  "valuationHistory": [{"round": "string", "valuation": "string", "date": "YYYY-MM-DD"}],
  "keyFinancialMetrics": {"grossMargin": "string", "ltvCac": "string", "paybackPeriod": "string", "arr": "string"},
  "revenueStatus": {"text": "string", "sourced": boolean, "source": "url"},
  "capTableSummary": [{"investor": "string", "tier": "string", "notes": "string"}],
  "investorCards": [{"firmName": "string", "tier": "lead|participant", "roundsParticipated": ["string"], "totalEstimatedCheck": "string", "fundStageFocus": "string", "profileUrl": "url"}],
  "roundByRound": [{"round": "string", "investors": [{"name": "string", "role": "string"}]}],
  "notableAngels": [{"name": "string", "background": "string", "linkedInUrl": "url"}],
  "products": [{"name": "string", "description": "string", "category": "string", "deploymentStatus": "string", "longDescription": "string", "keySpecs": "string", "knownCustomers": ["string"], "differentiators": "string"}],
  "pricingModel": "string",
  "integrationEcosystem": ["string"],
  "techStack": [{"category": "string", "category": "string", "technologies": ["string"], "plainEnglishExplanation": "string"}],
  "proprietaryTech": [{"name": "string", "description": "string", "category": "string", "keySpecs": "string", "differentiators": "string", "plainEnglishExplanation": "string"}],
  "coreIP": {"patents": [{"title": "string", "status": "string", "url": "string"}], "proprietarySystems": ["string"], "keyClaims": ["string"]},
  "differentiationFlags": {"technicallyNovel": ["string"], "commerciallyPositioned": ["string"]},
  "marketSize": {"tam": "string", "sam": "string", "som": "string"},
  "marketDrivers": ["string"],
  "competitiveMatrix": [{"name": "string", "type": "direct|indirect", "funding": "string", "headcount": "string", "keyDifferentiator": "string", "moatSummary": "string"}],
  "riskRegister": [{"category": "string", "description": "string", "mitigation": "string", "severity": "low|medium|high", "confidence": "string"}],
  "regulatoryEnvironment": {"relevantLaws": ["string"], "oversightBodies": ["string"], "pendingLegislation": ["string"], "notes": "string"},
  "leadership": [{"name": "string", "title": "string", "initials": "string", "background": "string", "linkedInUrl": "url"}],
  "boardOfDirectors": [{"name": "string", "title": "string", "affiliation": "string", "isInvestorSeat": boolean}],
  "keyHiresDepartures": {"notableHires": [{"name": "string", "title": "string", "date": "YYYY-MM", "previousCompany": "string"}], "notableDepartures": [{"name": "string", "title": "string", "date": "YYYY-MM"}]},
  "orgSizeByFunction": [{"function": "string", "percentage": "string"}],
  "gtmMotion": "string",
  "targetCustomerSegments": [{"segment": "string", "tags": ["string"]}],
  "distributionChannels": ["string"],
  "salesCycleSignal": {"estimatedCycleLength": "string", "dealSizeRange": "string"},
  "knownCustomers": [{"name": "string", "description": "string", "isPublic": boolean}],
  "partnershipEcosystem": [{"partner": "string", "type": "string", "description": "string"}],
  "timeline": [{"date": "YYYY-MM-DD", "event": "string", "description": "string", "sourceUrl": "url", "category": "string"}],
  "news": [{"headline": "string", "source": "string", "date": "YYYY-MM-DD", "summary": "string", "url": "url", "categories": ["string"], "isUnverified": boolean}],
  "sources": [{"claim": "string", "sourceName": "string", "url": "url", "dateAccessed": "YYYY-MM-DD", "verified": boolean}],
  "jobs": "url"
}`;

  const response = await llmClient.call({
    userPrompt: prompt,
    systemPrompt: "You are Agent-4, Compiled Schema Lead Editor. Output ONLY valid JSON. Every field must be populated.",
    responseJson: true,
    temperature: 0.2,
    maxTokens: 10000,
    tempId
  });

  if (!response || response.trim().length === 0) {
    throw new Error("Empty response from LLM");
  }
  try {
    return JSON.parse(response);
  } catch (parseErr: any) {
    throw new Error(`JSON parse failed: ${parseErr.message}. Response length: ${response.length}, preview: ${response.substring(0, 200)}`);
  }
}