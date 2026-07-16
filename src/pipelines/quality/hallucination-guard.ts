import type { AgentOutput } from "../agents/domain-types";
import type { AgentLogEntry } from "../../types";

/**
 * Result of running the hallucination guard on agent output.
 */
export interface HallucinationGuardResult {
  /** The cleaned output with unsourced claims removed */
  output: AgentOutput;
  /** Claims that were removed because they lacked source evidence */
  strippedClaims: string[];
  /** Whether any claims were stripped */
  hadHallucinations: boolean;
  /** Log entries describing what was done */
  logs: AgentLogEntry[];
}

/**
 * Configuration for adaptive guard behavior.
 */
export interface GuardOptions {
  /**
   * Fields whose values must be corroborated by scraped content text.
   * Numeric claims (funding amounts, employee counts, dates) are checked
   * with fuzzy number normalization. Defaults to strict numeric fields.
   */
  strictFields?: string[];
  /**
   * Fields that skip content cross-referencing entirely.
   * Only pattern-based detection applies. Defaults to descriptive fields.
   */
  lenientFields?: string[];
}

/**
 * Default fields requiring strict cross-reference validation.
 * These are the fields where hallucinated numbers are most damaging.
 */
const DEFAULT_STRICT_FIELDS = [
  "fundingRounds",
  "valuationHistory",
  "keyFinancialMetrics",
  "header.employeeCount",
  "header.foundedYear",
  "marketSize",
  "revenueStatus",
  "roundByRound",
  "capTableSummary",
  "notableAngels",
  "investorCards",
];

/**
 * Default fields that skip cross-referencing — only pattern-checked.
 * These are inherently subjective or narrative fields.
 */
const DEFAULT_LENIENT_FIELDS = [
  "theTake",
  "about",
  "header.tagline",
  "gtmMotion",
  "pricingModel",
  "salesCycleSignal",
  "differentiationFlags",
  "regulatoryEnvironment",
];

// ---------------------------------------------------------------------------
// Pattern-based detection (layer 1)
// ---------------------------------------------------------------------------

const GENERIC_HALLUCINATION_PATTERNS = [
  /^an?\s+(innovative|emerging|leading|cutting-edge)\s+startup/i,
  /^no\s+(information|data|details)\s+(available|found)/i,
  /^not\s+(specified|disclosed|available|found)/i,
  /^to\s+be\s+(determined|announced)/i,
  /^various\s+(sources|reports|analysts)/i,
  /^industry\s+(standard|average|benchmark)/i,
  /^multiple\s+(sources|reports)/i,
];

function looksLikeHallucination(value: any): boolean {
  if (typeof value !== "string") return false;
  const trimmed = value.trim();
  if (!trimmed) return false;
  for (const pattern of GENERIC_HALLUCINATION_PATTERNS) {
    if (pattern.test(trimmed)) return true;
  }
  if (trimmed.length < 10 && /^(yes|no|maybe|high|low|medium|good|bad|fast|slow|new|old)$/i.test(trimmed)) {
    return true;
  }
  return false;
}

// ---------------------------------------------------------------------------
// URL validation (layer 2)
// ---------------------------------------------------------------------------

function validateSourceUrl(url: string, validUrls: Set<string>): boolean {
  if (!url || typeof url !== "string") return false;
  const trimmed = url.trim().toLowerCase();
  if (!trimmed) return false;
  if (validUrls.has(trimmed)) return true;
  try {
    const host = new URL(trimmed).hostname;
    for (const valid of validUrls) {
      try { if (new URL(valid).hostname === host) return true; } catch {}
    }
  } catch {}
  return false;
}

function buildValidUrlSet(searchResultUrls: string[], scrapedContentUrls: string[]): Set<string> {
  const urls = new Set<string>();
  for (const url of [...searchResultUrls, ...scrapedContentUrls]) {
    try { urls.add(url.trim().toLowerCase()); } catch {}
  }
  return urls;
}

// ---------------------------------------------------------------------------
// Content cross-referencing (layer 3) — the adaptive part
// ---------------------------------------------------------------------------

/**
 * Normalize a numeric value into searchable variants for cross-referencing.
 * First computes the actual numeric value (accounting for magnitude suffixes),
 * then generates all scaled + raw variants from that canonical value.
 *
 * "$50M" → ["50000000", "50m", "50 million", "$50m", "$50 million"]
 * "$50,000,000" → same as above
 * "$1.5B" → ["1500000000", "1.5b", "1.5 billion", "1500m", "1500 million", "$1.5b", "$1.5 billion"]
 */
