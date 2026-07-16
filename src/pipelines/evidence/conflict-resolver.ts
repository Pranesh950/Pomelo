import { EvidenceClaim, EvidenceBundle, EvidenceSource } from "../shared/types";
import { llmClient } from "../providers/llm-client";

interface Conflict {
  fieldPath: string;
  claim: EvidenceClaim;
  alternatives: EvidenceClaim[];
}

function findConflicts(bundle: EvidenceBundle): Conflict[] {
  const conflicts: Conflict[] = [];
  const byField = new Map<string, EvidenceClaim[]>();
  
  for (const claim of bundle.claims) {
    if (!byField.has(claim.fieldPath)) byField.set(claim.fieldPath, []);
    byField.get(claim.fieldPath)!.push(claim);
  }
  
  for (const [fieldPath, claims] of byField) {
    if (claims.length < 2) continue;
    
    const values = new Map<string, EvidenceClaim[]>();
    for (const claim of claims) {
      const key = JSON.stringify(claim.value);
      if (!values.has(key)) values.set(key, []);
      values.get(key)!.push(claim);
    }
    
    if (values.size > 1) {
      const sorted = Array.from(values.entries()).sort((a, b) => {
        const aWeight = a[1].reduce((sum, c) => sum + c.confidence * c.sources.length, 0);
        const bWeight = b[1].reduce((sum, c) => sum + c.confidence * c.sources.length, 0);
        return bWeight - aWeight;
      });
      
      const [, winningClaims] = sorted[0];
      const losingClaims = sorted.slice(1).flatMap(([, c]) => c);
      
      for (const winner of winningClaims) {
        conflicts.push({
          fieldPath,
          claim: winner,
          alternatives: losingClaims
        });
      }
    }
  }
  
  return conflicts;
}

async function resolveWithLLM(conflict: Conflict, entityName: string): Promise<{ winner: EvidenceClaim; reason: string }> {
  const prompt = `Resolve conflicting data for ${entityName}:

FIELD: ${conflict.fieldPath}

CURRENT BEST CLAIM:
Value: ${JSON.stringify(conflict.claim.value)}
Confidence: ${conflict.claim.confidence.toFixed(2)}
Sources: ${conflict.claim.sources.map(s => `${s.title} (${s.provider})`).join("; ")}

ALTERNATIVE CLAIMS:
${conflict.alternatives.map((alt, i) => `
  Option ${i + 1}:
  Value: ${JSON.stringify(alt.value)}
  Confidence: ${alt.confidence.toFixed(2)}
  Sources: ${alt.sources.map(s => `${s.title} (${s.provider})`).join("; ")}
`).join("\n")}

Rules:
1. Prefer claims with more independent sources
2. Prefer more recent sources (< 90 days)
3. Prefer specific values over vague ones
4. For dates/numbers: prefer precise values
5. If truly uncertain, pick the one with highest confidence * source count

Return ONLY JSON: { "winnerIndex": 0|1|2..., "reason": "brief explanation" }`;

  try {
    const result = await llmClient.call({
      userPrompt: prompt,
      systemPrompt: "You are a fact-checking resolver. Output only valid JSON.",
      responseJson: true,
      temperature: 0.1,
      maxTokens: 500
    });
    
    const parsed = JSON.parse(result);
    const winnerIdx = parsed.winnerIndex;
    const winner = winnerIdx === 0 ? conflict.claim : conflict.alternatives[winnerIdx - 1];
    
    return { winner, reason: parsed.reason };
  } catch {
    return { winner: conflict.claim, reason: "LLM resolution failed, keeping highest-confidence claim" };
  }
}

export async function resolveConflicts(bundle: EvidenceBundle, entityName: string): Promise<EvidenceBundle> {
  const conflicts = findConflicts(bundle);
  
  if (conflicts.length === 0) return bundle;
  
  const resolvedClaims = new Map<string, EvidenceClaim>();

  for (const conflict of conflicts) {
    const { winner } = await resolveWithLLM(conflict, entityName);
    const key = `${conflict.fieldPath}:${JSON.stringify(winner.value)}`;
    const sourcesCount = winner.sources?.length || 0;
    const hasMultipleSources = sourcesCount >= 2 &&
      new Set(winner.sources.map((s: any) => normalizeHostname(s.url))).size >= 2;
    resolvedClaims.set(key, {
      ...winner,
      status: hasMultipleSources ? "verified" : "estimated"
    });
  }

  const conflictedFields = new Set(conflicts.map(c => c.fieldPath));

  const finalClaims = bundle.claims
    .map(claim => {
      const key = `${claim.fieldPath}:${JSON.stringify(claim.value)}`;
      return resolvedClaims.get(key) || claim;
    })
    .filter(claim => {
      if (!conflictedFields.has(claim.fieldPath)) return true;
      const winner = Array.from(resolvedClaims.values()).find(rc => rc.fieldPath === claim.fieldPath);
      if (!winner) return true;
      return JSON.stringify(claim.value) === JSON.stringify(winner.value);
    });

  return { ...bundle, claims: finalClaims, rawContext: bundle.rawContext };
}

function normalizeHostname(url: string): string {
  try { return new URL(url).hostname.replace(/^www\./, ""); } catch { return url; }
}