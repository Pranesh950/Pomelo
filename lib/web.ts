/**
 * Native web tools for every desk.
 *
 * - search: a real search API (Tavily, Brave or Serper), chosen by whichever
 *   key is set.
 * - fetch: read one public page as text, with no browser.
 * - browse: drive a real headless browser over CDP (Browserless, Browserbase,
 *   Steel and friends), so agents can click, type, wait for a JS-heavy app and
 *   use a saved portal session.
 *
 * Nothing here is on by default except fetch. The other two appear only when
 * their credentials exist, so an agent never promises a tool it cannot use.
 */

const FETCH_TIMEOUT_MS = 12_000
const BROWSE_TIMEOUT_MS = 45_000
const MAX_TEXT = 12_000
const MAX_BYTES = 2_000_000
const UA =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36 PolemaBot/1.0'

export type ToolStatus = {
  search: boolean
  fetch: boolean
  browser: boolean
  searchProvider: string | null
}

export type SearchHit = { title: string; url: string; snippet: string }
export type PageResult = { url: string; title: string; text: string; links?: { href: string; text: string }[] }
export type BrowseAction = {
  do: 'click' | 'type' | 'press' | 'wait' | 'goto'
  selector?: string
  text?: string
  key?: string
  ms?: number
  url?: string
}

export function toolStatus(): ToolStatus {
  return {
    search: Boolean(searchProvider()),
    fetch: true,
    browser: Boolean(process.env.BROWSER_WS_ENDPOINT?.trim()),
    searchProvider: searchProvider(),
  }
}

/* ------------------------------- search ------------------------------- */

type Provider = 'Tavily' | 'Brave' | 'Serper'

function searchProvider(): Provider | null {
  if (process.env.TAVILY_API_KEY?.trim()) return 'Tavily'
  if (process.env.BRAVE_SEARCH_API_KEY?.trim()) return 'Brave'
  if (process.env.SERPER_API_KEY?.trim()) return 'Serper'
  return null
}

function cleanSnippet(value: string): string {
  return decodeEntities(
    String(value ?? '')
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' '),
  ).trim()
}

async function timedFetch(url: string, init: RequestInit, ms: number): Promise<Response> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), ms)
  try {
    return await fetch(url, { ...init, signal: controller.signal })
  } finally {
    clearTimeout(timer)
  }
}

export async function webSearch(
  query: string,
  limit = 5,
): Promise<{ provider: string; hits: SearchHit[] }> {
  const provider = searchProvider()
  if (!provider) {
    throw new Error('No search key is set. Add TAVILY_API_KEY, BRAVE_SEARCH_API_KEY or SERPER_API_KEY.')
  }
  const count = Math.max(1, Math.min(8, Math.round(limit) || 5))
  const q = query.trim().slice(0, 300)
  if (!q) throw new Error('The search was empty.')

  if (provider === 'Tavily') {
    const response = await timedFetch(
      'https://api.tavily.com/search',
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          api_key: process.env.TAVILY_API_KEY,
          query: q,
          max_results: count,
          search_depth: 'basic',
        }),
      },
      FETCH_TIMEOUT_MS,
    )
    if (!response.ok) throw new Error(`Tavily answered ${response.status}.`)
    const data = (await response.json()) as { results?: { title?: string; url?: string; content?: string }[] }
    return {
      provider,
      hits: (data.results ?? []).slice(0, count).map((hit) => ({
        title: cleanSnippet(hit.title ?? ''),
        url: String(hit.url ?? ''),
        snippet: cleanSnippet(hit.content ?? ''),
      })),
    }
  }

  if (provider === 'Brave') {
    const response = await timedFetch(
      `https://api.search.brave.com/res/v1/web/search?q=${encodeURIComponent(q)}&count=${count}`,
      {
        headers: {
          accept: 'application/json',
          'x-subscription-token': String(process.env.BRAVE_SEARCH_API_KEY),
        },
      },
      FETCH_TIMEOUT_MS,
    )
    if (!response.ok) throw new Error(`Brave answered ${response.status}.`)
    const data = (await response.json()) as {
      web?: { results?: { title?: string; url?: string; description?: string }[] }
    }
    return {
      provider,
      hits: (data.web?.results ?? []).slice(0, count).map((hit) => ({
        title: cleanSnippet(hit.title ?? ''),
        url: String(hit.url ?? ''),
        snippet: cleanSnippet(hit.description ?? ''),
      })),
    }
  }

  const response = await timedFetch(
    'https://google.serper.dev/search',
    {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'X-API-KEY': String(process.env.SERPER_API_KEY),
      },
      body: JSON.stringify({ q, num: count }),
    },
    FETCH_TIMEOUT_MS,
  )
  if (!response.ok) throw new Error(`Serper answered ${response.status}.`)
  const data = (await response.json()) as {
    organic?: { title?: string; link?: string; snippet?: string }[]
  }
  return {
    provider,
    hits: (data.organic ?? []).slice(0, count).map((hit) => ({
      title: cleanSnippet(hit.title ?? ''),
      url: String(hit.link ?? ''),
      snippet: cleanSnippet(hit.snippet ?? ''),
    })),
  }
}