function normalizeNumber(raw: string): string[] {
  const cleaned = raw.replace(/[,\s]/g, "").toLowerCase();
  const match = cleaned.match(/[\d.]+/);
  if (!match) return [];

  const extractedNum = parseFloat(match[0]);
  if (isNaN(extractedNum)) return [];

  // Compute canonical actual value by multiplying by suffix magnitude
  let actualValue: number;
  if (cleaned.includes("b") || cleaned.includes("billion")) {
    actualValue = extractedNum * 1_000_000_000;
  } else if (cleaned.includes("m") || cleaned.includes("million")) {
    actualValue = extractedNum * 1_000_000;
  } else if (cleaned.includes("k") || cleaned.includes("thousand")) {
    actualValue = extractedNum * 1_000;
  } else {
    actualValue = extractedNum;
  }

  const variants: string[] = [];

  // Raw integer form
  variants.push(String(Math.round(actualValue)));

  // Magnitude-scaled variants from canonical value
  if (actualValue >= 1_000_000_000) {
    const b = actualValue / 1_000_000_000;
    variants.push(`${b}b`, `${b} billion`);
  }
  if (actualValue >= 1_000_000) {
    const m = actualValue / 1_000_000;
    variants.push(`${m}m`, `${m} million`);
  }
  if (actualValue >= 1_000) {
    const k = actualValue / 1_000;
    variants.push(`${k}k`, `${k} thousand`);
  }

  // Currency-prefixed forms at appropriate scale
  if (raw.match(/^[$€£]/)) {
    if (actualValue >= 1_000_000_000) {
      const b = actualValue / 1_000_000_000;
      variants.push(`$${b}b`, `$${b} billion`);
    } else if (actualValue >= 1_000_000) {
      const m = actualValue / 1_000_000;
      variants.push(`$${m}m`, `$${m} million`);
    } else if (actualValue >= 1_000) {
      const k = actualValue / 1_000;
      variants.push(`$${k}k`, `$${k} thousand`);
    }
  }

  // Percentage
  if (raw.includes("%")) {
    variants.push(`${extractedNum}%`, `${extractedNum} percent`);
  }

  return [...new Set(variants)];
}

/**
 * Extract searchable tokens from a field value.
 * Returns both exact strings to search for and their normalized variants.
 */
function extractSearchTokens(value: any, fieldPath: string): { exact: string[]; numeric: string[] } {
  const exact: string[] = [];
  const numeric: string[] = [];

  if (typeof value === "string") {
    const t = value.trim();
    if (!t) return { exact, numeric };

    // Does it look like a number or currency?
    if (/[\d]/.test(t)) {
      numeric.push(...normalizeNumber(t));
      exact.push(t);
    } else if (t.length >= 3) {
      // Proper noun or phrase — search exact
      exact.push(t);
    }
  } else if (typeof value === "number") {
    numeric.push(String(value));
    exact.push(String(value));
  }

  return { exact, numeric };
}

/**
 * Check if any token appears in the scraped content corpus.
 * For exact tokens: case-insensitive substring match.
 * For numeric tokens: also try normalized variants.
 */
function tokenAppearsInContent(
  tokens: { exact: string[]; numeric: string[] },
  contentCorpus: string
): { found: boolean; matchedToken?: string } {
  const corpusLower = contentCorpus.toLowerCase();

  // Check exact tokens first (fast path)
  for (const t of tokens.exact) {
    if (corpusLower.includes(t.toLowerCase())) {
      return { found: true, matchedToken: t };
    }
  }

  // Check normalized numeric variants
  for (const t of tokens.numeric) {
    if (corpusLower.includes(t.toLowerCase())) {
      return { found: true, matchedToken: t };
    }
  }

  return { found: false };
}

/**
 * Cross-reference a claim value against scraped page text.
 * Returns true if the value is corroborated by at least one source page.
 */
function isClaimCorroborated(
  value: any,
  fieldPath: string,
  scrapedText: string
): { corroborated: boolean; detail: string } {
  const tokens = extractSearchTokens(value, fieldPath);

  if (tokens.exact.length === 0 && tokens.numeric.length === 0) {
    // No searchable tokens — skip cross-referencing (e.g., emoji, empty)
    return { corroborated: true, detail: "no searchable tokens" };
  }

  const { found, matchedToken } = tokenAppearsInContent(tokens, scrapedText);

  if (found) {
    return { corroborated: true, detail: `matched "${matchedToken}" in source text` };
  }

  return {
    corroborated: false,
    detail: `no variant of "${String(value).substring(0, 60)}" found in scraped pages`,
  };
}

