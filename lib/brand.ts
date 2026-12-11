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
}

export type BrandStore = {
  get(userId: string): Promise<BrandProfile | null>
  save(userId: string, profile: BrandProfile, at: Date): Promise<BrandProfile>
}

const LIMITS: Record<keyof BrandProfile, number> = {
  name: 80,
  does: 200,
  audience: 300,
  voice: 600,
  offer: 400,
  proof: 600,
  banned: 240,
  sample: 1200,
}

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
    profile[key] = clean(input[key], LIMITS[key])
  }
  return profile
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

/**
 * The block a draft keeps. It is the same text the agents read, minus the
 * rules, so a later edit of the profile does not rewrite history.
 */
export function brandBlock(profile: BrandProfile | null | undefined): string {
  if (brandEmpty(profile)) return ''
  const name = profile!.name.trim() || 'the brand'
  const lines = FIELDS.map(({ key, label }) => {
    const value = oneLine(profile![key])
    return value ? `- ${label}: ${value}` : ''
  }).filter(Boolean)
  return [`Brand brief: ${name}`, ...lines].join('\n')
}

/**
 * What every agent sees: the brief plus two rules it cannot break. Empty when
 * there is no profile, so a call without brand memory works as it does today.
 */
export function brandPrompt(profile: BrandProfile | null | undefined): string {
  const block = brandBlock(profile)
  if (!block) return ''
  return [
    block,
    'Rules for this brand:',
    '- Never invent a number. Only use numbers that appear in the proof points.',
    '- If a number is needed and none is given, write "Open question:" and name the missing number.',
    '- Follow the voice rules. Never use a banned word.',
    '- Keep the audience in view: every claim must matter to them.',
  ].join('\n')
}

/** The line under a draft. */
export function brandCredit(name: string | null | undefined): string {
  const clean = String(name ?? '').trim()
  return clean ? `Written with ${clean}'s brief` : ''
}

/** Save through the store, after the fields are cleaned. */
export function saveBrand(
  store: BrandStore,
  userId: string,
  input: Partial<Record<keyof BrandProfile, unknown>>,
  at = new Date(),
): Promise<BrandProfile> {
  return store.save(userId, sanitiseBrand(input), at)
}
