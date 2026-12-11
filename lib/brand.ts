/**
 * Brand memory. One profile per owner, read by every CMO and specialist call,
 * so the whole office writes from the same brief instead of guessing.
 *
 * Pure rules live here, so the tests can prove them with no database.
 */

export type BrandProfile = {
  name: string
  /** What the company does, in one line. */
  does: string
  /** Audience or ideal customer. */
  audience: string
  /** Voice rules: a short list of do's and don'ts. */
  voice: string
  /** Offer or products. */
  offer: string
  /** Proof points: the numbers the brand can quote. */
  proof: string
  /** Words the brand never uses. */
  banned: string
  /** A sample of good writing. */
  sample: string
  /** One note per channel: "linkedin: 2 short paragraphs, no hashtags". */
  channelNotes: string
}

export const EMPTY_BRAND: BrandProfile = {
  name: '',
  does: '',
  audience: '',
  voice: '',
  offer: '',
  proof: '',
  banned: '',
  sample: '',
  channelNotes: '',
}

export type BrandVersion = {
  id: string
  savedAt: string
  snapshot: BrandProfile
}

/**
 * The brief of one brand. Every call carries the owner and the brand, so one
 * brand can never read or write another's brief, even for the same owner.
 */
export type BrandStore = {
  get(userId: string, brandId: string): Promise<BrandProfile | null>
  /** Write the brief and keep it as a version row. */
  save(userId: string, brandId: string, profile: BrandProfile, at: Date): Promise<BrandProfile>
  /** Saved briefs for this brand, newest first. */
  versions(userId: string, brandId: string): Promise<BrandVersion[]>
  getVersion(userId: string, brandId: string, id: string): Promise<BrandVersion | null>
}

export const BRAND_LIMITS: Record<keyof BrandProfile, number> = {
  name: 80,
  does: 200,
  audience: 300,
  voice: 600,
  offer: 400,
  proof: 600,
  banned: 240,
  sample: 1200,
  channelNotes: 400,
}

/** The style sample is cut to this many characters inside the prompt. */
export const SAMPLE_PROMPT_CHARS = 600

function clean(value: unknown, limit: number): string {
  return String(value ?? '')
    .replace(/\r\n?/g, '\n')
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, ' ')
    .replace(/[ \t]+\n/g, '\n')
    .trim()
    .slice(0, limit)
}

/** Trim every field and keep it inside its limit. Never throws. */
export function sanitiseBrand(input: Partial<Record<keyof BrandProfile, unknown>>): BrandProfile {
  const profile = { ...EMPTY_BRAND }
  for (const key of Object.keys(EMPTY_BRAND) as (keyof BrandProfile)[]) {
    profile[key] = clean(input[key], BRAND_LIMITS[key])
  }
  return profile
}

/**
 * Which fields a paste would cut. The panel shows one line under each of them,
 * so a long paste is never trimmed in silence.
 */
export function cutFields(input: Partial<Record<keyof BrandProfile, unknown>>): (keyof BrandProfile)[] {
  return (Object.keys(EMPTY_BRAND) as (keyof BrandProfile)[]).filter((key) => {
    const value = String(input[key] ?? '').replace(/\r\n?/g, '\n')
    return value.trim().length > BRAND_LIMITS[key]
  })
}

export function brandEmpty(profile: BrandProfile | null | undefined): boolean {
  if (!profile) return true
  return (Object.keys(EMPTY_BRAND) as (keyof BrandProfile)[]).every((key) => !profile[key].trim())
}

/** Name plus at least one fact. The panel uses this for the state line. */
export function brandComplete(profile: BrandProfile | null | undefined): boolean {
  if (!profile) return false
  return Boolean(profile.name.trim() && (profile.does.trim() || profile.audience.trim()))
}

/** A brief with a very short audience or voice still saves, but it says so. */
export function brandThin(profile: BrandProfile | null | undefined): boolean {
  if (!profile) return true
  return profile.audience.trim().length < 20 || profile.voice.trim().length < 20
}

function oneLine(value: string): string {
  return String(value ?? '')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .join('; ')
}

const FIELDS: { key: keyof BrandProfile; label: string }[] = [
  { key: 'does', label: 'What it does' },
  { key: 'audience', label: 'Audience' },
  { key: 'voice', label: 'Voice' },
  { key: 'offer', label: 'Offer' },
  { key: 'proof', label: 'Proof (the only numbers you may quote)' },
  { key: 'banned', label: 'Never use these words' },
]

