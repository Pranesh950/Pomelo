import { CheerioWebBaseLoader } from "@langchain/community/document_loaders/web/cheerio";

let playwrightBrowser: any = null;
let browserInitPromise: Promise<any> | null = null;

async function getPlaywrightBrowser(): Promise<any> {
  if (playwrightBrowser) return playwrightBrowser;
  if (browserInitPromise) return browserInitPromise;
  browserInitPromise = (async () => {
    try {
      const { chromium } = await import("playwright");
      const browser = await chromium.launch({ headless: true });
      playwrightBrowser = browser;
      return browser;
    } catch (e) {
      browserInitPromise = null;
      throw e;
    }
  })();
  return browserInitPromise;
}

async function scrapeWithCheerio(url: string, timeoutMs: number): Promise<{ text: string; title: string } | null> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const loader = new CheerioWebBaseLoader(url, {
      timeout: timeoutMs,
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
        Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "Accept-Language": "en-US,en;q=0.5",
      },
    });
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error("Timeout")), timeoutMs);
    });
    const docs = await Promise.race([loader.load(), timeout]);
    if (!docs || docs.length === 0 || !docs[0]?.pageContent) return null;
    const text = docs[0].pageContent.replace(/\n{3,}/g, "\n\n").replace(/[ \t]{3,}/g, "  ").trim().substring(0, 15000);
    const title = docs[0].metadata?.title || "";
    if (text.length < 200) return null;
    return { text, title };
  } catch {
    return null;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function scrapeWithPlaywright(url: string, timeoutMs: number): Promise<{ text: string; title: string } | null> {
  try {
    const browser = await getPlaywrightBrowser();
    const context = await browser.newContext({ locale: "en-US" });
    const page = await context.newPage();
    try {
      await page.goto(url, { waitUntil: "networkidle", timeout: timeoutMs });
      const text = await page.innerText("body");
      const title = await page.title();
      await context.close();
      const cleaned = text.replace(/\n{3,}/g, "\n\n").replace(/[ \t]{3,}/g, "  ").trim().substring(0, 15000);
      if (cleaned.length < 100) return null;
      return { text: cleaned, title };
    } catch (e) {
      await context.close();
      return null;
    }
  } catch {
    return null;
  }
}

export async function scrapeUrlWithFallback(url: string, timeoutMs: number = 10000): Promise<{ text: string; title: string } | null> {
  const result = await scrapeWithCheerio(url, timeoutMs);
  if (result) return result;
  return scrapeWithPlaywright(url, timeoutMs);
}

export function resetPlaywrightBrowser(): void {
  if (playwrightBrowser) {
    try { playwrightBrowser.close(); } catch {}
    playwrightBrowser = null;
  }
  browserInitPromise = null;
}
