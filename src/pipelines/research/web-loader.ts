import type { SearchResult } from "../shared/types";
import { scrapeUrlWithFallback } from "./scrape-with-fallback";

// ---------------------------------------------------------------------------
// URL filtering — skip domains that reliably block scrapers
// ---------------------------------------------------------------------------

const UNSCRAPABLE_PATTERNS: { host: string; pathPrefix?: string }[] = [
  { host: "linkedin.com", pathPrefix: "/search/" },   // auth wall for search results
  { host: "linkedin.com", pathPrefix: "/jobs/" },
  { host: "twitter.com" },                              // login wall
  { host: "x.com" },
  { host: "facebook.com" },                             // login wall
  { host: "instagram.com" },
];

function isScrapableUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.toLowerCase();
    const path = parsed.pathname.toLowerCase();
    return !UNSCRAPABLE_PATTERNS.some((p) => {
      if (host !== p.host && !host.endsWith("." + p.host)) return false;
      if (p.pathPrefix && !path.startsWith(p.pathPrefix)) return false;
      return true;
    });
  } catch {
    return false;
  }
}

// ---------------------------------------------------------------------------
// Scraping with dedup cache
// ---------------------------------------------------------------------------

interface CachedPage {
  text: string;
  title: string;
  timestamp: number;
}

const scrapeCache = new Map<string, Promise<CachedPage | null>>();
const CACHE_TTL_MS = 300_000; // 5 min

/**
 * Scrape a single URL using LangChain's CheerioWebBaseLoader.
 * Returns the page text and title, or null on failure.
 * Successful results are cached; failures are not.
 */
async function scrapeOne(url: string, timeoutMs: number): Promise<CachedPage | null> {
  const key = url.trim().toLowerCase();

  const cached = scrapeCache.get(key);
  if (cached) return cached;

  const promise = (async (): Promise<CachedPage | null> => {
    const result = await scrapeUrlWithFallback(url, timeoutMs);
    if (!result) {
      scrapeCache.delete(key);
      return null;
    }
    setTimeout(() => scrapeCache.delete(key), CACHE_TTL_MS);
    return { text: result.text, title: result.title, timestamp: Date.now() };
  })();

  scrapeCache.set(key, promise);
  return promise;
}

export function clearScrapeCache(): void {
  scrapeCache.clear();
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

export interface EnrichedSearchResult extends SearchResult {
  scrapedContent?: string;
  scrapeSuccess: boolean;
}

/**
 * Take search results, filter out non-scrapable URLs, scrape the top N pages,
 * and return enriched results with full page content.
 */
export async function enrichSearchResults(
  results: SearchResult[],
  topN: number = 4,
  timeoutMs: number = 15000
): Promise<EnrichedSearchResult[]> {
  // Filter: only scrapable URLs, unique by domain
  const seenDomains = new Set<string>();
  const toScrape: SearchResult[] = [];

  for (const r of results) {
    if (!r.url || !isScrapableUrl(r.url)) continue;
    try {
      const host = new URL(r.url).hostname;
      if (!seenDomains.has(host)) {
        seenDomains.add(host);
        toScrape.push(r);
      }
    } catch {
      continue;
    }
    if (toScrape.length >= topN) break;
  }

  // Scrape in parallel
  const scraped = await Promise.all(
    toScrape.map(async (r) => {
      const page = await scrapeOne(r.url, timeoutMs);
      return {
        ...r,
        scrapedContent: page
          ? `--- SCRAPED: ${r.url} ---\nTitle: ${page.title}\n\n${page.text}\n--- END ---`
          : undefined,
        scrapeSuccess: !!page,
      } as EnrichedSearchResult;
    })
  );

  // Merge back with non-scraped results
  const scrapedUrls = new Set(scraped.map((s) => s.url));
  const remaining = results
    .filter((r) => !scrapedUrls.has(r.url))
    .map((r) => ({ ...r, scrapeSuccess: false } as EnrichedSearchResult));

  const succeeded = scraped.filter(r => r.scrapeSuccess).length;
  if (toScrape.length > 0 && succeeded === 0) {
    console.warn(`[WebLoader] All ${toScrape.length} URLs failed to scrape — falling back to snippets only`);
  } else if (succeeded < toScrape.length) {
    console.log(`[WebLoader] Scraped ${succeeded}/${toScrape.length} URLs successfully`);
  }

  return [...scraped, ...remaining];
}

/**
 * Format enriched results into LLM-ready text.
 * Scraped full-text content first, then search snippets.
 */
export function formatEnrichedResults(enriched: EnrichedSearchResult[]): string {
  const parts: string[] = [];

  const scraped = enriched.filter((r) => r.scrapedContent);
  if (scraped.length > 0) {
    parts.push("=== FULL PAGE CONTENT (scraped) ===");
    for (const r of scraped) {
      parts.push(r.scrapedContent!);
      parts.push("");
    }
  }

  parts.push("=== SEARCH RESULT SNIPPETS ===");
  enriched.forEach((r, i) => {
    const status = r.scrapeSuccess ? "[SCRAPED]" : "[SNIPPET ONLY]";
    parts.push(`[${i + 1}] ${status} ${r.title}\nURL: ${r.url}\n${r.snippet}`);
  });

  return parts.join("\n");
}