const CHANNELS: Record<string, string> = {
  substack: 'Substack',
  linkedin: 'LinkedIn',
  x: 'X',
  email: 'Email',
}

/** A draft channel (`substack_note`) and a note channel (`substack`) agree. */
export function channelKey(value: string): string | null {
  const text = String(value ?? '').trim().toLowerCase()
  if (text === 'substack' || text === 'substack_note' || text === 'substack_post') return 'substack'
  if (text === 'linkedin' || text === 'x' || text === 'email') return text
  return null
}

/** The note for one channel, or null. Only the matching line is used. */
export function channelNote(
  profile: BrandProfile | null | undefined,
  channel: string,
): { channel: string; label: string; note: string } | null {
  const key = channelKey(channel)
  if (!profile || !key || !profile.channelNotes.trim()) return null

  for (const line of profile.channelNotes.split('\n')) {
    const split = line.indexOf(':')
    if (split < 0) continue
    if (channelKey(line.slice(0, split)) !== key) continue
    const note = line
      .slice(split + 1)
      .trim()
      .slice(0, 200)
    if (note) return { channel: key, label: CHANNELS[key] ?? key, note }
  }
  return null
}

/**
 * The block a draft keeps. It is the same text the agents read, minus the
 * rules, so a later edit of the profile does not rewrite history.
 */
export function brandBlock(profile: BrandProfile | null | undefined, channel?: string | null): string {
  if (brandEmpty(profile)) return ''
  const name = profile!.name.trim() || 'the brand'
  const lines = FIELDS.map(({ key, label }) => {
    const value = oneLine(profile![key])
    return value ? `- ${label}: ${value}` : ''
  }).filter(Boolean)

  const note = channel ? channelNote(profile, channel) : null
  if (note) lines.push(`- Channel note (${note.label}): ${note.note}`)

  return [`Brand brief: ${name}`, ...lines].join('\n')
}

/**
 * What every agent sees: the brief, a style sample and the rules it cannot
 * break. Empty when there is no profile, so a call without brand memory works
 * as it does today.
 */
export function brandPrompt(profile: BrandProfile | null | undefined, channel?: string | null): string {
  const block = brandBlock(profile, channel)
  if (!block) return ''

  const sample = profile!.sample.trim()
  const shortSample = sample.slice(0, SAMPLE_PROMPT_CHARS) + (sample.length > SAMPLE_PROMPT_CHARS ? '…' : '')
  const lines = [block]

  if (shortSample) {
    lines.push(`- Style sample: "${shortSample}"`)
  }

  lines.push(
    'Rules for this brand:',
    '- Never invent a number. Only use numbers that appear in the proof points.',
    '- If a number is needed and none is given, write "Open question:" and name the missing number.',
    '- Follow the voice rules. Never use a banned word.',
    '- Keep the audience in view: every claim must matter to them.',
  )

  if (shortSample) {
    lines.push('- The style sample shows rhythm and length. Copy that, never its topic.')
  }

  return lines.join('\n')
}

/** The line under a draft. */
export function brandCredit(name: string | null | undefined): string {
  const clean = String(name ?? '').trim()
  return clean ? `Written with ${clean}'s brief` : ''
}

/**
 * Fill the form with an imported brief. A failed import returns the form it was
 * given, by reference, so the owner's typing cannot be lost.
 */
export function mergeImportedBrief(
  form: BrandProfile,
  draft: Partial<Record<keyof BrandProfile, unknown>> | null | undefined,
): BrandProfile {
  if (!draft) return form

  const next = { ...form }
  for (const key of Object.keys(EMPTY_BRAND) as (keyof BrandProfile)[]) {
    const value = clean(draft[key], BRAND_LIMITS[key])
    if (value) next[key] = value
  }
  return next
}

/** Save one brand's brief, after the fields are cleaned. */
export function saveBrand(
  store: BrandStore,
  userId: string,
  brandId: string,
  input: Partial<Record<keyof BrandProfile, unknown>>,
  at = new Date(),
): Promise<BrandProfile> {
  return store.save(userId, brandId, sanitiseBrand(input), at)
}

/** An old brief comes back as a new save, so history keeps every step. */
export async function restoreBrand(
  store: BrandStore,
  userId: string,
  brandId: string,
  versionId: string,
  at = new Date(),
): Promise<BrandProfile | null> {
  const version = await store.getVersion(userId, brandId, versionId)
  if (!version) return null
  return store.save(userId, brandId, sanitiseBrand(version.snapshot), at)
}
