export type Front = 'strategy' | 'growth' | 'craft' | 'data'

export type Playbook = {
  id: string
  title: string
  summary: string
  needs?: string
}

export type Role = {
  slug: string
  title: string
  plate: string
  color: string
  tagline: string
  blurb: string
  front: Front
  focus: string[]
  playbooks: Playbook[]
}

export const ROLES: Role[] = [
  {
    slug: 'cmo',
    title: 'Chief Marketing Officer',
    plate: 'CMO',
    color: '#ffd98a',
    tagline: 'Runs the department',
    blurb:
      'Runs the department. Positioning, budget, channel picks and the order to do things in. Ask before you spend a dollar.',
    front: 'strategy',
    focus: ['Positioning', 'Budget & channel mix', '90-day planning', 'Metrics'],
    playbooks: [
      { id: 'gtm-90', title: '90-day go-to-market plan', summary: 'A week-by-week plan for your first quarter.' },
      { id: 'positioning-doc', title: 'Positioning one-pager', summary: 'Category, ICP, promise and proof on one page.' },
    ],
  },
  {
    slug: 'content',
    title: 'Content Strategist',
    plate: 'CONTENT',
    color: '#9fe0c4',
    tagline: 'Builds the content engine',
    blurb: 'Picks the topics worth owning, designs the pillar-and-cluster engine and keeps the calendar full.',
    front: 'growth',
    focus: ['Topic clusters', 'Editorial calendar', 'Briefs & repurposing', 'Distribution'],
    playbooks: [
      { id: 'content-engine', title: 'Content engine blueprint', summary: 'Pillars, clusters, cadence and distribution.' },
      { id: 'editorial-calendar', title: '4-week editorial calendar', summary: 'Twelve slots with formats and CTAs.' },
    ],
  },
  {
    slug: 'seo',
    title: 'SEO Lead',
    plate: 'SEO',
    color: '#a3cdf5',
    tagline: 'Wins the search results',
    blurb: 'Maps keywords to pages, fixes the technical floor and builds links that actually move rankings.',
    front: 'growth',
    focus: ['Keyword mapping', 'Technical SEO', 'Internal links', 'Digital PR'],
    playbooks: [
      { id: 'keyword-map', title: 'Keyword map', summary: 'Intent, page, primary keyword, notes.' },
      { id: 'technical-audit', title: 'Technical SEO audit', summary: 'A checklist you can actually finish.' },
    ],
  },
  {
    slug: 'paid',
    title: 'Paid Media Buyer',
    plate: 'PAID',
    color: '#f9b0c1',
    tagline: 'Buys attention profitably',
    blurb: 'Account structure, creative testing and CAC targets for Meta, Google and the rest.',
    front: 'growth',
    focus: ['Account structure', 'Creative testing', 'CAC & ROAS targets', 'Budget pacing'],
    playbooks: [
      { id: 'paid-plan', title: 'Paid acquisition plan', summary: 'Structure, budget, tests and targets.' },
      { id: 'creative-brief', title: 'Ad creative brief', summary: 'Five concepts with hooks and formats.' },
    ],
  },
  {
    slug: 'email',
    title: 'Email Marketer',
    plate: 'EMAIL',
    color: '#c9b4f0',
    tagline: 'Owns the inbox',
    blurb: 'Lifecycle flows, welcome sequences and the retention work that compounds while you sleep.',
    front: 'growth',
    focus: ['Lifecycle flows', 'Welcome & winback', 'Deliverability', 'Segmentation'],
    playbooks: [
      { id: 'welcome-flow', title: 'Welcome flow (5 emails)', summary: 'Day 0 to day 14, with jobs per email.' },
      { id: 'newsletter-spec', title: 'Newsletter spec', summary: 'Format, cadence, sections and metrics.' },
    ],
  },
  {
    slug: 'social',
    title: 'Social Manager',
    plate: 'SOCIAL',
    color: '#9fe0e0',
    tagline: 'Runs the public voice',
    blurb: 'LinkedIn, X and short video: hooks that stop the scroll and a cadence you can keep.',
    front: 'growth',
    focus: ['Platform picks', 'Hook writing', 'Post cadence', 'Community replies'],
    playbooks: [
      { id: 'social-cadence', title: 'Social cadence & hooks', summary: 'A two-week posting grid with hooks.' },
      { id: 'launch-thread', title: 'Launch post pack', summary: 'A launch thread plus three follow-ups.' },
    ],
  },
  {
    slug: 'brand',
    title: 'Brand Designer',
    plate: 'BRAND',
    color: '#ffc7a8',
    tagline: 'Makes it look expensive',
    blurb:       'Identity, palette, type and voice, so everything you ship looks like it came from one company.',
    front: 'craft',
    focus: ['Visual identity', 'Palette & type', 'Voice & tone', 'Design system'],
    playbooks: [
      { id: 'brand-basics', title: 'Brand basics', summary: 'Palette, type, logo rules and voice.' },
      { id: 'voice-guide', title: 'Voice & tone guide', summary: 'Say this, not that, with examples.' },
    ],
  },
  {
    slug: 'analytics',
    title: 'Analytics Lead',
    plate: 'DATA',
    color: '#cfe7a1',
    tagline: 'Tells you what worked',
    blurb: 'Instrumentation, attribution and a weekly report that fits on one screen.',
    front: 'data',
    focus: ['Event tracking', 'Attribution', 'Dashboards', 'Weekly reporting'],
    playbooks: [
      { id: 'measurement-plan', title: 'Measurement plan', summary: 'Events, KPIs, sources and owners.' },
      { id: 'weekly-report', title: 'Weekly marketing report', summary: 'One screen, six numbers, three notes.' },
    ],
  },
  {
    slug: 'video',
    title: 'Video Editor',
    plate: 'VIDEO',
    color: '#b7a5f0',
    tagline: 'Cuts the clip that sells',
    blurb:
      'Turns raw footage into a cut that holds attention: hook, rhythm, captions and the right aspect ratio for each feed. Works from the studio.',
    front: 'craft',
    focus: ['Hook & first frame', 'Cut rhythm', 'Captions & sound', 'Aspect ratios & exports'],
    playbooks: [
      { id: 'edit-plan', title: 'Edit plan for a raw clip', summary: 'Hook, cut list, captions and delivery specs.' },
      { id: 'cutdown-pack', title: 'Short-form cutdown pack', summary: 'One clip, four cuts, with the first three seconds written.' },
    ],
  },
  {
    slug: 'copy',
    title: 'Copywriter',
    plate: 'COPY',
    color: '#ffb0a0',
    tagline: 'Writes the words',
    blurb: 'Landing pages, ads and subject lines. Short sentences, concrete claims, no fluff.',
    front: 'craft',
    focus: ['Landing page copy', 'Ad & email copy', 'Headlines', 'CTAs'],
    playbooks: [
      { id: 'landing-copy', title: 'Landing page copy', summary: 'Hero, benefits, proof and CTA.' },
      { id: 'email-copy', title: 'Email + subject line pack', summary: 'One email, ten subject lines.' },
    ],
  },
]

