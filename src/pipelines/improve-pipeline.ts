import { Startup, StartupProfile, AgentLogEntry } from "../types";
import { ImprovePipelineInput, ImprovePipelineOutput, ProgressEvent, AuditResult } from "./shared/types";
import { auditProfile } from "./audit/profile-auditor";
import { runImproveResearch, generateFixes } from "./agents/fix-generator";
import { mergeWithProvenance, applyTopLevelUpdates } from "./merge/provenance";
import { sanitizeStartupProfile, isPlaceholderUrl } from "./schema/sanitizer";
import { runQualityGates, formatGateReport } from "./quality/gates";
import { computeQualityScore } from "./quality/scorer";
import { writeStartupAtomic, readStartups } from "./storage/transactional";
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

export async function runImprovePipeline(
  input: ImprovePipelineInput,
  ctx: PipelineContext = {}
): Promise<ImprovePipelineOutput> {
  const { startup, context, tempId } = input;
  const agentLogs: AgentLogEntry[] = [];

  agentLogs.push({
    type: "system",
    agent: "Improve Pipeline",
    message: `Initialize improve pipeline for "${startup.name}"`,
    timestamp: new Date().toISOString()
  });

  if (tempId) clearPipelineState(tempId);

  emit(ctx, "audit", 10, "Auditing profile completeness & staleness...");

  const audit: AuditResult = auditProfile(startup);

  agentLogs.push({
    type: "research",
    agent: "Profile Auditor",
    message: `Audit complete: ${audit.missing.length} missing, ${audit.sparse.length} sparse, ${audit.stale.length} stale`,
    timestamp: new Date().toISOString(),
    metadata: audit
  });

  if (audit.all.length === 0) {
    emit(ctx, "complete", 100, "Profile already complete", { updated: false });
    agentLogs.push({
      type: "system",
      agent: "Improve Pipeline",
      message: "No improvement needed — all fields look complete.",
      timestamp: new Date().toISOString()
    });
    return {
      startup,
      profileQuality: startup.profileQuality || computeQualityScore(startup.profile),
      agentLogs,
      audit,
      updated: false,
      summary: "All fields already populated."
    };
  }

  emit(ctx, "research", 25, "Running targeted research on missing/stale fields...");

  const evidence = await runImproveResearch(startup, audit, tempId, ctx.onProgress);

  const verifiedCount = evidence.claims.filter(c => c.status === "verified").length;
  agentLogs.push({
    type: "research",
    agent: "Evidence Layer",
    message: `Research complete: ${evidence.claims.length} claims extracted, ${verifiedCount} verified`,
    timestamp: new Date().toISOString(),
    metadata: { totalClaims: evidence.claims.length, verifiedClaims: verifiedCount }
  });

  emit(ctx, "generate-fixes", 55, "Generating field fixes via AI...");

  const fixes = await generateFixes(startup, audit, evidence, context, tempId, (msg) => emit(ctx, "generate-fixes", 55, msg));

  if (!fixes || Object.keys(fixes).length === 0) {
    agentLogs.push({
      type: "system",
      agent: "Improve Pipeline",
      message: "AI returned no fixes. Profile unchanged.",
      timestamp: new Date().toISOString()
    });
    return {
      startup,
      profileQuality: startup.profileQuality || computeQualityScore(startup.profile),
      agentLogs,
      audit,
      updated: false,
      summary: "Failed to generate improvements."
    };
  }

  emit(ctx, "merge", 75, "Merging fixes with provenance tracking...");

  const topLevelUpdates: any = {};
  const profileUpdates: any = {};
  
  for (const [key, value] of Object.entries(fixes)) {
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
      "improve",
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
    agent: "Improve Pipeline",
    message: `Profile improved. Quality: ${previousQuality(updatedStartup) ?? profileQuality.toFixed(2)} → ${profileQuality.toFixed(2)}. Firestore: ${writeResult.firestoreSync ? "synced" : "skipped"}`,
    timestamp: new Date().toISOString(),
    metadata: { 
      version: writeResult.version,
      gatesPassed: gateReport.passed,
      newScore: profileQuality
    }
  });

  emit(ctx, "complete", 100, `Improvement complete (quality: ${profileQuality.toFixed(2)})`);

  if (tempId) clearPipelineState(tempId);

  const remaining = audit.all.filter(a => {
    const keys = a.path.replace("profile.", "").split(".");
    let val: any = updatedStartup.profile;
    for (const k of keys) {
      if (val && typeof val === "object") val = val[k];
      else return true;
    }
    return !val;
  });

  return {
    startup: updatedStartup,
    profileQuality,
    agentLogs,
    audit: { ...audit, all: remaining },
    updated: true,
    summary: `Profile improved. Filled ${audit.all.length - remaining.length} fields. Quality: ${profileQuality.toFixed(2)}.`,
  };
}

function previousQuality(startup: Startup): number | undefined {
  return (startup as any).profileQuality;
}