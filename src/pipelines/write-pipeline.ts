import { Startup, StartupProfile, AgentLogEntry } from "../types";
import { WritePipelineInput, WritePipelineOutput, ProgressEvent } from "./shared/types";
import { resolveEntity } from "./research/entity-resolver";
import { runSecGuard } from "./agents/agent0-sec-guard";
import { runWebSearch } from "./research/search-orchestrator";
import { enrichContextWithScrapedUrls, isUrlString } from "./research/scraper";
import { clearScrapeCache } from "./research/web-loader";
import { resetPlaywrightBrowser } from "./research/scrape-with-fallback";
import { sanitizeStartupProfile, isPlaceholderUrl } from "./schema/sanitizer";
import { runQualityGates, formatGateReport, getMissingCoreFields } from "./quality/gates";
import { computeQualityScore } from "./quality/scorer";
import { guardAgainstHallucination } from "./quality/hallucination-guard";
import { writeStartupAtomic, readStartups } from "./storage/transactional";
import { clearPipelineState, llmClient } from "./providers/llm-client";
import { mergeAgentOutputs } from "./agents/lead-editor";
import type { AgentInput, AgentOutput } from "./agents/domain-types";
import { withRetryOptions } from "./shared/retry";
import { runIdentityAgent } from "./agents/agent-01-identity";
import { runValuationAgent } from "./agents/agent-02-valuation";
import { runProductAgent } from "./agents/agent-03-product";
import { runMarketAgent } from "./agents/agent-04-market";
import { runLeadershipAgent } from "./agents/agent-05-leadership";
import { runGtmAgent } from "./agents/agent-06-gtm";
import { runNewsAgent } from "./agents/agent-07-news";
import { runRiskAgent } from "./agents/agent-08-risk";

interface PipelineContext {
  tempId?: string;
  firestoreDb?: any;
  onProgress?: (event: ProgressEvent) => void;
}

function emit(ctx: PipelineContext, stage: string, percent: number, message?: string, metadata?: any) {
  if (ctx.onProgress) ctx.onProgress({ stage, percent, message, metadata });
}

function makeStartupId(name: string): string {
  return name.toLowerCase().trim()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-");
}

function findUniqueId(existingList: any[], baseId: string): string {
  let finalId = baseId || "unnamed";
  let count = 1;
  while (existingList.some((s: any) => s.id === finalId)) {
    finalId = `${baseId || "unnamed"}-${count}`;
    count++;
  }
  return finalId;
}

async function validateSourceUrls(
  sources: { url: string; claim?: string; sourceName?: string }[],
): Promise<{ url: string; alive: boolean; status?: number }[]> {
  const uniqueUrls = [...new Set(sources.map(s => s.url).filter(Boolean))];
  if (uniqueUrls.length === 0) return [];

  const results = await Promise.allSettled(
    uniqueUrls.map(async (url) => {
      try {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 5000);
        const resp = await fetch(url, { method: "HEAD", signal: controller.signal });
        clearTimeout(timeoutId);
        return { url, alive: resp.ok, status: resp.status };
      } catch {
        return { url, alive: false, status: undefined };
      }
    }),
  );

  return results.map(r =>
    r.status === "fulfilled"
      ? r.value
      : { url: "unknown", alive: false, status: undefined },
  );
}

const AGENTS: { key: string; label: string; run: (input: AgentInput) => Promise<any> }[] = [
  { key: "identity", label: "Identity Agent", run: runIdentityAgent },
  { key: "valuation", label: "Valuation Agent", run: runValuationAgent },
  { key: "product", label: "Product Agent", run: runProductAgent },
  { key: "market", label: "Market Agent", run: runMarketAgent },
  { key: "leadership", label: "Leadership Agent", run: runLeadershipAgent },
  { key: "gtm", label: "GTM Agent", run: runGtmAgent },
  { key: "news", label: "News Agent", run: runNewsAgent },
  { key: "risk", label: "Risk Agent", run: runRiskAgent },
];

