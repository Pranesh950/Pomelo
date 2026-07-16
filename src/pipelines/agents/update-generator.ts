import { Startup, StartupProfile } from "../../types";
import { EvidenceBundle, FreshnessResult, ProgressCallback } from "../shared/types";
import { llmClient } from "../providers/llm-client";
import { buildUpdateQueries } from "../research/queries";
import { runWebSearch } from "../research/search-orchestrator";
import { extractEvidenceClaims } from "../evidence/extractor";
import { corroborateClaims } from "../evidence/corroborator";
import { resolveConflicts } from "../evidence/conflict-resolver";

export async function runUpdateResearch(
  startup: Startup,
  freshness: FreshnessResult,
  tempId?: string,
  onProgress?: ProgressCallback
): Promise<EvidenceBundle> {
  if (onProgress) onProgress({ stage: "update-research", percent: 10, message: "Planning freshness queries" });
  
  const queries = buildUpdateQueries(freshness, startup);
  
  if (onProgress) onProgress({ stage: "update-research", percent: 30, message: `Running ${queries.length} recency searches` });
  
  const responses = await Promise.all(
    queries.map(q => runWebSearch(q, tempId).catch(() => ({ provider: "none", query: q, results: [], error: "failed" })))
  );
  
  if (onProgress) onProgress({ stage: "update-research", percent: 70, message: "Extracting evidence" });
  
  const evidence = await extractEvidenceClaims(responses, startup.name, tempId);
  const corroborated = corroborateClaims(evidence);
  const resolved = await resolveConflicts(corroborated, startup.name);
  
  if (onProgress) onProgress({ stage: "update-research", percent: 100, message: `Update evidence: ${resolved.claims.length} claims` });
  
  return resolved;
}

