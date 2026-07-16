import { EvidenceClaim, EvidenceBundle, EvidenceSource } from "../shared/types";

function normalizeUrl(url: string): string {
  try {
    const u = new URL(url);
    return u.hostname.replace("www.", "") + u.pathname;
  } catch {
    return url;
  }
}

function areIndependentSources(sources: EvidenceSource[]): boolean {
  const domains = new Set(sources.map(s => {
    try { return new URL(s.url).hostname; } catch { return s.url; }
  }));
  return domains.size >= 2;
}

function groupClaimsByField(claims: EvidenceClaim[]): Map<string, EvidenceClaim[]> {
  const groups = new Map<string, EvidenceClaim[]>();
  for (const claim of claims) {
    const key = claim.fieldPath;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(claim);
  }
  return groups;
}

function mergeSimilarClaims(claims: EvidenceClaim[]): EvidenceClaim[] {
  if (claims.length <= 1) return claims;
  
  const merged: EvidenceClaim[] = [];
  const used = new Set<number>();
  
  for (let i = 0; i < claims.length; i++) {
    if (used.has(i)) continue;
    
    const base = claims[i];
    const similar = [base];
    used.add(i);
    
    for (let j = i + 1; j < claims.length; j++) {
      if (used.has(j)) continue;
      const other = claims[j];
      
      if (JSON.stringify(base.value) === JSON.stringify(other.value) ||
          (typeof base.value === "string" && typeof other.value === "string" &&
           base.value.toLowerCase().trim() === other.value.toLowerCase().trim())) {
        similar.push(other);
        used.add(j);
      }
    }
    
    const allSources = similar.flatMap(c => c.sources);
    const allContradicted = similar.flatMap(c => c.contradictedBy || []);
    const maxConfidence = Math.max(...similar.map(c => c.confidence));
    
    merged.push({
      ...base,
      confidence: maxConfidence,
      sources: allSources,
      contradictedBy: allContradicted,
      status: allSources.length >= 2 && areIndependentSources(allSources) ? "verified" : 
              allSources.length > 0 ? "estimated" : "unknown"
    });
  }
  
  return merged;
}

function detectConflicts(claims: EvidenceClaim[]): EvidenceClaim[] {
  const byField = groupClaimsByField(claims);
  const conflicts: EvidenceClaim[] = [];
  
  for (const [field, fieldClaims] of byField) {
    if (fieldClaims.length < 2) continue;
    
    const values = new Map<string, EvidenceClaim[]>();
    for (const claim of fieldClaims) {
      const key = JSON.stringify(claim.value);
      if (!values.has(key)) values.set(key, []);
      values.get(key)!.push(claim);
    }
    
    if (values.size > 1) {
      const sorted = Array.from(values.entries()).sort((a, b) => {
        const aSources = a[1].flatMap(c => c.sources).length;
        const bSources = b[1].flatMap(c => c.sources).length;
        return bSources - aSources;
      });
      
      const [winningKey, winningClaims] = sorted[0];
      const losingClaims = sorted.slice(1).flatMap(([, c]) => c);
      
      for (const winner of winningClaims) {
        winner.contradictedBy = losingClaims.flatMap(c => c.sources);
        conflicts.push(winner);
      }
    }
  }
  
  return conflicts;
}

export function corroborateClaims(bundle: EvidenceBundle): EvidenceBundle {
  const { claims } = bundle;
  const grouped = groupClaimsByField(claims);
  const mergedClaims: EvidenceClaim[] = [];
  
  for (const [field, fieldClaims] of grouped) {
    const merged = mergeSimilarClaims(fieldClaims);
    mergedClaims.push(...merged);
  }
  
  const conflictedClaims = detectConflicts(mergedClaims);
  
  for (const claim of mergedClaims) {
    const sources = claim.sources;
    if (sources.length >= 2 && areIndependentSources(sources)) {
      claim.status = "verified";
    } else if (sources.length === 1) {
      claim.status = "estimated";
    } else {
      claim.status = "unknown";
    }
    
    const recencyBoost = sources.some(s => (s.recencyDays ?? 999) < 90) ? 0.1 : 0;
    claim.confidence = Math.min(claim.confidence + recencyBoost, 1);
  }
  
  return {
    ...bundle,
    claims: mergedClaims,
    rawContext: bundle.rawContext
  };
}