export async function runWritePipeline(
  input: WritePipelineInput,
  ctx: PipelineContext = {}
): Promise<WritePipelineOutput> {
  const { name, industry, tagline, elevatorPitch, websiteUrl, foundedYear, location, founders, context: rawContext, tempId } = input;
  const agentLogs: AgentLogEntry[] = [];

  agentLogs.push({
    type: "system",
    agent: "Write Pipeline",
    message: `Initialize write pipeline for "${name}" [${industry}]`,
    timestamp: new Date().toISOString(),
  });

  if (tempId) clearPipelineState(tempId);

  // Clear the shared scrape cache for a fresh pipeline run
  clearScrapeCache();
  resetPlaywrightBrowser();

  emit(ctx, "scrape-urls", 2, "Checking input fields for URLs to scrape...");
  const { enrichedContext, scrapedUrls, elevatorPitchTitle, elevatorPitchDescription } = await enrichContextWithScrapedUrls(
    rawContext, tagline, elevatorPitch, websiteUrl,
  );
  const context = enrichedContext;
  if (scrapedUrls.length > 0) {
    agentLogs.push({
      type: "research", agent: "URL Scraper",
      message: `Scraped ${scrapedUrls.length} URL(s): ${scrapedUrls.join(", ")} — content added to context`,
      timestamp: new Date().toISOString(),
      metadata: { scrapedUrls },
    });
    emit(ctx, "scrape-urls", 4, `Scraped ${scrapedUrls.length} URL(s)`);
  }

  const existingStartups = readStartups();
  const existingProfile = existingStartups.find(
    (s: any) => s.name?.toLowerCase().trim() === name.toLowerCase().trim(),
  );
  if (existingProfile) {
    throw new Error(`Company profile for "${name}" already exists (id: ${existingProfile.id}). Use the improve/update pipeline instead.`);
  }

  let elevatorPitchNormalized: string;
  if (elevatorPitch && isUrlString(elevatorPitch) && (elevatorPitchTitle || elevatorPitchDescription)) {
    elevatorPitchNormalized = [elevatorPitchTitle, elevatorPitchDescription].filter(Boolean).join(" — ");
  } else {
    elevatorPitchNormalized = elevatorPitch?.trim() ||
      `An innovative startup in ${industry}. Create background, technology, and operations around "${name}".`;
  }

  emit(ctx, "entity-resolve", 5, "Resolving entity identity & SEC status in parallel...");

  const [entity, secResult] = await Promise.all([
    resolveEntity(name, websiteUrl, tempId, ctx.onProgress),
    (async () => {
      const secQuery = `"${name}" stock exchange listing IPO SEC ticker symbol NASDAQ NYSE`;
      const secSearch = await runWebSearch(secQuery, tempId).catch(() => ({ provider: "none", query: secQuery, results: [] }));
      return runSecGuard(name, industry, secSearch.results, tempId);
    })(),
  ]);

  agentLogs.push({
    type: "research", agent: "Entity Resolver",
    message: `Entity resolved: ${entity.canonicalName} | domain=${entity.domain || "unknown"} | confidence=${entity.confidence.toFixed(2)}`,
    timestamp: new Date().toISOString(),
    metadata: entity,
  });

  if (secResult.isPublic) {
    agentLogs.push({
      type: "system", agent: "SEC Guard",
      message: `BLOCKED: "${name}" is publicly traded. Pipeline aborted.`,
      timestamp: new Date().toISOString(),
      metadata: { decision: secResult.decision },
    });
    throw new Error(`"${name}" is publicly traded. StartupWiki is strictly reserved for private startups only.`);
  }

  agentLogs.push({
    type: "research", agent: "SEC Guard",
    message: "PRIVATE status confirmed",
    timestamp: new Date().toISOString(),
  });

  emit(ctx, "domain-agents", 20, `Launching ${AGENTS.length} domain agents in parallel...`);

  const agentInput: AgentInput = {
    name,
    industry,
    entity,
    context,
    websiteUrl,
    elevatorPitchTitle,
    elevatorPitchDescription,
    tempId,
  };

  const agentResults: Record<string, AgentOutput | null> = {};
  let agentsCompleted = 0;

  await Promise.all(AGENTS.map(async ({ key, label, run }) => {
    try {
      const output = await withRetryOptions(
        () => run(agentInput),
        {
          maxAttempts: 3,
          baseDelayMs: 1000,
          noRetryOn: ["blocked", "publicly traded", "key invalid"],
          onRetry: (attempt, err) => {
            emit(ctx, "domain-agents", 20 + (agentsCompleted / AGENTS.length) * 40, `${label} retry ${attempt}/3: ${err.message}`);
          },
        }
      );

      // Apply anti-hallucination guard to validate claims against search sources
      const searchResultUrls = output.searchResultUrls || [];
      const guardResult = guardAgainstHallucination(output, label, searchResultUrls);

      if (guardResult.hadHallucinations) {
        agentLogs.push(...guardResult.logs);
        emit(ctx, "domain-agents", 20 + (agentsCompleted / AGENTS.length) * 40, `${label}: stripped ${guardResult.strippedClaims.length} unsourced claims`);
      }

      agentResults[key] = guardResult.output;
      agentsCompleted++;
      emit(ctx, "domain-agents", 20 + (agentsCompleted / AGENTS.length) * 40, `${label} completed`);
    } catch (err: any) {
      agentResults[key] = null;
      agentsCompleted++;
      agentLogs.push({
        type: "system", agent: label,
        message: `Agent failed after retries: ${err.message}`,
        timestamp: new Date().toISOString(),
      });
      emit(ctx, "domain-agents", 20 + (agentsCompleted / AGENTS.length) * 40, `${label} failed: ${err.message}`);
    }
  }));

  emit(ctx, "validate-sources", 62, "Validating source URLs...");

  {
    const allSources: { url: string; claim: string; sourceName: string }[] = [];
    for (const output of Object.values(agentResults)) {
      if (output?.sources) allSources.push(...output.sources);
    }
    const validationResults = await validateSourceUrls(allSources);
    const deadUrls = new Set(validationResults.filter(r => !r.alive).map(r => r.url));
    if (deadUrls.size > 0) {
      for (const key of Object.keys(agentResults)) {
        if (agentResults[key]?.sources) {
          agentResults[key].sources = agentResults[key].sources.filter((s: any) => !deadUrls.has(s.url));
        }
      }
      agentLogs.push({
        type: "synthesis", agent: "URL Validator",
        message: `Removed ${deadUrls.size} dead source URL(s): ${Array.from(deadUrls).join(", ")}`,
        timestamp: new Date().toISOString(),
        metadata: { removedUrls: Array.from(deadUrls) },
      });
    }
  }

  emit(ctx, "merge", 64, "Merging agent outputs...");

  const { profile: profilePartial, sources, agentLogs: mergeLogs } = mergeAgentOutputs(agentResults, name);
  agentLogs.push(...mergeLogs);

  emit(ctx, "sanitize", 90, "Sanitizing & scoring profile...");

  const sanitizedProfile = sanitizeStartupProfile(profilePartial) as StartupProfile | null;
  if (!sanitizedProfile) {
    throw new Error(`Sanitization produced empty profile for "${name}" - all fields were placeholder or empty`);
  }

  if (sanitizedProfile.sources) {
    sanitizedProfile.sources = sanitizedProfile.sources.filter((s: any) =>
      s.url && s.url.trim() !== "" && !isPlaceholderUrl(s.url),
    );
  }
  if (sources.length > (sanitizedProfile.sources?.length || 0)) {
    sanitizedProfile.sources = sources;
  }

  const profileQuality = computeQualityScore(sanitizedProfile);

  emit(ctx, "quality-gates", 95, "Running quality gates...");

  const gateReport = runQualityGates(sanitizedProfile, { claims: [], entityName: name, extractedAt: new Date().toISOString() });

  agentLogs.push({
    type: "synthesis", agent: "Quality Gates",
    message: formatGateReport(gateReport),
    timestamp: new Date().toISOString(),
    metadata: { gatesPassed: gateReport.passed, score: profileQuality },
  });

  emit(ctx, "similar-startups", 97, "Finding similar startups in same industry...");

  const similarIds = findSimilarStartups(existingStartups, name, industry);
  if (similarIds.length > 0) {
    agentLogs.push({
      type: "synthesis",
      agent: "Similar Startups",
      message: `Linked ${similarIds.length} similar startup(s) in "${industry}": ${similarIds.join(", ")}`,
      timestamp: new Date().toISOString(),
      metadata: { similarIds },
    });
  }

  emit(ctx, "persist", 98, "Persisting atomically...");

  const baseId = makeStartupId(name);
  const finalId = findUniqueId(existingStartups, baseId);

  const newStartup: Startup = {
    id: finalId,
    name,
    industry,
    tagline: tagline || sanitizedProfile.header?.tagline || null,
    elevatorPitch: elevatorPitchNormalized,
    logoEmoji: sanitizedProfile.header?.logo || "🚀",
    websiteUrl: websiteUrl || sanitizedProfile.header?.website || undefined,
    foundedYear: foundedYear || sanitizedProfile.header?.foundedYear || null,
    location: location || sanitizedProfile.header?.hq || null,
    founders: founders && founders.length > 0 ? founders : [name],
    lastUpdated: new Date().toISOString(),
    profile: sanitizedProfile,
    agentLogs,
    profileQuality,
    similarStartupIds: similarIds.length > 0 ? similarIds : undefined,
    createdBy: "write-pipeline",
    creatorEmail: "pipeline@system",
  };

  const writeResult = await writeStartupAtomic(newStartup, { claims: [], entityName: name, extractedAt: new Date().toISOString() }, {
    firestoreDb: ctx.firestoreDb,
    retries: 3,
  });

  if (!writeResult.success) {
    throw new Error(`Failed to persist profile for "${name}": ${(writeResult.errors || ["Unknown error"]).join(", ")}`);
  }

  agentLogs.push({
    type: "system", agent: "Write Pipeline",
    message: `Saved ${name} with quality ${profileQuality.toFixed(2)}. Gates: ${gateReport.passed ? "PASSED" : "FAILED"}. Firestore: ${writeResult.firestoreSync ? "synced" : "skipped"}`,
    timestamp: new Date().toISOString(),
    metadata: { version: writeResult.version, gatesPassed: gateReport.passed },
  });

  emit(ctx, "complete", 100, `Profile complete (quality: ${profileQuality.toFixed(2)})`);

  if (tempId) clearPipelineState(tempId);

  return {
    startup: newStartup,
    profileQuality,
    agentLogs,
    evidence: { claims: [], entityName: name, extractedAt: new Date().toISOString() },
  };
}