/* -------------------------------- fetch ------------------------------- */

function decodeEntities(value: string): string {
  return value
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#0?39;|&apos;/gi, "'")
    .replace(/&#x([0-9a-f]+);/gi, (_, hex: string) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec: string) => String.fromCodePoint(Number(dec)))
}

/** Only public http(s) pages: no localhost, no private ranges, no metadata. */
function publicUrl(raw: string): URL {
  const url = new URL(String(raw ?? '').trim())
  if (!/^https?:$/.test(url.protocol)) throw new Error('Only http and https pages can be opened.')
  const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, '')
  if (
    host === 'localhost' ||
    host === '0.0.0.0' ||
    host === '::1' ||
    host.endsWith('.localhost') ||
    host.endsWith('.internal') ||
    host.endsWith('.local') ||
    /^127\./.test(host) ||
    /^10\./.test(host) ||
    /^192\.168\./.test(host) ||
    /^169\.254\./.test(host) ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(host)
  ) {
    throw new Error('That address is inside a private network, so the agents cannot open it.')
  }
  return url
}

function htmlToText(html: string): string {
  const without = html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<svg[\s\S]*?<\/svg>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ')
  const body = without.match(/<body[^>]*>([\s\S]*?)<\/body>/i)
  const source = body ? body[1] : without
  return decodeEntities(
    source
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/(p|div|section|article|h[1-6]|li|tr|td|th|blockquote|pre)>/gi, '\n')
      .replace(/<li[^>]*>/gi, '\n- ')
      .replace(/<h[1-6][^>]*>/gi, '\n')
      .replace(/<[^>]+>/g, ' '),
  )
    .replace(/[ \t\f\v]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
    .slice(0, MAX_TEXT)
}

/** The links on a page, absolute and safe. Used to find an about page. */
function extractLinks(html: string, base: URL): { href: string; text: string }[] {
  const links: { href: string; text: string }[] = []
  const pattern = /<a\s[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi
  let match: RegExpExecArray | null
  while ((match = pattern.exec(html)) && links.length < 60) {
    const raw = match[1].trim()
    if (!raw || raw.startsWith('#') || /^(mailto|tel|javascript):/i.test(raw)) continue
    let href: string
    try {
      href = publicUrl(new URL(decodeEntities(raw), base).toString()).toString()
    } catch {
      continue
    }
    const text = decodeEntities(match[2].replace(/<[^>]+>/g, ' '))
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 80)
    links.push({ href, text })
  }
  return links
}

async function readCapped(response: Response): Promise<string> {
  const reader = response.body?.getReader()
  if (!reader) return ''
  const chunks: Uint8Array[] = []
  let size = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    if (value) {
      size += value.byteLength
      chunks.push(value)
      if (size >= MAX_BYTES) break
    }
  }
  const merged = new Uint8Array(Math.min(size, MAX_BYTES))
  let at = 0
  for (const chunk of chunks) {
    const room = merged.length - at
    if (room <= 0) break
    merged.set(chunk.subarray(0, room), at)
    at += Math.min(chunk.byteLength, room)
  }
  return new TextDecoder('utf-8', { fatal: false }).decode(merged)
}

