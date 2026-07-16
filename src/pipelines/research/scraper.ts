import { scrapeUrlWithFallback } from "./scrape-with-fallback";

const URL_REGEX = /^https?:\/\/[^\s"'<>,)]+\.[^\s"'<>,)]+/i;

export interface ScrapedContent {
  url: string;
  title: string;
  description: string;
  text: string;
  headings: string[];
  links: string[];
  success: boolean;
  error?: string;
}

/**
 * Check if a string looks like a URL that can be scraped.
 */
export function isUrlString(value: string): boolean {
  if (!value || typeof value !== "string") return false;
  const trimmed = value.trim();
  if (!trimmed) return false;
  return URL_REGEX.test(trimmed);
}

/**
 * Fetch a URL and extract readable content using Cheerio first, then Playwright fallback.
 */
export async function scrapeUrl(url: string, timeoutMs: number = 10000): Promise<ScrapedContent> {
  try {
    const result = await scrapeUrlWithFallback(url, timeoutMs);
    if (!result) {
      return {
        url,
        title: "",
        description: "",
        text: "",
        headings: [],
        links: [],
        success: false,
        error: "No content extracted from page",
      };
    }
    return {
      url,
      title: result.title,
      description: "",
      text: result.text,
      headings: [],
      links: [],
      success: true,
    };
  } catch (err: any) {
    const errMsg = err.message || String(err);
    return {
      url,
      title: "",
      description: "",
      text: "",
      headings: [],
      links: [],
      success: false,
      error: errMsg,
    };
  }
}

/**
 * Format scraped content into a text block suitable for LLM context.
 */
export function formatScrapedContent(scraped: ScrapedContent): string {
  if (!scraped.success) {
    return `[URL scrape failed: ${scraped.error}]`;
  }

  const parts: string[] = [`--- SCRAPED CONTENT FROM: ${scraped.url} ---`];

  if (scraped.title) parts.push(`Title: ${scraped.title}`);
  if (scraped.description) parts.push(`Description: ${scraped.description}`);

  if (scraped.headings.length > 0) {
    parts.push(`Sections: ${scraped.headings.join(" | ")}`);
  }

  if (scraped.text) {
    parts.push(`\nContent:\n${scraped.text}`);
  }

  parts.push(`--- END SCRAPED CONTENT ---`);
  return parts.join("\n");
}

/**
 * Check if any of the input fields contain URLs and scrape them.
 * Returns enriched context with scraped content appended.
 */
export interface EnrichResult {
  enrichedContext: string;
  scrapedUrls: string[];
  /** Title from the scraped elevatorPitch page, if applicable */
  elevatorPitchTitle?: string;
  /** Description from the scraped elevatorPitch page, if applicable */
  elevatorPitchDescription?: string;
}

export async function enrichContextWithScrapedUrls(
  context: string | undefined,
  tagline: string | undefined,
  elevatorPitch: string | undefined,
  websiteUrl: string | undefined
): Promise<EnrichResult> {
  const candidates: { source: string; value: string }[] = [];

  if (context && isUrlString(context)) {
    candidates.push({ source: "context", value: context.trim() });
  }
  if (tagline && isUrlString(tagline)) {
    candidates.push({ source: "tagline", value: tagline.trim() });
  }
  if (elevatorPitch && isUrlString(elevatorPitch)) {
    candidates.push({ source: "elevatorPitch", value: elevatorPitch.trim() });
  }
  if (websiteUrl && isUrlString(websiteUrl)) {
    candidates.push({ source: "website", value: websiteUrl.trim() });
  }

  // Deduplicate by URL
  const seen = new Set<string>();
  const uniqueCandidates = candidates.filter((c) => {
    if (seen.has(c.value)) return false;
    seen.add(c.value);
    return true;
  });

  if (uniqueCandidates.length === 0) {
    return { enrichedContext: context || "", scrapedUrls: [] };
  }

  const scrapedParts: string[] = [];
  const scrapedUrls: string[] = [];

  // Scrape all unique URLs in parallel
  const results = await Promise.allSettled(
    uniqueCandidates.map(async (candidate) => {
      const scraped = await scrapeUrl(candidate.value);
      return { candidate, scraped };
    })
  );

  for (const result of results) {
    if (result.status === "fulfilled") {
      const { candidate, scraped } = result.value;
      if (scraped.success) {
        scrapedParts.push(formatScrapedContent(scraped));
        scrapedUrls.push(candidate.value);
        console.log(
          `[Scraper] Successfully scraped ${candidate.source}: ${candidate.value} (${scraped.text.length} chars)`
        );
      } else {
        console.warn(
          `[Scraper] Failed to scrape ${candidate.source}: ${candidate.value} — ${scraped.error}`
        );
      }
    } else {
      console.warn(
        `[Scraper] Error scraping URL: ${result.reason?.message || result.reason}`
      );
    }
  }

  if (scrapedParts.length === 0) {
    return { enrichedContext: context || "", scrapedUrls: [] };
  }

  const scrapedBlock = scrapedParts.join("\n\n");
  const enrichedContext = context
    ? `${context}\n\n${scrapedBlock}`
    : scrapedBlock;

  // Extract title/description from elevatorPitch scrape for use as normalized pitch
  let elevatorPitchTitle: string | undefined;
  let elevatorPitchDescription: string | undefined;
  if (elevatorPitch && isUrlString(elevatorPitch)) {
    const epResult = results.find(
      (r) =>
        r.status === "fulfilled" &&
        r.value.candidate.source === "elevatorPitch" &&
        r.value.scraped.success
    );
    if (epResult && epResult.status === "fulfilled") {
      elevatorPitchTitle = epResult.value.scraped.title || undefined;
      elevatorPitchDescription =
        epResult.value.scraped.description || undefined;
    }
  }

  return { enrichedContext, scrapedUrls, elevatorPitchTitle, elevatorPitchDescription };
}
