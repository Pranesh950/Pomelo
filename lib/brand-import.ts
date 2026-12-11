import { aiBrandBrief } from './ai'
import { fetchPage, type PageResult } from './web'

/**
 * Read a website and write a first draft brief. Nothing is saved here: the
 * panel fills the form and the owner decides.
 */

export const IMPORT_MAX_CHARS = 8_000
export const IMPORT_MAX_PAGES = 3
export const IMPORT_TIMEOUT_MS = 10_000

/** A page that looks like the "about" page of the site. */
const ABOUT_RE = /\b(about|company|story|who-we-are|our-story|mission|team)\b/i

function describe(error: unknown): string {
  return error instanceof Error ? error.message : 'The site could not be read.'
}

/** Stop waiting after 10 seconds, whatever the fetch is doing. */
async function timed<T>(work: Promise<T>, message: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined
  const timeout = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => reject(new Error(message)), IMPORT_TIMEOUT_MS)
  })
  try {
    return await Promise.race([work, timeout])
  } finally {
    if (timer) clearTimeout(timer)
  }
}

/**
 * Read the home page and one linked about page, then ask the model for a brief.
 * Throws a plain error for a bad URL, a timeout, an empty page or a model that
 * did not answer.
 */
export async function importBrandFromSite(raw: string): Promise<Record<string, unknown>> {
  const url = String(raw ?? '').trim()
  if (!url) throw new Error('Add a website first.')

  const home: PageResult = await timed(fetchPage(url), 'The site did not answer within 10 seconds.').catch((error) => {
    throw new Error(describe(error))
  })

  const pages: PageResult[] = [home]
  const link = (home.links ?? []).find((item) => ABOUT_RE.test(`${item.href} ${item.text}`) && item.href !== home.url)

  if (link && pages.length < IMPORT_MAX_PAGES) {
    try {
      const about = await timed(fetchPage(link.href), 'The about page did not answer within 10 seconds.')
      pages.push(about)
    } catch {
      // The home page alone is enough. A missing about page is not an error.
    }
  }

  const source = pages
    .map((page) => `${page.title}\n${page.text}`)
    .join('\n\n')
    .slice(0, IMPORT_MAX_CHARS)

  if (source.replace(/\s+/g, '').length < 200) {
    throw new Error('That page had almost no readable text. Try the main page of the site.')
  }

  const draft = await aiBrandBrief({ company: home.title, source }).catch((error) => {
    throw new Error(describe(error))
  })
  if (!draft) {
    throw new Error('The page was read, but the model did not return a brief. Type it by hand.')
  }
  return draft
}