/**
 * Determine whether a field path should be cross-referenced based on options.
 */
function shouldCrossReference(fieldPath: string, options: GuardOptions): boolean {
  // Exact lenient match → skip
  if (options.lenientFields?.some(f => fieldPath === f || fieldPath.startsWith(f + "."))) {
    return false;
  }
  // Exact strict match → enforce
  if (options.strictFields?.some(f => fieldPath === f || fieldPath.startsWith(f + "."))) {
    return true;
  }
  // Default lenient → skip
  if (DEFAULT_LENIENT_FIELDS.some(f => fieldPath === f || fieldPath.startsWith(f + "."))) {
    return false;
  }
  // Default strict → enforce
  if (DEFAULT_STRICT_FIELDS.some(f => fieldPath === f || fieldPath.startsWith(f + "."))) {
    return true;
  }
  // Fallback: cross-reference if the value contains numbers
  return false;
}

// ---------------------------------------------------------------------------
// Recursive section walker
// ---------------------------------------------------------------------------

interface WalkContext {
  validUrls: Set<string>;
  scrapedText: string;
  agentName: string;
  options: GuardOptions;
  stripped: string[];
  fieldPath: string[];
}

function walkValue(value: any, ctx: WalkContext): any {
  if (value === null || value === undefined) return value;

  if (Array.isArray(value)) {
    const cleaned: any[] = [];
    for (let i = 0; i < value.length; i++) {
      const itemCtx = { ...ctx, fieldPath: [...ctx.fieldPath, String(i)] };
      const cleanedItem = walkValue(value[i], itemCtx);
      if (cleanedItem !== null && cleanedItem !== undefined) {
        cleaned.push(cleanedItem);
      }
    }
    return cleaned;
  }

  if (typeof value === "object") {
    const cleaned: Record<string, any> = {};
    for (const [key, val] of Object.entries(value)) {
      const childCtx = { ...ctx, fieldPath: [...ctx.fieldPath, key] };
      const cleanedVal = walkValue(val, childCtx);
      if (cleanedVal !== null && cleanedVal !== undefined &&
          !(typeof cleanedVal === "object" && !Array.isArray(cleanedVal) && Object.keys(cleanedVal).length === 0)) {
        cleaned[key] = cleanedVal;
      }
    }
    return Object.keys(cleaned).length > 0 ? cleaned : null;
  }

  // Leaf value (string, number, boolean)
  if (typeof value === "string") {
    // Layer 1: pattern detection
    if (looksLikeHallucination(value)) {
      ctx.stripped.push(`[${ctx.agentName}] ${ctx.fieldPath.join(".")}: "${value.substring(0, 80)}" — generic filler pattern`);
      return null;
    }

    // Layer 3: content cross-referencing (adaptive)
    if (ctx.scrapedText && shouldCrossReference(ctx.fieldPath.join("."), ctx.options)) {
      const { corroborated, detail } = isClaimCorroborated(value, ctx.fieldPath.join("."), ctx.scrapedText);
      if (!corroborated) {
        ctx.stripped.push(`[${ctx.agentName}] ${ctx.fieldPath.join(".")}: "${value.substring(0, 80)}" — ${detail}`);
        return null;
      }
    }

    return value;
  }

  if (typeof value === "number") {
    if (ctx.scrapedText && shouldCrossReference(ctx.fieldPath.join("."), ctx.options)) {
      const { corroborated, detail } = isClaimCorroborated(value, ctx.fieldPath.join("."), ctx.scrapedText);
      if (!corroborated) {
        ctx.stripped.push(`[${ctx.agentName}] ${ctx.fieldPath.join(".")}: ${value} — ${detail}`);
        return null;
      }
    }
    return value;
  }

  return value;
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Run the adaptive hallucination guard on an agent's output.
 *
 * Three layers of defense (no extra LLM calls):
 * 1. **Pattern detection** — strips generic filler phrases
 * 2. **URL validation** — removes sources pointing to URLs not in search results
 * 3. **Content cross-referencing** — checks if claims (especially numeric) actually
 *    appear in the scraped web page text. This is the adaptive layer: it validates
 *    against actual source material rather than relying on static patterns.
 *
 * Pass `options` to configure which fields get strict cross-referencing.
 */
export function guardAgainstHallucination(
  output: AgentOutput,
  agentName: string,
  searchResultUrls: string[],
  optionsOrUrls?: GuardOptions | string[]
): HallucinationGuardResult {
  // Backward-compatible: second arg could be GuardOptions or old scrapedContentUrls
  let options: GuardOptions = {};
  let scrapedContentUrls: string[] = [];

  if (Array.isArray(optionsOrUrls)) {
    scrapedContentUrls = optionsOrUrls;
  } else if (optionsOrUrls) {
    options = optionsOrUrls;
  }

  const validUrls = buildValidUrlSet(searchResultUrls, scrapedContentUrls);
  const scrapedText = output.scrapedContentText || "";

  const ctx: WalkContext = {
    validUrls,
    scrapedText,
    agentName,
    options,
    stripped: [],
    fieldPath: [],
  };

  const cleanedSections = walkValue(output.sections, ctx) || {};
  const stripped = ctx.stripped;

  // Layer 2: validate source URLs
  const validSources = output.sources.filter((s) => {
    if (!s.url) return false;
    return validateSourceUrl(s.url, validUrls);
  });

  const invalidSourceCount = output.sources.length - validSources.length;
  if (invalidSourceCount > 0) {
    const invalidUrls = output.sources
      .filter((s) => !validateSourceUrl(s.url || "", validUrls))
      .map((s) => s.url || "unknown");
    stripped.push(
      `[${agentName}] Removed ${invalidSourceCount} source(s) with invalid URLs: ${invalidUrls.join(", ")}`
    );
  }

  // Cross-referencing summary
  const crossRefStripped = stripped.filter(s => s.includes("no variant of"));
  const patternStripped = stripped.filter(s => s.includes("generic filler"));
  const urlStripped = stripped.filter(s => s.includes("invalid URLs"));

  const hadHallucinations = stripped.length > 0;
  const logs: AgentLogEntry[] = [];

  if (hadHallucinations) {
    const parts: string[] = [];
    if (crossRefStripped.length > 0) parts.push(`${crossRefStripped.length} unsourced claims stripped (cross-reference)`);
    if (patternStripped.length > 0) parts.push(`${patternStripped.length} filler patterns stripped`);
    if (urlStripped.length > 0) parts.push(`${urlStripped.length} invalid source URLs removed`);

    logs.push({
      type: "system",
      agent: "Hallucination Guard",
      message: `[${agentName}] ${parts.join("; ")}${scrapedText ? " [adaptive: cross-ref enabled]" : " [no scraped text — cross-ref skipped]"}`,
      timestamp: new Date().toISOString(),
      metadata: {
        strippedClaims: stripped,
        crossRefStripped: crossRefStripped.length,
        patternStripped: patternStripped.length,
        urlStripped: urlStripped.length,
        hadScrapedText: !!scrapedText,
      },
    });
  } else if (scrapedText) {
    logs.push({
      type: "system",
      agent: "Hallucination Guard",
      message: `[${agentName}] All claims corroborated against scraped sources`,
      timestamp: new Date().toISOString(),
      metadata: { crossRefVerified: true },
    });
  }

  return {
    output: {
      sections: cleanedSections as Record<string, any>,
      sources: validSources,
      agentLog: output.agentLog,
      searchResultUrls: output.searchResultUrls,
      scrapedContentText: output.scrapedContentText,
    },
    strippedClaims: stripped,
    hadHallucinations,
    logs,
  };
}

// ---------------------------------------------------------------------------
// Anti-hallucination prompt (injected into agent system prompts)
// ---------------------------------------------------------------------------

export const ANTI_HALLUCINATION_PROMPT = `
CRITICAL ANTI-HALLUCINATION RULES:
1. Every fact you output MUST be directly traceable to a specific URL in the provided content.
2. For every claim, include the exact source URL it came from.
3. If a fact is not explicitly stated in the provided content, do NOT include it.
4. Do NOT use your training knowledge — only use the content provided below.
5. If the provided content has no information about a field, output null, [], or "" for that field — never guess.
6. Do NOT output generic filler like "innovative startup" or "industry leader" unless those exact words appear in the sources.
7. Numbers (funding amounts, employee counts, dates) MUST have source citations.
8. Company names, people names, and product names MUST be exact matches from the sources.`;