export const ROLE_MAP: Record<string, Role> = Object.fromEntries(ROLES.map((r) => [r.slug, r]))

export function role(slug: string): Role | null {
  return ROLE_MAP[slug] ?? null
}

const FIRST_NAMES: Record<string, string[]> = {
  cmo: ['Mona', 'Ada', 'Vera', 'Rex'],
  content: ['Juno', 'Pia', 'Nell', 'Otis'],
  seo: ['Sable', 'Iris', 'Kip', 'Wren'],
  paid: ['Margot', 'Dash', 'Nadia', 'Bean'],
  email: ['Vince', 'Lottie', 'Sol', 'Marnie'],
  social: ['Kai', 'Romy', 'Taz', 'Indie'],
  brand: ['Bette', 'Cove', 'Otto', 'Lux'],
  analytics: ['Ada', 'Cris', 'Noor', 'Pax'],
  copy: ['Wes', 'Hazel', 'Bo', 'Cleo'],
  video: ['Nico', 'Rae', 'Jules', 'Mika'],
}

export function pickName(slug: string, taken: string[]): string {
  const pool = (FIRST_NAMES[slug] ?? ['Pixel']).filter((n) => !taken.includes(n))
  const options = pool.length ? pool : (FIRST_NAMES[slug] ?? ['Pixel'])
  return options[Math.floor(Math.random() * options.length)]
}