export async function generateUpdates(
  startup: Startup,
  freshness: FreshnessResult,
  evidence: EvidenceBundle,
  tempId?: string
): Promise<{ summary: string; fields: any }> {
  const freshnessSummary = freshness.all.map(f => `  [${f.issue.toUpperCase()}] ${f.section}: ${f.detail}`).join("\n");
  
  const staleSnapshot: Record<string, any> = {};
  for (const f of freshness.all) {
    const keys = f.path.replace("profile.", "").split(".");
    let val: any = f.path.startsWith("profile.") ? startup.profile : startup;
    for (const k of keys) {
      if (val && typeof val === "object") val = val[k];
      else { val = undefined; break; }
    }
    staleSnapshot[f.path] = val;
  }

  const evidenceText = evidence.claims
    .filter(c => c.status === "verified" || c.status === "estimated")
    .map(c => `${c.fieldPath}: ${c.claim} [${c.status}, confidence: ${c.confidence.toFixed(2)}]`)
    .join("\n");

  const prompt = `You are a startup research analyst running an UPDATE PIPELINE for "${startup.name}". Find and replace OUTDATED or INACCURATE info with CURRENT 2025/2026 data.

STARTUP: ${startup.name}
INDUSTRY: ${startup.industry}
TAGLINE: ${startup.tagline}
WEBSITE: ${startup.websiteUrl || "N/A"}

STALE/MISSING FIELDS:
${freshnessSummary}

CURRENT VALUES:
${JSON.stringify(staleSnapshot, null, 2)}

EVIDENCE:
${evidenceText || "No evidence available."}

CRITICAL RULES:
1. REPLACE stale data with current info — do NOT keep old news/old funding rounds/outdated team info. Prefer 2025/2026.
2. For [stale]: replace with fresh content; for [missing]: fill with content.
3. If no evidence is available for a field or array, set its value to null or [] respectively. Do not force fabrication.
4. For quickStats, provide up to 6 entries covering STAGE, EMPLOYEES, FOUNDED, HQ, VALUATION, FUNDING (BACKERS). If any is unknown, set its value to null or omit.
5. NEVER hype phrases ("poised to disrupt", "game-changing", "revolutionary").
6. Mark estimated values "verified: false" or "estimated: true"; verified values "verified: true".

Output ONLY valid JSON:
{
  "summary": "Brief summary of updates",
  "fields": {
    "tagline": "string or null",
    "elevatorPitch": "string or null",
    "founders": ["string"] or null,
    "foundedYear": "YYYY or null",
    "location": "string or null",
    "header.stage": "string or null",
    "header.employeeCount": "string or null",
    "header.hq": "string or null",
    "theTake": "string or null",
    "about": "string or null",
    "quickStats": [{"label": "...", "value": "...", "verified": false}] or null,
    "latestSignal": [{"headline": "...", "abstract": "...", "publisher": "...", "date": "2025-...", "url": "..."}] or null,
    "fundingRounds": [{"date": "...", "roundType": "...", "amount": "...", "leadInvestors": "...", "valuationAtRound": "...", "roundNotes": "..."}] or null,
    "keyFinancialMetrics": {"grossMargin": "...", "ltvCac": "...", "paybackPeriod": "...", "arr": "...", "burnMultiple": "...", "revenueGrowth": "..."} or null,
    "revenueStatus": {"text": "...", "sourced": false} or null,
    "products": [{"name": "...", "description": "...", "category": "...", "deploymentStatus": "...", "plainEnglishExplanation": "..."}] or null,
    "pricingModel": "string or null",
    "techStack": [{"category": "...", "technologies": ["..."], "plainEnglishExplanation": "..."}] or null,
    "proprietaryTech": [{"name": "...", "description": "...", "category": "...", "plainEnglishExplanation": "..."}] or null,
    "coreIP": {"patents": [], "proprietarySystems": [], "keyClaims": [], "plainLanguageSummary": "..."} or null,
    "marketSize": {"tam": "...", "sam": "...", "som": "...", "marketGrowthRate": "..."} or null,
    "marketDrivers": [{"driver": "...", "impact": "..."}] or null,
    "competitiveMatrix": [{"name": "...", "type": "...", "funding": "...", "keyDifferentiator": "...", "moatSummary": "...", "plainLanguageMoat": "..."}] or null,
    "riskRegister": [{"category": "...", "description": "...", "mitigation": "...", "severity": "...", "confidence": "..."}] or null,
    "regulatoryEnvironment": {"relevantLaws": [], "oversightBodies": [], "pendingLegislation": [], "notes": "...", "overallRisk": "..."} or null,
    "leadership": [{"name": "...", "title": "...", "background": "...", "linkedInUrl": "...", "tenure": "..."}] or null,
    "boardOfDirectors": [{"name": "...", "title": "...", "affiliation": "...", "isInvestorSeat": false, "tenure": "..."}] or null,
    "keyHiresDepartures": {"notableHires": [{"name": "...", "title": "...", "date": "2025-...", "impact": "..."}], "notableDepartures": []} or null,
    "gtmMotion": "string or null",
    "targetCustomerSegments": [{"segment": "...", "tags": [], "segmentSize": "..."}] or null,
    "knownCustomers": [{"name": "...", "useCase": "...", "isPublic": false}] or null,
    "salesCycleSignal": {"estimatedCycleLength": "...", "dealSizeRange": "...", "winRate": "..."} or null,
    "integrationEcosystem": [{"name": "...", "description": "...", "integrationType": "..."}] or null,
    "timeline": [{"date": "2025-...", "event": "...", "description": "...", "category": "..."}] or null,
    "news": [{"headline": "...", "source": "...", "date": "2025-...", "summary": "...", "url": "...", "sentiment": "positive|neutral|negative"}] or null,
    "sources": [{"claim": "...", "sourceName": "...", "url": "...", "verified": false}] or null,
    "jobs": "url string or null"
  }
}`;

  const response = await llmClient.call({
    userPrompt: prompt,
    systemPrompt: "You are a startup research update pipeline. Find and replace stale info with current 2025/2026 data. Output ONLY valid JSON with summary and fields. Every array must have 3+ real entries. Never use placeholders. Prioritize freshness — prefer 2025/2026 data.",
    responseJson: true,
    temperature: 0.3,
    maxTokens: 16000,
    tempId
  });

  return JSON.parse(response);
}