export async function fetchPage(raw: string): Promise<PageResult> {
  let url = publicUrl(raw)
  let response: Response | null = null

  for (let hop = 0; hop < 4; hop += 1) {
    const current = await timedFetch(
      url.toString(),
      {
        redirect: 'manual',
        headers: { 'user-agent': UA, accept: 'text/html,application/xhtml+xml,text/plain' },
      },
      FETCH_TIMEOUT_MS,
    )
    if ([301, 302, 303, 307, 308].includes(current.status)) {
      const location = current.headers.get('location')
      if (!location) throw new Error(`The page answered ${current.status} without a new address.`)
      url = publicUrl(new URL(location, url).toString())
      continue
    }
    response = current
    break
  }

  if (!response) throw new Error('The page redirected too many times.')
  if (!response.ok) throw new Error(`The page answered ${response.status}.`)
  const type = (response.headers.get('content-type') ?? '').toLowerCase()
  if (type && !/text\/html|text\/plain|application\/xhtml|application\/json/.test(type)) {
    throw new Error(`That link serves ${type.split(';')[0]}, which is not readable text.`)
  }

  const body = await readCapped(response)
  const titleTag = body.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? url.hostname
  const title = decodeEntities(titleTag).replace(/\s+/g, ' ').trim().slice(0, 160)
  const text = /text\/html|application\/xhtml/.test(type) || /<html/i.test(body)
    ? htmlToText(body)
    : body.trim().slice(0, MAX_TEXT)

  if (!text) throw new Error('That page had no readable text.')
  return { url: url.toString(), title, text, links: extractLinks(body, url) }
}

/* ------------------------------- browser ------------------------------ */

function storageState(): { cookies: any[]; origins: any[] } | undefined {
  const raw = process.env.BROWSER_STORAGE_STATE?.trim()
  if (!raw) return undefined
  try {
    const parsed = JSON.parse(raw) as { cookies?: unknown; origins?: unknown }
    if (Array.isArray(parsed.cookies) && Array.isArray(parsed.origins)) {
      return { cookies: parsed.cookies, origins: parsed.origins }
    }
    return undefined
  } catch {
    console.error('BROWSER_STORAGE_STATE is not valid JSON; continuing without a portal session.')
    return undefined
  }
}

export async function browsePage(input: {
  url: string
  actions?: BrowseAction[]
}): Promise<PageResult & { log: string[] }> {
  const endpoint = process.env.BROWSER_WS_ENDPOINT?.trim()
  if (!endpoint) {
    throw new Error(
      'No browser is connected. Set BROWSER_WS_ENDPOINT to a CDP WebSocket from Browserless, Browserbase, Steel or another provider.',
    )
  }
  publicUrl(input.url)

  const { chromium } = (await import('playwright-core')) as typeof import('playwright-core')
  const browser = await chromium.connectOverCDP(endpoint, { timeout: BROWSE_TIMEOUT_MS })
  const log: string[] = []
  const started = Date.now()
  const session = storageState()

  try {
    // Some providers hand back an existing context; use it before making one.
    let context = browser.contexts()[0]
    if (!context) {
      try {
        context = await browser.newContext({
          userAgent: UA,
          viewport: { width: 1280, height: 900 },
          ...(session ? { storageState: session } : {}),
        })
      } catch {
        context = browser.contexts()[0]
      }
    }
    if (!context) throw new Error('The browser did not open a session.')
    const page = await context.newPage()
    page.setDefaultTimeout(15_000)
    await page.goto(input.url, { waitUntil: 'domcontentloaded', timeout: 30_000 })
    log.push(`Opened ${page.url()}`)

    for (const action of (input.actions ?? []).slice(0, 12)) {
      if (Date.now() - started > BROWSE_TIMEOUT_MS - 3_000) {
        log.push('Stopped: the browser ran out of time.')
        break
      }
      try {
        if (action.do === 'click') {
          const target = action.selector
            ? page.locator(action.selector).first()
            : page.getByText(String(action.text ?? ''), { exact: false }).first()
          await target.click({ timeout: 15_000 })
          log.push(`Clicked ${action.selector ?? `"${action.text ?? ''}"`}`)
        } else if (action.do === 'type') {
          await page.locator(String(action.selector)).first().fill(String(action.text ?? ''))
          log.push(`Typed into ${action.selector}`)
        } else if (action.do === 'press') {
          await page.keyboard.press(String(action.key ?? 'Enter'))
          log.push(`Pressed ${action.key ?? 'Enter'}`)
        } else if (action.do === 'wait') {
          if (action.selector) {
            await page.locator(action.selector).first().waitFor({ timeout: 15_000 })
            log.push(`Waited for ${action.selector}`)
          } else {
            await page.waitForTimeout(Math.min(Math.max(200, Number(action.ms) || 1200), 8_000))
            log.push(`Waited ${Math.min(Math.max(200, Number(action.ms) || 1200), 8_000)} ms`)
          }
        } else if (action.do === 'goto') {
          await page.goto(String(action.url), { waitUntil: 'domcontentloaded', timeout: 30_000 })
          log.push(`Went to ${page.url()}`)
        }
      } catch (error) {
        log.push(`Step failed: ${error instanceof Error ? error.message.split('\n')[0] : 'unknown error'}`)
      }
    }

    try {
      await page.waitForLoadState('networkidle', { timeout: 6_000 })
    } catch {
      // A long-polling page never goes idle; the text below is still useful.
    }

    const text = await page.evaluate(() => {
      const main = document.querySelector('main, article, [role="main"]') as HTMLElement | null
      return ((main ?? document.body)?.innerText ?? '').replace(/\s+\n/g, '\n').trim()
    })
    const title = await page.title()
    log.push(`Read ${Math.min(text.length, MAX_TEXT)} characters`)

    return {
      url: page.url(),
      title: title.slice(0, 160),
      text: text.slice(0, MAX_TEXT),
      log,
    }
  } finally {
    await browser.close().catch(() => {})
  }
}

