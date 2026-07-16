import { StartupProfile } from "../../types";
import { QUALITY_WEIGHTED_FIELDS } from "../shared/constants";
import { isEmptyOrPlaceholder } from "../schema/sanitizer";

function getNested(obj: any, path: string): any {
  return path.split(".").reduce((o, k) => (o && typeof o === "object") ? o[k] : undefined, obj);
}

export function computeQualityScore(profile: StartupProfile): number {
  if (!profile || typeof profile !== "object") return 0;
  
  let totalWeight = 0;
  let filledWeight = 0;
  
  for (const field of QUALITY_WEIGHTED_FIELDS) {
    totalWeight += field.weight;
    const val = getNested(profile, field.path);
    
    if (!isEmptyOrPlaceholder(val)) {
      if (Array.isArray(val)) {
        if (val.length >= 2) filledWeight += field.weight;
        else if (val.length === 1) filledWeight += field.weight * 0.5;
        else filledWeight += field.weight * 0.3;
      } else {
        filledWeight += field.weight;
      }
    }
  }
  
  return totalWeight > 0 ? Math.round((filledWeight / totalWeight) * 100) / 100 : 0;
}

export function getQualityBreakdown(profile: StartupProfile): { field: string; weight: number; filled: boolean; value?: any }[] {
  return QUALITY_WEIGHTED_FIELDS.map(field => {
    const val = getNested(profile, field.path);
    const filled = !isEmptyOrPlaceholder(val);
    return { field: field.path, weight: field.weight, filled, value: val };
  });
}

export function getMissingFields(profile: StartupProfile): string[] {
  return getQualityBreakdown(profile)
    .filter(f => !f.filled)
    .map(f => f.field);
}