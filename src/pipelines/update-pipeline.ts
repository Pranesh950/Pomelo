import { Startup, StartupProfile, AgentLogEntry } from "../types";
import { UpdatePipelineInput, UpdatePipelineOutput, ProgressEvent, FreshnessResult } from "./shared/types";
import { auditFreshness } from "./audit/freshness-auditor";
import { runUpdateResearch, generateUpdates } from "./agents/update-generator";
import { mergeWithProvenance, applyTopLevelUpdates } from "./merge/provenance";
import { sanitizeStartupProfile, isPlaceholderUrl } from "./schema/sanitizer";
import { runQualityGates, formatGateReport } from "./quality/gates";
import { computeQualityScore } from "./quality/scorer";
import { writeStartupAtomic } from "./storage/transactional";
import { clearPipelineState } from "./providers/llm-client";

interface PipelineContext {
  tempId?: string;
  firestoreDb?: any;
  
  onProgress?: (event: ProgressEvent) => void;
}

function emit(ctx: PipelineContext, stage: string, percent: number, message?: string, metadata?: any) {
  if (ctx.onProgress) {
    ctx.onProgress({ stage, percent, message, metadata });
  }
}

export async function runUpdatePipeline(
  input: UpdatePipelineInput,
  ctx: PipelineContext = {}
): Promise<UpdatePipelineOutput> {
  const { startup, forceRefresh = false, tempId } = input;
  const agentLogs: AgentLogEntry[] = [];

  agentLogs.push({
    type: "system",
    agent: "Update Pipeline",
    message: `Initialize update pipeline for "${startup.name}"${forceRefresh ? " (forced)" : ""}`,
    timestamp: new Date().toISOString()
  });

  if (tempId) clearPipelineState(tempId);

  emit(ctx, "freshness-audit", 10, "Checking field freshness...");

  const freshness: FreshnessResult = auditFreshness(startup);
  
  if (forceRefresh && freshness.all.length < 5) {
    for (const field of ALL_UPDATE_FIELDS) {
      freshness.all.push({ section: field, path: `profile.${field}`, issue: "missing", detail: "Forced refresh" });
      freshness.missing.push({ section: field, path: `profile.${field}`, issue: "missing", detail: "Forced refresh" });
    }
  }

  agentLogs.push({
    type: "research",
    agent: "Freshness Auditor",
    message: `Audit complete: ${freshness.stale.length} stale, ${freshness.missing.length} missing`,
    timestamp: new Date().toISOString(),
    metadata: freshness
  });

  if (freshness.all.length === 0) {
    emit(ctx, "complete", 100, "All fields are current", { updated: false });
    agentLogs.push({
      type: "system",
      agent: "Update Pipeline",
      message: "All fields are fresh and up to date.",
      timestamp: new Date().toISOString()
    });
    return {
      startup,
      profileQuality: startup.profileQuality || computeQualityScore(startup.profile),
      agentLogs,
      freshness,
      updated: false,
      summary: "All fields are current and up to date."
    };
  }

  emit(ctx, "research", 25, "Running 2025/2026 recency searches...");

  const evidence = await runUpdateResearch(startup, freshness, tempId, ctx.onProgress);

  const verifiedCount = evidence.claims.filter(c => c.status === "verified").length;
  agentLogs.push({
    type: "research",
    agent: "Evidence Layer",
    message: `Update evidence: ${evidence.claims.length} claims, ${verifiedCount} verified`,
    timestamp: new Date().toISOString(),
    metadata: { totalClaims: evidence.claims.length, verifiedClaims: verifiedCount }
  });

  emit(ctx, "generate-updates", 55, "Generating fresh AI updates...");

  const updateResult = await generateUpdates(startup, freshness, evidence, tempId);
  const updates = updateResult.fields;

  if (!updates || Object.keys(updates).length === 0) {
    agentLogs.push({
      type: "system",
      agent: "Update Pipeline",
      message: "AI returned no updates. Profile unchanged.",
      timestamp: new Date().toISOString()
    });
    return {
      startup,
      profileQuality: startup.profileQuality || computeQualityScore(startup.profile),
      agentLogs,
      freshness,
      updated: false,
      summary: "Failed to generate updates."
    };
  }

  emit(ctx, "merge", 75, "Smart merge: prepend news, append timeline, upsert funding...");

  const topLevelUpdates: any = {};
  const profileUpdates: any = {};
  
  for (const [key, value] of Object.entries(updates)) {
    if (["tagline", "elevatorPitch", "founders", "foundedYear", "location"].includes(key)) {
      topLevelUpdates[key] = value;
    } else if (value !== null && value !== undefined) {
      profileUpdates[key] = value;
    }
  }

  const evidenceConfidence = new Map<string, number>();
  for (const claim of evidence.claims) {
    if (!evidenceConfidence.has(claim.fieldPath) || claim.confidence > (evidenceConfidence.get(claim.fieldPath) || 0)) {
      evidenceConfidence.set(claim.fieldPath, claim.confidence);
    }
  }

  let mergedProfile = startup.profile;
  if (Object.keys(profileUpdates).length > 0) {
    mergedProfile = mergeWithProvenance(
      mergedProfile,
      profileUpdates,
      new Map(),
      "update",
      evidenceConfidence
    );
  }

  let updatedStartup = startup;
  if (Object.keys(topLevelUpdates).length > 0) {
    updatedStartup = applyTopLevelUpdates(updatedStartup, topLevelUpdates);
  }

  emit(ctx, "sanitize", 85, "Sanitizing URLs and placeholders...");

  const sanitizedProfile = sanitizeStartupProfile(mergedProfile) as StartupProfile;

  if (sanitizedProfile.sources) {
    sanitizedProfile.sources = sanitizedProfile.sources.filter((s: any) => 
      s.url && s.url.trim() !== "" && !isPlaceholderUrl(s.url)
    );
  }
  
  if (sanitizedProfile.leadership) {
    sanitizedProfile.leadership = sanitizedProfile.leadership.map((l: any) => ({
      ...l, linkedInUrl: l.linkedInUrl && !isPlaceholderUrl(l.linkedInUrl) ? l.linkedInUrl : null
    }));
  }
  
  if (sanitizedProfile.news) {
    sanitizedProfile.news = sanitizedProfile.news.map((n: any) => ({
      ...n, url: n.url && !isPlaceholderUrl(n.url) ? n.url : null
    }));
  }

  const profileQuality = computeQualityScore(sanitizedProfile);

  emit(ctx, "quality-gates", 90, "Running quality gates...");

  const gateReport = runQualityGates(sanitizedProfile, evidence);

  agentLogs.push({
    type: "synthesis",
    agent: "Quality Gates",
    message: formatGateReport(gateReport),
    timestamp: new Date().toISOString(),
    metadata: { gatesPassed: gateReport.passed, score: profileQuality }
  });

  emit(ctx, "persist", 95, "Persisting atomically...");

  updatedStartup = {
    ...updatedStartup,
    profile: sanitizedProfile,
    lastUpdated: new Date().toISOString(),
    profileQuality,
    agentLogs: [...(updatedStartup.agentLogs || []), ...agentLogs].slice(-50),
  };

  const writeResult = await writeStartupAtomic(updatedStartup, evidence, { 
    firestoreDb: ctx.firestoreDb,
    retries: 3
  });

  agentLogs.push({
    type: "system",
    agent: "Update Pipeline",
    message: `Profile refreshed. Quality: ${profileQuality.toFixed(2)}. Firestore: ${writeResult.firestoreSync ? "synced" : "skipped"}`,
    timestamp: new Date().toISOString(),
    metadata: { 
      version: writeResult.version,
      gatesPassed: gateReport.passed,
      staleReplaced: freshness.stale.length,
      missingFilled: freshness.missing.length,
    }
  });

  emit(ctx, "complete", 100, `Update complete (quality: ${profileQuality.toFixed(2)})`);

  if (tempId) clearPipelineState(tempId);

  return {
    startup: updatedStartup,
    profileQuality,
    agentLogs,
    freshness,
    updated: true,
    summary: updateResult.summary || `Profile updated. Replaced ${freshness.stale.length} stale fields, filled ${freshness.missing.length} missing. Quality: ${profileQuality.toFixed(2)}.`,
  };
}

const ALL_UPDATE_FIELDS = [
  "news", "timeline", "latestSignal", "fundingRounds", "leadership",
  "boardOfDirectors", "products", "techStack", "competitiveMatrix",
  "marketSize", "keyFinancialMetrics", "revenueStatus"
];