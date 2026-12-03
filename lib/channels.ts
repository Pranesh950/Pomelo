export type Channel = {
  id: string
  name: string
  category: string
  fieldLabel: string
  placeholder: string
  unlocks: string[]
  note: string
}

export const CHANNELS: Channel[] = [
  {
    id: 'ga4',
    name: 'Google Analytics 4',
    category: 'Analytics',
    fieldLabel: 'Property ID',
    placeholder: '482910221',
    unlocks: ['analytics', 'cmo'],
    note: 'Channel-level sessions and conversions.',
  },
  {
    id: 'gsc',
    name: 'Search Console',
    category: 'Search',
    fieldLabel: 'Verified property',
    placeholder: 'example.com',
    unlocks: ['seo'],
    note: 'Queries, impressions and indexing status.',
  },
  {
    id: 'meta-ads',
    name: 'Meta Ads',
    category: 'Ads',
    fieldLabel: 'Ad account ID',
    placeholder: 'act_1029384756',
    unlocks: ['paid', 'copy'],
    note: 'Campaign spend, CPA and creative results.',
  },
  {
    id: 'google-ads',
    name: 'Google Ads',
    category: 'Ads',
    fieldLabel: 'Customer ID',
    placeholder: '123-456-7890',
    unlocks: ['paid', 'copy'],
    note: 'Search terms, quality score and cost per conversion.',
  },
  {
    id: 'mailchimp',
    name: 'Mailchimp',
    category: 'Email',
    fieldLabel: 'Audience name',
    placeholder: 'Main list',
    unlocks: ['email'],
    note: 'List size, open rate and flow revenue.',
  },
  {
    id: 'hubspot',
    name: 'HubSpot',
    category: 'CRM',
    fieldLabel: 'Portal ID',
    placeholder: '24681357',
    unlocks: ['cmo', 'email'],
    note: 'Deals, lifecycle stages and pipeline source.',
  },
  {
    id: 'linkedin',
    name: 'LinkedIn',
    category: 'Social',
    fieldLabel: 'Company page',
    placeholder: 'acme-inc',
    unlocks: ['social', 'copy'],
    note: 'Company page posts and follower growth.',
  },
  {
    id: 'x',
    name: 'X',
    category: 'Social',
    fieldLabel: 'Handle',
    placeholder: '@acme',
    unlocks: ['social'],
    note: 'Posts, replies and profile traffic.',
  },
  {
    id: 'shopify',
    name: 'Shopify',
    category: 'Commerce',
    fieldLabel: 'Store domain',
    placeholder: 'acme.myshopify.com',
    unlocks: ['analytics', 'paid'],
    note: 'Orders, AOV and discount-code attribution.',
  },
  {
    id: 'webflow',
    name: 'Webflow',
    category: 'Site',
    fieldLabel: 'Site name',
    placeholder: 'acme-marketing',
    unlocks: ['brand', 'copy'],
    note: 'Landing pages, forms and CMS collections.',
  },
  {
    id: 'notion',
    name: 'Notion',
    category: 'Docs',
    fieldLabel: 'Workspace',
    placeholder: 'Acme HQ',
    unlocks: ['cmo', 'content'],
    note: 'Briefs, research and the content backlog.',
  },
]

export const CHANNEL_MAP: Record<string, Channel> = Object.fromEntries(CHANNELS.map((c) => [c.id, c]))
