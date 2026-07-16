import { Startup, StartupProfile } from "../../types";
import { EvidenceBundle, AuditResult, ProgressCallback } from "../shared/types";
import { llmClient } from "../providers/llm-client";
import { buildImproveQueries } from "../research/queries";
import { runWebSearch } from "../research/search-orchestrator";
import { extractEvidenceClaims } from "../evidence/extractor";
import { corroborateClaims } from "../evidence/corroborator";
import { resolveConflicts } from "../evidence/conflict-resolver";

export async function generateFixes(
  startup: Startup,
  audit: AuditResult,
  evidence: EvidenceBundle,
  context: string | undefined,
  tempId?: string,
  onProgress?: (msg: string) => void
): Promise<Partial<StartupProfile> & { tagline?: string; elevatorPitch?: string; founders?: string[]; foundedYear?: string; location?: string }> {
  const auditSummary = audit.all.map(a => `  - ${a.section} (${a.status}): ${a.detail}`).join("\n");
  
  const profileSnapshot: Record<string, any> = {};
  for (const a of audit.all) {
    const keys = a.path.replace("profile.", "").split(".");
    let val: any = a.path.startsWith("profile.") ? startup.profile : startup;
    for (const k of keys) {
      if (val && typeof val === "object") val = val[k];
      else { val = undefined; break; }
    }
    profileSnapshot[a.path.replace("profile.", "")] = val;
  }

  const evidenceText = evidence.claims
    .filter(c => c.status === "verified" || c.status === "estimated")
    .map(c => `${c.fieldPath}: ${c.claim} [${c.status}, confidence: ${c.confidence.toFixed(2)}]`)
    .join("\n");

  const contextSnippets = evidence.rawContext?.length
    ? "\nSEARCH SNIPPETS:\n" + evidence.rawContext.slice(0, 30).join("\n---\n")
    : "";

  const prompt = `You are a startup research analyst improving the "${startup.name}" profile.

STARTUP: ${startup.name}
INDUSTRY: ${startup.industry}
TAGLINE: ${startup.tagline}
WEBSITE: ${startup.websiteUrl || "N/A"}

FIELDS TO FIX:
${auditSummary}

CURRENT VALUES:
${JSON.stringify(profileSnapshot, null, 2)}

EVIDENCE FROM WEB RESEARCH:
${evidenceText || "No structured evidence available."}
${contextSnippets}

${context ? `ADDITIONAL CONTEXT:\n${context}\n` : ""}TASK: For each field above, provide realistic, well-researched content using the evidence and search snippets.
RULES:
1. PRIORITIZE RECENCY — prefer 2025/2026 data.
2. Use evidence where available — do NOT fabricate.
3. If no evidence is available for a field or array, set its value to null or [] respectively. Do not force fabrication.
4. For quickStats, provide up to 6 entries covering STAGE, EMPLOYEES, FOUNDED, HQ, VALUATION, FUNDING (BACKERS). If any is unknown, set its value to null or omit.
5. NO generic phrases: "poised to disrupt", "game-changing", "revolutionary", "cutting-edge".
6. Mark estimates with "estimated": true or "verified": false.

Output ONLY valid JSON:
{
  "summary": "Brief summary of improvements",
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
    "fundingRounds": [{"date": "...", "roundType": "...", "amount": "...", "leadInvestors": "...", "valuationAtRound": "...", "roundNotes": "..."}] or null,
    "valuationHistory": [{"round": "...", "valuation": "...", "date": "..."}] or null,
    "keyFinancialMetrics": {"grossMargin": "...", "ltvCac": "...", "paybackPeriod": "...", "arr": "...", "burnMultiple": "...", "revenueGrowth": "..."} or null,
    "revenueStatus": {"text": "...", "sourced": false} or null,
    "capTableSummary": [{"investor": "...", "tier": "...", "ownershipEstimate": "...", "notes": "..."}] or null,
    "investorCards": [{"firmName": "...", "tier": "...", "roundsParticipated": [], "totalEstimatedCheck": "...", "fundStageFocus": "...", "firmDescription": "...", "notablePortfolio": "...", "investorType": "...", "partnerName": "...", "firmWebsite": "..."}] or null,
    "notableAngels": [{"name": "...", "background": "...", "notableInvestments": "...", "expertise": "..."}] or null,
    "products": [{"name": "...", "description": "...", "category": "...", "deploymentStatus": "...", "plainEnglishExplanation": "..."}] or null,
    "pricingModel": "string or null",
    "techStack": [{"category": "...", "technologies": ["..."], "plainEnglishExplanation": "..."}] or null,
    "proprietaryTech": [{"name": "...", "description": "...", "category": "...", "plainEnglishExplanation": "..."}] or null,
    "coreIP": {"patents": [], "proprietarySystems": [], "keyClaims": [], "plainLanguageSummary": "..."} or null,
    "differentiationFlags": {"technicallyNovel": [], "commerciallyPositioned": [], "summarySentence": "..."} or null,
    "marketSize": {"tam": "...", "sam": "...", "som": "...", "marketGrowthRate": "..."} or null,
    "marketDrivers": [{"driver": "...", "impact": "..."}] or null,
    "competitiveMatrix": [{"name": "...", "type": "...", "funding": "...", "keyDifferentiator": "...", "moatSummary": "...", "plainLanguageMoat": "..."}] or null,
    "riskRegister": [{"category": "...", "description": "...", "mitigation": "...", "severity": "...", "confidence": "..."}] or null,
    "regulatoryEnvironment": {"relevantLaws": [], "oversightBodies": [], "pendingLegislation": [], "notes": "...", "overallRisk": "..."} or null,
    "leadership": [{"name": "...", "title": "...", "background": "...", "linkedInUrl": "...", "tenure": "..."}] or null,
    "boardOfDirectors": [{"name": "...", "title": "...", "affiliation": "...", "isInvestorSeat": false, "tenure": "..."}] or null,
    "keyHiresDepartures": {"notableHires": [], "notableDepartures": []} or null,
    "gtmMotion": "string or null",
    "targetCustomerSegments": [{"segment": "...", "tags": [], "segmentSize": "..."}] or null,
    "distributionChannels": [{"channel": "...", "efficiency": "..."}] or null,
    "salesCycleSignal": {"estimatedCycleLength": "...", "dealSizeRange": "...", "winRate": "..."} or null,
    "knownCustomers": [{"name": "...", "useCase": "...", "isPublic": false}] or null,
    "partnershipEcosystem": [{"partner": "...", "type": "...", "description": "...", "maturity": "..."}] or null,
    "timeline": [{"date": "...", "event": "...", "description": "...", "category": "..."}] or null,
    "news": [{"headline": "...", "source": "...", "date": "...", "summary": "...", "url": "...", "sentiment": "..."}] or null,
    "sources": [{"claim": "...", "sourceName": "...", "url": "...", "verified": false}] or null,
    "jobs": "url string or null",
    "integrationEcosystem": [{"name": "...", "description": "...", "integrationType": "..."}] or null
  }
}`;

  let elapsed = 0;
  const heartbeat = onProgress ? setInterval(() => {
    elapsed += 10;
    onProgress(`Generating fixes... (${elapsed}s)`);
  }, 10000) : undefined;

  let response: string;
  try {
    response = await llmClient.call({
      userPrompt: prompt,
      systemPrompt: "You are a startup research analyst filling missing fields. Output ONLY valid JSON with summary and fields. Every array must have 3+ real entries. Never use placeholders.",
      responseJson: true,
      temperature: 0.4,
      maxTokens: 20000,
      tempId
    });
  } finally {
    clearInterval(heartbeat);
  }

  const parsed = JSON.parse(response);
  return parsed.fields || {};
}

export async function runImproveResearch(
  startup: Startup,
  audit: AuditResult,
  tempId?: string,
  onProgress?: ProgressCallback
): Promise<EvidenceBundle> {
  if (onProgress) onProgress({ stage: "improve-research", percent: 10, message: "Planning targeted queries" });
  
  const queries = buildImproveQueries(audit, startup);
  
  if (onProgress) onProgress({ stage: "improve-research", percent: 30, message: `Running ${queries.length} searches` });
  
  const responses = await Promise.all(
    queries.map(q => runWebSearch(q, tempId).catch(() => ({ provider: "none", query: q, results: [], error: "failed" })))
  );
  
  if (onProgress) onProgress({ stage: "improve-research", percent: 70, message: "Extracting evidence" });
  
  const evidence = await extractEvidenceClaims(responses, startup.name, tempId);
  const corroborated = corroborateClaims(evidence);
  const resolved = await resolveConflicts(corroborated, startup.name);
  
  if (onProgress) onProgress({ stage: "improve-research", percent: 100, message: `Evidence ready: ${resolved.claims.length} claims` });
  
  return resolved;
}