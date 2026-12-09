/**
 * The company file every agent reads before it answers.
 *
 * Sign-up creates the office; onboarding then asks four short screens of facts.
 * Those facts ride along with every CMO turn, so the agent stops guessing what
 * the company sells, who buys it and what the quarter is for.
 */

export type OfficeProfile = {
  website: string
  sells: string
  audience: string
  pain: string
  stage: string
  goal: string
  channels: string
  budget: string
  traction: string
  voice: string
  competitors: string
}

export type OfficeProfileData = OfficeProfile & {
  complete: boolean
  updatedAt: string
}

export const EMPTY_PROFILE: OfficeProfile = {
  website: '',
  sells: '',
  audience: '',
  pain: '',
  stage: '',
  goal: '',
  channels: '',
  budget: '',
  traction: '',
  voice: '',
  competitors: '',
}

export const PROFILE_STAGES = ['Idea', 'Pre-launch', 'First customers', 'Growing', 'Established']

export const PROFILE_CHANNELS = [
  'Content / SEO',
  'Paid ads',
  'Email',
  'Social',
  'Outbound',
  'Partnerships',
  'Community',
]

const LIMITS: Record<keyof OfficeProfile, number> = {
  website: 120,
  sells: 400,
  audience: 300,
  pain: 300,
  stage: 40,
  goal: 300,
  channels: 220,
  budget: 120,
  traction: 300,
  voice: 200,
  competitors: 300,
}

/** One line per answer: no control characters, no pasted walls of text. */
function clean(value: unknown, limit: number): string {
  return String(value ?? '')
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, limit)
}

export function sanitiseProfile(input: unknown): OfficeProfile {
  const source = (input ?? {}) as Record<string, unknown>
  const out = { ...EMPTY_PROFILE }
  for (const key of Object.keys(EMPTY_PROFILE) as (keyof OfficeProfile)[]) {
    out[key] = clean(source[key], LIMITS[key])
  }
  return out
}

/** The four answers that make a brief worth sending. */
export function profileComplete(profile: OfficeProfile): boolean {
  return profile.sells.length > 2 && profile.audience.length > 2 && profile.goal.length > 2
}

export function profileFromRow(row: Record<string, any> | undefined): OfficeProfileData | null {
  if (!row) return null
  const profile = sanitiseProfile(row)
  return {
    ...profile,
    complete: Boolean(row.complete),
    updatedAt: row.updated_at ? new Date(String(row.updated_at)).toISOString() : new Date(0).toISOString(),
  }
}

const LABELS: Record<keyof OfficeProfile, string> = {
  website: 'Website',
  sells: 'What we sell',
  audience: 'Who buys',
  pain: 'Their pain and what they use today',
  stage: 'Stage',
  goal: 'Goal for the next 90 days',
  channels: 'Channels working now',
  budget: 'Monthly marketing budget',
  traction: 'Traction and proof',
  voice: 'Voice and style',
  competitors: 'Competitors',
}

export function profileLines(profile: OfficeProfile | null | undefined): string[] {
  if (!profile) return []
  const lines: string[] = []
  for (const key of Object.keys(LABELS) as (keyof OfficeProfile)[]) {
    const value = profile[key]
    if (value) lines.push(`${LABELS[key]}: ${value}`)
  }
  return lines
}