/* ----------------------------- tool layer ----------------------------- */

export type WebTool = {
  name: 'web_search' | 'fetch_page' | 'browse_page'
  description: string
  inputSchema: Record<string, unknown>
}

const ACTION_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  properties: {
    do: { type: 'string', enum: ['click', 'type', 'press', 'wait', 'goto'] },
    selector: { type: 'string', description: 'CSS selector for click or type.' },
    text: { type: 'string', description: 'Text to type, or visible text to click.' },
    key: { type: 'string', description: 'Key to press, for example Enter.' },
    ms: { type: 'number', description: 'Milliseconds to wait.' },
    url: { type: 'string', description: 'Address for a goto step.' },
  },
  required: ['do'],
}

export function webTools(): WebTool[] {
  const status = toolStatus()
  const tools: WebTool[] = [
    {
      name: 'fetch_page',
      description:
        'Open one public web page and return its readable text. Use it for a known URL: a pricing page, a competitor site, an article, a document.',
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        properties: { url: { type: 'string', description: 'Full http(s) address.' } },
        required: ['url'],
      },
    },
  ]

  if (status.search) {
    tools.unshift({
      name: 'web_search',
      description:
        'Search the live web and return titles, links and snippets. Use it for current facts, competitors, market data and news.',
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        properties: {
          query: { type: 'string', description: 'What to find.' },
          limit: { type: 'number', description: 'How many results, 1 to 8.' },
        },
        required: ['query'],
      },
    })
  }

  if (status.browser) {
    tools.push({
      name: 'browse_page',
      description:
        'Open a page in a real headless browser and click, type or wait, then return the visible text. Use it for JavaScript-heavy apps, dashboards and logged-in portals.',
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        properties: {
          url: { type: 'string', description: 'Full http(s) address to open.' },
          actions: { type: 'array', items: ACTION_SCHEMA, description: 'Steps to run after the page opens.' },
        },
        required: ['url'],
      },
    })
  }

  return tools
}

function number(value: unknown, fallback: number): number {
  const n = Number(value)
  return Number.isFinite(n) ? n : fallback
}

export async function runWebTool(name: string, args: Record<string, unknown>): Promise<string> {
  if (name === 'web_search') {
    const result = await webSearch(String(args.query ?? ''), number(args.limit, 5))
    if (!result.hits.length) return `No results from ${result.provider}.`
    return [
      `${result.provider} results:`,
      ...result.hits.map(
        (hit, index) => `${index + 1}. ${hit.title}\n${hit.url}\n${hit.snippet}`,
      ),
    ].join('\n\n')
  }

  if (name === 'fetch_page') {
    const page = await fetchPage(String(args.url ?? ''))
    return `${page.title}\n${page.url}\n\n${page.text}`
  }

  if (name === 'browse_page') {
    const actions = Array.isArray(args.actions) ? (args.actions as BrowseAction[]) : []
    const page = await browsePage({ url: String(args.url ?? ''), actions })
    return [
      `${page.title || 'Page'}\n${page.url}`,
      page.log.length ? `Steps:\n${page.log.join('\n')}` : '',
      page.text,
    ]
      .filter(Boolean)
      .join('\n\n')
  }

  throw new Error(`Unknown tool: ${name}`)
}
