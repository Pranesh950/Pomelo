import { EvidenceClaim, EvidenceBundle, EvidenceSource } from "../shared/types";

export function mapClaimsToProfile(
  bundle: EvidenceBundle
): { sources: any[]; coverageMap: Map<string, EvidenceClaim[]> } {
  const coverageMap = new Map<string, EvidenceClaim[]>();
  const sourceMap = new Map<string, EvidenceSource>();
  
  for (const claim of bundle.claims) {
    if (!coverageMap.has(claim.fieldPath)) {
      coverageMap.set(claim.fieldPath, []);
    }
    coverageMap.get(claim.fieldPath)!.push(claim);
    
    for (const source of claim.sources) {
      const key = source.url;
      if (!sourceMap.has(key)) {
        sourceMap.set(key, source);
      }
    }
  }
  
  const sources = Array.from(sourceMap.values()).map(s => ({
    claim: `Referenced in ${s.title}`,
    sourceName: s.title,
    url: s.url,
    dateAccessed: new Date().toISOString().split("T")[0],
    verified: true
  }));
  
  return { sources, coverageMap };
}

export function getEvidenceForField(
  coverageMap: Map<string, EvidenceClaim[]>,
  fieldPath: string
): EvidenceClaim[] {
  return coverageMap.get(fieldPath) || [];
}

export function getBestClaim(
  coverageMap: Map<string, EvidenceClaim[]>,
  fieldPath: string
): EvidenceClaim | null {
  const claims = coverageMap.get(fieldPath);
  if (!claims || claims.length === 0) return null;
  
  return claims.reduce((best, current) => 
    current.confidence > best.confidence ? current : best
  );
}

export function claimToValue(claim: EvidenceClaim): any {
  if (typeof claim.value === "object" && claim.value !== null) {
    return claim.value;
  }
  return claim.value;
}