import { StartupProfile, Startup } from "../../types";
import { FieldProvenance, ProfileWithProvenance } from "../shared/types";

function deepClone<T>(obj: T): T {
  return JSON.parse(JSON.stringify(obj));
}

function getNested(obj: any, path: string): any {
  return path.split(".").reduce((o, k) => (o && typeof o === "object") ? o[k] : undefined, obj);
}

function setNested(obj: any, path: string, value: any): void {
  const keys = path.split(".");
  let current = obj;
  for (let i = 0; i < keys.length - 1; i++) {
    if (!current[keys[i]] || typeof current[keys[i]] !== "object") {
      current[keys[i]] = {};
    }
    current = current[keys[i]];
  }
  current[keys[keys.length - 1]] = value;
}

function dedupeByUrl(arr: any[]): any[] {
  const seen = new Set<string>();
  return arr.filter(item => {
    const url = item.url || item.sourceUrl || item.link;
    if (!url || seen.has(url)) return false;
    seen.add(url);
    return true;
  });
}

function dedupeByDateEvent(arr: any[]): any[] {
  const seen = new Set<string>();
  return arr.filter(item => {
    const key = `${item.date}|${item.event}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function mergeFundingRounds(existing: any[], incoming: any[]): any[] {
  const byKey = new Map<string, any>();
  
  for (const round of existing) {
    const key = `${round.roundType}|${round.date}`;
    byKey.set(key, round);
  }
  
  for (const round of incoming) {
    const key = `${round.roundType}|${round.date}`;
    const existing = byKey.get(key);
    if (!existing || (round.valuationAtRound && !existing.valuationAtRound)) {
      byKey.set(key, round);
    }
  }
  
  return Array.from(byKey.values()).sort((a, b) => 
    new Date(b.date).getTime() - new Date(a.date).getTime()
  );
}

function replaceBadQuickStats(existing: any[], incoming: any[]): any[] {
  const goodExisting = existing.filter(qs => {
    const v = (qs.value || "").trim();
    return v && v !== "Unknown" && v !== "Undisclosed" && v !== "NOT_FOUND" && v !== "TBD" && v !== "N/A";
  });
  
  const seen = new Set<string>();
  const combined = [...goodExisting, ...incoming].filter(qs => {
    const label = (qs.label || "").trim().toLowerCase();
    if (seen.has(label)) return false;
    seen.add(label);
    return true;
  });
  
  return combined;
}

export function mergeWithProvenance(
  current: StartupProfile,
  updates: Partial<StartupProfile>,
  evidenceClaims: Map<string, any[]>,
  source: "write" | "improve" | "update" | "manual",
  evidenceConfidence?: Map<string, number>
): StartupProfile {
  const merged = deepClone(current);
  const provenance: Record<string, FieldProvenance> = {};
  
  for (const [path, value] of Object.entries(updates)) {
    if (value === null || value === undefined) continue;
    if (Array.isArray(value) && value.length === 0) continue;
    if (typeof value === "object" && !Array.isArray(value) && Object.keys(value).length === 0) continue;
    
    const currentValue = getNested(merged, path);
    const currentProvenance = (current as ProfileWithProvenance)._provenance?.[path];
    const currentConfidence = currentProvenance?.confidence ?? 0.5;
    const newConfidence = evidenceConfidence?.get(path) ?? 0.7;
    
    if (newConfidence <= currentConfidence && currentValue !== null && currentValue !== undefined) {
      continue;
    }
    
    let mergedValue: any;
    
    if (path === "news" && Array.isArray(value) && Array.isArray(currentValue)) {
      mergedValue = dedupeByUrl([...value, ...currentValue]).slice(0, 10);
    } else if (path === "timeline" && Array.isArray(value) && Array.isArray(currentValue)) {
      mergedValue = dedupeByDateEvent([...currentValue, ...value])
        .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
    } else if (path === "fundingRounds" && Array.isArray(value) && Array.isArray(currentValue)) {
      mergedValue = mergeFundingRounds(currentValue, value);
    } else if (path === "quickStats" && Array.isArray(value) && Array.isArray(currentValue)) {
      mergedValue = replaceBadQuickStats(currentValue, value);
    } else if (path === "sources" && Array.isArray(value) && Array.isArray(currentValue)) {
      mergedValue = dedupeByUrl([...value, ...currentValue]);
    } else if (Array.isArray(value) && Array.isArray(currentValue)) {
      mergedValue = dedupeByUrl([...currentValue, ...value]);
    } else if (typeof value === "object" && !Array.isArray(value) && typeof currentValue === "object" && !Array.isArray(currentValue)) {
      mergedValue = { ...currentValue, ...value };
    } else {
      mergedValue = value;
    }
    
    setNested(merged, path, mergedValue);
    provenance[path] = {
      value: mergedValue,
      source,
      evidenceRef: evidenceClaims.has(path) ? path : undefined,
      confidence: newConfidence,
      lastVerified: new Date().toISOString()
    };
  }
  
  (merged as ProfileWithProvenance)._provenance = {
    ...(current as ProfileWithProvenance)._provenance,
    ...provenance
  };
  
  return merged;
}

export function applyTopLevelUpdates(
  startup: Startup,
  updates: { tagline?: string; elevatorPitch?: string; founders?: string[]; foundedYear?: string; location?: string }
): Startup {
  const updated = { ...startup };
  
  for (const [key, value] of Object.entries(updates)) {
    if (value !== null && value !== undefined && 
        !(Array.isArray(value) && value.length === 0)) {
      updated[key as keyof Startup] = value as any;
    }
  }
  
  return updated;
}