/**
 * Finds 2-3 similar startups in the same industry by profileQuality (highest first),
 * excluding the current startup by name. Used to populate similarStartupIds.
 */
export function findSimilarStartups(
  allStartups: any[],
  currentName: string,
  industry: string
): string[] {
  const currentNameLower = (currentName || "").toLowerCase().trim();
  const industryLower = (industry || "").toLowerCase().trim();

  // Build a map of candidate startups in the same or overlapping industry
  const candidates: { id: string; quality: number }[] = [];

  for (const s of allStartups) {
    const sName = (s.name || "").toLowerCase().trim();
    if (!sName || sName === currentNameLower) continue;

    const sIndustry = (s.industry || "").toLowerCase().trim();
    if (!sIndustry) continue;

    // Match if industries overlap (e.g. "AI & Machine Learning" contains "ai")
    const industryMatch =
      sIndustry.includes(industryLower) ||
      industryLower.includes(sIndustry) ||
      sIndustry.split(/[&,]/).some((part: string) => industryLower.includes(part.trim())) ||
      industryLower.split(/[&,]/).some((part: string) => sIndustry.includes(part.trim()));

    if (!industryMatch) continue;

    candidates.push({
      id: s.id,
      quality: s.profileQuality ?? 0,
    });
  }

  // Sort by quality descending, then pick up to 3
  candidates.sort((a, b) => b.quality - a.quality);
  return candidates.slice(0, 3).map(c => c.id);
}
