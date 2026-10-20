import fs from 'fs';
import path from 'path';
import matter from 'gray-matter';
import { marked } from 'marked';
import { buildLinkSets, buildCategoryMap, resolveSimilarIds, SIMILAR_COUNT, CATEGORY_KEYWORDS, isPublicStartup } from './links.mjs';

const DIST = path.join(process.cwd(), 'dist');
const STARTUPS_JSON = path.join(process.cwd(), 'startups.json');
const CONTENT_DIR = path.join(process.cwd(), 'content', 'posts');
const SERVICE_ACCOUNT_PATH = path.join(process.cwd(), 'firebase-service-account.json');
const SITE_URL = process.env.SITE_URL || 'https://startupwiki.tech';

function escapeHtml(str) {
  if (str === undefined || str === null) return '';
  // Data (e.g. foundedYear, employeeCount, fundingTotal) can arrive as numbers —
  // coerce before escaping so the prerender never crashes on non-string input.
  str = String(str);
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

// Fetch startups from Firestore (only if service account file exists —
// Vercel build machines don't have GCP credentials, so this only runs locally)
async function fetchStartupsFromFirestore() {
  if (!fs.existsSync(SERVICE_ACCOUNT_PATH)) {
    console.log('[Prerender] No service account file — skipping Firestore, using local JSON only.');
    return [];
  }
  try {
    const admin = await import('firebase-admin');
    if (admin.getApps().length === 0) {
      const sa = JSON.parse(fs.readFileSync(SERVICE_ACCOUNT_PATH, 'utf-8'));
      admin.initializeApp({ credential: admin.cert(sa) });
      console.log('[Prerender] Firebase initialized with service account.');
    }
    const { getFirestore } = await import('firebase-admin/firestore');
    const db = getFirestore();
    db.settings({ ignoreUndefinedProperties: true });
    const snapshot = await db.collection('startups').get();
    const list = [];
    snapshot.forEach((doc) => list.push({ id: doc.id, ...doc.data() }));
    console.log(`[Prerender] Fetched ${list.length} startups from Firestore.`);
    return list;
  } catch (e) {
    console.warn('[Prerender] Firestore unavailable, falling back to local JSON:', e.message);
    return [];
  }
}

// Load and merge startups from Firestore + local JSON (deduplicate by id, prefer Firestore)
const firestoreStartups = await fetchStartupsFromFirestore();
const localStartups = (() => {
  try {
    if (fs.existsSync(STARTUPS_JSON)) {
      return JSON.parse(fs.readFileSync(STARTUPS_JSON, 'utf-8'));
    }
  } catch (e) {
    console.warn('[Prerender] Failed to read startups.json:', e.message);
  }
  return [];
})();

// Merge: Firestore first, then local entries not already present
const seenIds = new Set(firestoreStartups.map(s => s.id));
const additionalLocal = localStartups.filter(s => s.id && !seenIds.has(s.id));
const startups = [...firestoreStartups, ...additionalLocal]
  .filter(s => s.visibility !== 'admin_only')
  .filter(s => {
    const n = (s.name || '').toLowerCase();
    const i = (s.id || '').toLowerCase();
    // cognition re-instated as public in Sept 2026; match blocked names exactly
    // so legitimate companies like Stripe are not hidden.
    const isStrip = n === 'strip' || i === 'strip' || n.includes('stripchat') || i.includes('stripchat');
    return !isStrip;
  });

console.log(`[Prerender] Total startups: ${startups.length} (${firestoreStartups.length} from Firestore, ${additionalLocal.length} from local JSON)`);

if (!Array.isArray(startups) || startups.length === 0) {
  console.error('No startups found (neither Firestore nor local JSON).');
  process.exit(1);
}

// Category configuration (must match src/App.tsx)
const RECOGNIZED_CATEGORIES = [
  "AI & Machine Learning",
  "Cloud & Infrastructure",
  "Developer Tools",
  "Biotech & Life Sciences",
  "Aerospace & Defense",
  "Robotics & Automation",
  "FinTech",
  "Cybersecurity",
  "HR & Productivity",
  "Creative & Design Tools",
  "CleanTech & Climate",
  "Quantum Computing",
];

const CATEGORY_SLUGS = {
  "AI & Machine Learning": "ai-machine-learning",
  "Cloud & Infrastructure": "cloud-infrastructure",
  "Developer Tools": "developer-tools",
  "Biotech & Life Sciences": "biotech-life-sciences",
  "Aerospace & Defense": "aerospace-defense",
  "Robotics & Automation": "robotics-automation",
  "FinTech": "fintech",
  "Cybersecurity": "cybersecurity",
  "HR & Productivity": "hr-productivity",
  "Creative & Design Tools": "creative-design-tools",
  "CleanTech & Climate": "cleantech-climate",
  "Quantum Computing": "quantum-computing",
};

// Build the link graph once: validated + backfilled similar links per startup
// and a startupId -> category slug map. Used to guarantee (a) no similar link
// points at a missing page and (b) no startup page is an orphan.
const categoryMap = buildCategoryMap(startups, RECOGNIZED_CATEGORIES, CATEGORY_SLUGS);
const linkSets = buildLinkSets(startups, null, categoryMap);
{
  const noCat = startups.filter(s => s.id && !categoryMap.get(s.id)).length;
  if (noCat > 0) console.warn(`[Prerender] WARNING: ${noCat} startups map to no category page — see /startups hub fallback.`);
}

const CATEGORY_CONTENT = {
  "AI & Machine Learning": {
    intro: "Explore AI and Machine Learning startups — companies building foundation models, LLMs, computer vision systems, vector databases, inference infrastructure, and vertical AI applications.",
    description: "Browse our directory of AI & Machine Learning startups with AI-researched profiles, funding data, financial metrics, competitive analysis, and more.",
  },
  "Cloud & Infrastructure": {
    intro: "Browse cloud computing and infrastructure startups — companies building cloud platforms, DevOps tools, database systems, networking solutions, and edge computing infrastructure.",
    description: "Browse our directory of Cloud & Infrastructure startups with AI-researched profiles, funding data, financial metrics, competitive analysis, and more.",
  },
  "Developer Tools": {
    intro: "Discover developer tools and DevTools startups — companies building IDEs, code editors, API platforms, testing frameworks, monitoring tools, and productivity software for engineers.",
    description: "Browse our directory of Developer Tools startups with AI-researched profiles, funding data, financial metrics, competitive analysis, and more.",
  },
  "Biotech & Life Sciences": {
    intro: "Explore biotech and life sciences startups — companies advancing drug discovery, genomics, synthetic biology, medical devices, diagnostics, consumer health wearables, and therapeutic platforms.",
    description: "Browse our directory of Biotech & Life Sciences startups with AI-researched profiles, funding data, financial metrics, competitive analysis, and more.",
  },
  "Aerospace & Defense": {
    intro: "Discover aerospace and defense startups — companies building satellites, launch vehicles, space infrastructure, defense technology, drone systems, and advanced aviation.",
    description: "Browse our directory of Aerospace & Defense startups with AI-researched profiles, funding data, financial metrics, competitive analysis, and more.",
  },
  "Robotics & Automation": {
    intro: "Browse robotics and automation startups — companies developing industrial robots, collaborative robots, autonomous mobile robots, RPA, and intelligent automation platforms.",
    description: "Browse our directory of Robotics & Automation startups with AI-researched profiles, funding data, financial metrics, competitive analysis, and more.",
  },
  "FinTech": {
    intro: "Explore FinTech startups — companies revolutionizing payments, banking, lending, insurance, wealth management, capital markets, and blockchain-based financial services.",
    description: "Browse our directory of FinTech startups with AI-researched profiles, funding data, financial metrics, competitive analysis, and more.",
  },
  "Cybersecurity": {
    intro: "Discover cybersecurity startups — companies building solutions for network security, endpoint protection, cloud security, identity management, threat intelligence, and zero trust.",
    description: "Browse our directory of Cybersecurity startups with AI-researched profiles, funding data, financial metrics, competitive analysis, and more.",
  },
  "HR & Productivity": {
    intro: "Browse HR and productivity startups — companies building workforce management platforms, collaboration tools, employee engagement solutions, and talent acquisition software.",
    description: "Browse our directory of HR & Productivity startups with AI-researched profiles, funding data, financial metrics, competitive analysis, and more.",
  },
  "Creative & Design Tools": {
    intro: "Discover creative and design tool startups — companies building graphic design platforms, video editing software, 3D modeling tools, and AI-powered creative tools.",
    description: "Browse our directory of Creative & Design Tools startups with AI-researched profiles, funding data, financial metrics, competitive analysis, and more.",
  },
  "CleanTech & Climate": {
    intro: "Explore CleanTech and climate tech startups — companies advancing renewable energy, carbon capture, electric vehicles, battery storage, sustainable materials, and climate analytics.",
    description: "Browse our directory of CleanTech & Climate startups with AI-researched profiles, funding data, financial metrics, competitive analysis, and more.",
  },
  "Quantum Computing": {
    intro: "Discover quantum computing startups — companies building quantum processors, quantum annealers, error correction technology, quantum software platforms, and quantum-as-a-service solutions.",
    description: "Browse our directory of Quantum Computing startups with AI-researched profiles, funding data, financial metrics, competitive analysis, and more.",
  },
};

// Read the built index.html template
const templatePath = path.join(DIST, 'index.html');
if (!fs.existsSync(templatePath)) {
  console.error('Built index.html not found at', templatePath);
  console.error('Run "vite build" first');
  process.exit(1);
}

const template = fs.readFileSync(templatePath, 'utf-8');

// Helper to fix head: strip old meta/title/canonical, then inject new tags right after <head>
function rebuildHead(html, newMeta) {
  let h = html.replace(/<title>.*?<\/title>/g, '');
  h = h.replace(/<meta\s[^>]*>/g, '');
  h = h.replace(/<link\s[^>]*rel="canonical"[^>]*>/g, '');
  // Clean up blank lines left by removals in the head section
  h = h.replace(/<head>([\s\S]*?)<\/head>/, (match, inner) => {
    const cleaned = inner.replace(/\n\s*\n\s*\n+/g, '\n');
    return '<head>' + cleaned + '</head>';
  });
  // Inject new meta right after <head> so title comes before scripts
  h = h.replace('<head>', '<head>\n' + newMeta);
  return h;
}

// --- Server-rendered copy + Markdown twins -----------------------------------
// The copy of every page is emitted twice at build time:
//   * as real HTML inside <div id="root"> — the text to quote is then already
//     in the first response, so a fetch without a JavaScript engine sees the
//     copy rather than an empty container (the React app replaces #root on
//     hydration);
//   * as a Markdown twin at the same path with a `.md` suffix, holding the
//     headings and the body copy and none of the navigation or the footer.
// A content block is {h1|h2|h3, text}, {p, text} or {ul, [{label, text, href?}]};
// renderBlocksHtml/renderBlocksMd keep the two representations in sync.
function renderBlocksHtml(blocks) {
  return blocks.map((b) => {
    if (b.h1) return `      <h1>${escapeHtml(b.h1)}</h1>`;
    if (b.h2) return `      <h2>${escapeHtml(b.h2)}</h2>`;
    if (b.h3) return `      <h3>${escapeHtml(b.h3)}</h3>`;
    if (b.p) return `      <p>${escapeHtml(b.p).replace(/\n\n/g, '</p>\n      <p>')}</p>`;
    if (b.ul) {
      return `      <ul>\n${b.ul.map((it) => {
        const label = it.href
          ? `<a href="${escapeHtml(it.href)}">${escapeHtml(it.label)}</a>`
          : `<strong>${escapeHtml(it.label)}</strong>`;
        return `        <li>${label}${it.text ? ' — ' + escapeHtml(it.text) : ''}</li>`;
      }).join('\n')}\n      </ul>`;
    }
    return '';
  }).filter(Boolean).join('\n');
}

function renderBlocksMd(blocks) {
  return blocks.map((b) => {
    if (b.h1) return `# ${b.h1}`;
    if (b.h2) return `## ${b.h2}`;
    if (b.h3) return `### ${b.h3}`;
    if (b.p) return b.p;
    if (b.ul) {
      return b.ul.map((it) => {
        const label = it.href ? `[${it.label}](${it.href})` : `**${it.label}**`;
        return `- ${label}${it.text ? ` — ${it.text}` : ''}`;
      }).join('\n');
    }
    return '';
  }).filter(Boolean).join('\n\n');
}

// Replace the SSR marker region of a page template with this page's copy.
function injectSsr(html, innerHtml) {
  const block = `      <div id="ssr-content">\n${innerHtml}\n      </div>`;
  return html.replace(/<!-- SSR:START -->[\s\S]*?<!-- SSR:END -->/, `<!-- SSR:START -->\n${block}\n      <!-- SSR:END -->`);
}

// Write the Markdown twin beside a page: '/' -> dist/.md and dist/index.md,
// '/about' -> dist/about.md, '/startup/<id>' -> dist/startup/<id>.md, …
function writeTwin(route, markdown) {
  const body = markdown.endsWith('\n') ? markdown : markdown + '\n';
  const targets = route === '/' ? ['.md', 'index.md'] : [route.replace(/^\//, '') + '.md'];
  for (const t of targets) {
    const full = path.join(DIST, t);
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, body);
  }
}

// Unescape the HTML entities escapeHtml produced (single pass, no double-unescape).
function unescapeHtml(s) {
  const entities = { amp: '&', lt: '<', gt: '>', quot: '"', '#039': "'" };
  return s.replace(/&(amp|lt|gt|quot|#039);/g, (m, k) => entities[k]);
}

// Convert one of the simple copy fragments built below (h1/h2/h3/p/ul/li/strong)
// into Markdown. The Markdown twin keeps the headings and the body copy of the
// fragment; the navigation and the footer are never part of the fragment.
function htmlFragmentToMarkdown(fragment) {
  return fragment
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .map((line) => {
      const out = line
        .replace(/<h1>(.*?)<\/h1>/, '# $1')
        .replace(/<h2>(.*?)<\/h2>/, '## $1')
        .replace(/<h3>(.*?)<\/h3>/, '### $1')
        .replace(/<\/?ul>/g, '')
        .replace(/<br><small>(.*?)<\/small>/, ' — $1')
        .replace(/<li><strong>(.*?):<\/strong>(.*?)<\/li>/, '- **$1:**$2')
        .replace(/<li><strong>(.*?)<\/strong>(.*?)<\/li>/, '- **$1**$2')
        .replace(/<li>(.*?)<\/li>/, '- $1')
        .replace(/<p><strong>(.*?)<\/strong><\/p>/, '**$1**')
        .replace(/<p>(.*?)<\/p>/, '$1')
        .replace(/<[^>]+>/g, '');
      return unescapeHtml(out);
    })
    .filter(Boolean)
    .join('\n\n');
}

let sitemapEntries = [];

// ---------------------------------------------------------------------------
// Patch the built homepage (dist/index.html) to inject the featured profile
// block from src/home-featured.json (ordered by Search Console impressions).
// This gives every listed page a static <a href> one click from "/" — the
// strongest internal signal for discovery / indexation — without depending
// on client-side carousels.
// ---------------------------------------------------------------------------
{
  const FEATURED_JSON = path.join(process.cwd(), 'src', 'home-featured.json');
  const featuredIds = fs.existsSync(FEATURED_JSON)
    ? JSON.parse(fs.readFileSync(FEATURED_JSON, 'utf-8'))
    : [];
  const byId = new Map(startups.filter(s => s.id).map(s => [s.id, s]));
  const featuredSorted = featuredIds
    .map((id) => byId.get(id))
    .filter((s) => s && isPublicStartup(s));
  if (featuredSorted.length > 0) {
    const featuredLinks = featuredSorted
      .map(s => `<a href="/startup/${encodeURIComponent(s.id)}">${escapeHtml(s.name || s.id)}</a>`)
      .join(', ');
    const featuredBlock = `<p><strong>Featured startup profiles:</strong> ${featuredLinks} — <a href="/startups">view all startups →</a></p>`;
    // The homepage template's noscript already contains a "Browse <a href=\"/startups\">all startups"
    // line — insert the fresh list immediately before it so both survive refreshes
    // and the list is automatically rebuilt on every `npm run build`.
    let homepage = fs.readFileSync(path.join(DIST, 'index.html'), 'utf-8');
    // Remove any stale featured/"Recently added" block produced by a previous build
    homepage = homepage.replace(/\s*<p><strong>(?:Featured startup profiles|Recently added):<\/strong>[\s\S]*?— <a href="\/startups">view all startups[\s\S]*?<\/p>/, '');
    homepage = homepage.replace(
      '<p>Browse <a href="/startups">all startups A-Z</a>',
      `${featuredBlock}\n      <p>Browse <a href="/startups">all startups A-Z</a>`
    );
    fs.writeFileSync(path.join(DIST, 'index.html'), homepage);
    console.log(`✓ Patched homepage with ${featuredSorted.length} featured profile links (1 click from /)`);
  }
}

// ---------------------------------------------------------------------------
// Homepage structured data: the Organization block (who the site is) and a
// FAQPage block (the questions the homepage answers). Both have to be in the
// served HTML — an assistant fetching "/" receives no JavaScript, so anything
// the SPA injects at runtime is invisible to it.
//
// Both blocks come from files the app itself reads — src/home-faq.json for the
// questions and src/home-schema.json for the Organization — so what an assistant
// reads here cannot drift from what the page renders and injects on hydration.
// ---------------------------------------------------------------------------
{
  const homepagePath = path.join(DIST, 'index.html');
  const HOME_FAQ = JSON.parse(fs.readFileSync(path.join(process.cwd(), 'src', 'home-faq.json'), 'utf-8'));
  const HOME_ORGANIZATION = JSON.parse(fs.readFileSync(path.join(process.cwd(), 'src', 'home-schema.json'), 'utf-8'));

  const organization = {
    '@context': 'https://schema.org',
    ...HOME_ORGANIZATION,
  };

  const faqPage = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: HOME_FAQ.map(item => ({
      '@type': 'Question',
      name: item.q,
      acceptedAnswer: { '@type': 'Answer', text: item.a },
    })),
  };

  let homepage = fs.readFileSync(homepagePath, 'utf-8');

  const ldBlocks = [
    `    <script type="application/ld+json">\n${JSON.stringify(organization, null, 2)}\n    </script>`,
    `    <script type="application/ld+json">\n${JSON.stringify(faqPage, null, 2)}\n    </script>`,
  ].join('\n');
  homepage = homepage.replace('</head>', `${ldBlocks}\n  </head>`);

  // Same questions and answers as plain HTML inside the server-rendered copy
  // (the SSR block in index.html), so the first response already carries them
  // and the schema describes content that is genuinely on the page.
  const faqSsr = [
    '    <h2>Frequently asked questions</h2>',
    ...HOME_FAQ.map(item => `    <h3>${escapeHtml(item.q)}</h3>\n    <p>${escapeHtml(item.a)}</p>`),
  ].join('\n');
  homepage = homepage.replace(
    '      </div>\n      <!-- SSR:END -->',
    `${faqSsr}\n      </div>\n      <!-- SSR:END -->`
  );

  fs.writeFileSync(homepagePath, homepage);
  console.log(`✓ Injected homepage Organization + FAQPage schema (${HOME_FAQ.length} questions)`);
}

// ---------------------------------------------------------------------------
// Homepage Markdown twin: at /.md and /index.md — the headings and the body
// copy of the homepage and none of the navigation or the footer.
// ---------------------------------------------------------------------------
{
  const HOME_FAQ = JSON.parse(fs.readFileSync(path.join(process.cwd(), 'src', 'home-faq.json'), 'utf-8'));
  const RECENT_COUNT = 24;
  const recentSorted = [...startups]
    .filter(s => s.id && isPublicStartup(s))
    .sort((a, b) => new Date(b.lastUpdated).getTime() - new Date(a.lastUpdated).getTime())
    .slice(0, RECENT_COUNT);

  const homeBlocks = [
    { h1: 'Startup Wiki - AI-Powered Startup Research Directory' },
    { p: 'Startup Wiki is a community-driven AI-powered research directory of global startup ventures. Explore in-depth profiles of AI, Biotech, CleanTech, FinTech, Cybersecurity, and other deep-tech startups with funding data, financial metrics, competitive analysis, and team insights.' },
    { h2: 'Categories' },
    { ul: RECOGNIZED_CATEGORIES.map(cat => ({ label: cat, href: `${SITE_URL}/category/${CATEGORY_SLUGS[cat]}` })) },
    ...(recentSorted.length > 0
      ? [{ h2: 'Recently added' }, { ul: recentSorted.map(s => ({
          label: s.name || s.id,
          text: (s.tagline || '').substring(0, 100),
          href: `${SITE_URL}/startup/${encodeURIComponent(s.id)}`,
        })) }]
      : []),
    { h2: 'Frequently asked questions' },
    ...HOME_FAQ.flatMap(item => [{ h3: item.q }, { p: item.a }]),
  ];
  writeTwin('/', renderBlocksMd(homeBlocks));
  console.log(`✓ Markdown twin: /.md and /index.md (${HOME_FAQ.length} FAQ questions)`);
}

// Prerender the /about page
const aboutDir = path.join(DIST, 'about');
fs.mkdirSync(aboutDir, { recursive: true });
const aboutMeta = `
    <title>About - StartupWiki | AI Startup Research Directory</title>
    <meta name="description" content="StartupWiki is a community-driven AI-powered research directory of global startup ventures. Learn about our mission, how it works, and the technology behind it." />
    <link rel="canonical" href="${SITE_URL}/about" />
    <meta property="og:type" content="website" />
    <meta property="og:url" content="${SITE_URL}/about" />
    <meta property="og:title" content="About - StartupWiki" />
    <meta property="og:description" content="StartupWiki is a community-driven AI-powered research directory of global startup ventures." />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="About - StartupWiki" />
    <meta name="twitter:description" content="Learn about the StartupWiki project." />
    <meta name="robots" content="index, follow" />
`.trim();
// Body copy mirrored from the About view in src/App.tsx — same sentences the
// SPA renders, so the first response and the page agree on every quote.
const ABOUT_BLOCKS = [
  { h1: 'About StartupWiki' },
  { h2: 'What is StartupWiki?' },
  { p: "StartupWiki is a community-driven research directory of global startup ventures. It's a living encyclopedia that uses a multi-agent AI system to research, verify, and compile detailed profiles of private companies — from early-stage startups to growth-stage scale-ups." },
  { p: 'Unlike traditional databases that rely on manual curation or paid API feeds, StartupWiki combines crowdsourced suggestions with automated AI-powered research to create comprehensive, fact-checked profiles that include financial analysis, competitive positioning, SWOT analysis, and editorial spotlights.' },
  { h2: 'Use Cases' },
  { h3: 'Investor Research' },
  { p: 'Quickly evaluate startups with AI-generated financial models, unit economics, VC bull/bear debates, and market size analysis — all grounded in real web search data.' },
  { h3: 'Competitive Intelligence' },
  { p: 'Discover emerging companies across categories like AI, Biotech, CleanTech, FinTech, and more. Each profile includes competitor mappings and differentiation analysis.' },
  { h3: 'Market Mapping' },
  { p: 'Browse the directory by category to understand which sectors are active, which startups are hiring, and where venture capital is flowing.' },
  { h3: 'Community Knowledge' },
  { p: 'Anyone can suggest a startup for profiling. Submissions enter a review queue, are approved by editors, and are automatically researched and compiled into the directory.' },
  { h2: 'How It Works' },
  { h3: '1. Suggest a Startup' },
  { p: 'Submit the name, industry, and optional pitch for any private startup. Your suggestion enters a moderation queue for editorial review.' },
  { h3: '2. Editorial Approval' },
  { p: 'Editors review the suggestion to ensure it meets the directory guidelines (private companies only, meaningful information provided).' },
  { h3: '3. Multi-Agent Research' },
  { p: 'Once approved, an autonomous AI pipeline fires off — SEC pre-clearance, deep web research, financial sandboxing, VC debate simulations, and editorial synthesis — all visible in real-time via live streaming.' },
  { h3: '4. Profile Published' },
  { p: 'The completed profile — featuring financial metrics, SWOT, competitive analysis, editorial spotlight, and sourcing — is added to the public directory for everyone to explore.' },
  { h2: 'Technology' },
  { p: 'StartupWiki uses a multi-agent AI system orchestrated through a Node.js/Express server. Each agent performs a specialized role: SEC pre-clearance, factual research and verification, financial modeling, VC bull/bear debate, and editorial compilation. All research is grounded in live web search results and industry benchmarks.' },
  { p: 'The frontend is built with React, TypeScript, and Tailwind CSS. Live streaming of the generation process uses Server-Sent Events (SSE) for real-time updates.' },
];

let aboutHtml = rebuildHead(template, aboutMeta);
aboutHtml = injectSsr(aboutHtml, renderBlocksHtml(ABOUT_BLOCKS));
fs.writeFileSync(path.join(aboutDir, 'index.html'), aboutHtml);
writeTwin('/about', renderBlocksMd(ABOUT_BLOCKS));
console.log('✓ Prerendered: /about (+ /about.md twin)');


// Prerender the /api-docs page
const apiDocsDir = path.join(DIST, 'api-docs');
fs.mkdirSync(apiDocsDir, { recursive: true });
const apiDocsMeta = `
    <title>API Docs - StartupWiki | Free Startup Research API</title>
    <meta name="description" content="Free and open API for StartupWiki — access AI-researched startup profiles, funding data, financial metrics, and more. No API key required." />
    <link rel="canonical" href="${SITE_URL}/api-docs" />
    <meta property="og:type" content="website" />
    <meta property="og:url" content="${SITE_URL}/api-docs" />
    <meta property="og:title" content="API Docs - StartupWiki" />
    <meta property="og:description" content="Free and open API for StartupWiki. No API key required." />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="API Docs - StartupWiki" />
    <meta name="twitter:description" content="Free and open API for StartupWiki." />
    <meta name="robots" content="index, follow" />
`.trim();
// Body copy mirrored from src/components/ApiDocs.tsx — same sentences the SPA
// renders, so the first response and the page agree on every quote.
const APIDOCS_BLOCKS = [
  { h1: 'StartupWiki API' },
  { p: 'The StartupWiki API gives you programmatic access to our directory of AI-researched startup profiles. It completely free — no API key required, no sign-up, no rate limit charges. Just fetch and go.' },
  { h2: 'Who should use this?' },
  { h3: 'Investors & Analysts' },
  { p: 'Pull structured data on private companies — funding rounds, financial metrics, leadership, competitive positioning — without paying for expensive databases.' },
  { h3: 'Researchers & Journalists' },
  { p: 'Access AI-researched startup profiles for market analysis, industry reports, or data journalism. Each profile includes sourced claims and verification badges.' },
  { h3: 'Developers & Hobbyists' },
  { p: 'Build apps, dashboards, or visualizations on top of our directory. The API returns clean JSON — use it however you like.' },
  { h2: 'Endpoints' },
  { h3: 'GET /api/startups/{id}' },
  { p: 'Returns the full profile for a single startup, including all sections: header, theTake, financials, investors, products, market, team, timeline, news, sources, and more.' },
  { h2: 'Rate Limits & Fair Use' },
  { ul: [
    { label: 'Limit', text: '60 requests per minute per IP address' },
    { label: 'Headers', text: 'Every response includes X-RateLimit-Limit, X-RateLimit-Remaining, and X-RateLimit-Reset' },
    { label: '429', text: 'If you exceed the rate limit, the API returns a 429 response with a Retry-After header.' },
    { label: 'Caching', text: 'Responses are cached for 5 minutes. Data is refreshed with each site deployment. Cache-Control: public, max-age=300' },
  ] },
  { p: "This API runs on a free infrastructure. The rate limit protects it from abuse. If you need a higher limit for a legitimate project, reach out — we're happy to work something out." },
  { h2: 'Usage Guidelines' },
  { ul: [
    { label: 'Do', text: 'Use the data for research, apps, dashboards, and analysis.' },
    { label: 'Do', text: 'Cache responses on your end to reduce redundant requests.' },
    { label: 'Do', text: 'You must attribute StartupWiki as the source and include a link to https://startupwiki.tech when displaying the data publicly.' },
    { label: 'Do not', text: 'Do not scrape at high frequency — the rate limit is enforced.' },
    { label: 'Do not', text: 'Do not re-sell the API or the data as a paid service.' },
  ] },
  { h2: 'Data Freshness' },
  { p: 'Startup profiles are generated by an AI pipeline and updated when new information is available. The API reflects the state of the directory at the time of the last deployment. Startup profiles are sourced from public registries, indexed news media, and official company disclosures. AI-generated estimates are clearly labeled.' },
  { h2: 'Need Help?' },
  { p: 'Found a bug? Want a feature? Have questions about the data? Open an issue on our GitHub repository or reach out directly. This is a community project — contributions and feedback are welcome.' },
  { h2: 'Disclaimer' },
  { p: 'The content provided through this API is for informational and research purposes only. It does not constitute financial advice, investment recommendation, or solicitation. Always verify critical information independently before making any decisions.' },
];

let apiDocsHtml = rebuildHead(template, apiDocsMeta);
apiDocsHtml = injectSsr(apiDocsHtml, renderBlocksHtml(APIDOCS_BLOCKS));
fs.writeFileSync(path.join(apiDocsDir, 'index.html'), apiDocsHtml);
writeTwin('/api-docs', renderBlocksMd(APIDOCS_BLOCKS));
console.log('✓ Prerendered: /api-docs (+ /api-docs.md twin)');

// Prerender the public launch board. Launch listings are loaded client-side,
// but this gives direct visitors and crawlers a stable page shell and metadata.
const launchDir = path.join(DIST, 'launch');
fs.mkdirSync(launchDir, { recursive: true });
const launchMeta = `
    <title>Startup Launch Board - StartupWiki | Discover New Products</title>
    <meta name="description" content="Discover and upvote the newest startup launches on the StartupWiki launch board — new products from independent makers, ranked by the community." />
    <link rel="canonical" href="${SITE_URL}/launch" />
    <meta property="og:type" content="website" />
    <meta property="og:url" content="${SITE_URL}/launch" />
    <meta property="og:title" content="Startup Launch Board - StartupWiki" />
    <meta property="og:description" content="Discover and upvote the newest startup launches from independent makers, ranked by the community." />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="Startup Launch Board - StartupWiki" />
    <meta name="twitter:description" content="New startup launches from independent makers, ranked by the community." />
    <meta name="robots" content="index, follow" />
`.trim();
const launchHtml = rebuildHead(template, launchMeta);
fs.writeFileSync(path.join(launchDir, 'index.html'), launchHtml);
console.log('✓ Prerendered: /launch');

// Prerender the public signup page for hosts that serve clean URLs from
// generated directories without applying the SPA fallback.
const signupDir = path.join(DIST, 'signup');
fs.mkdirSync(signupDir, { recursive: true });
const signupMeta = `
    <title>Claim Free Lifetime Access - StartupWiki</title>
    <meta name="description" content="Claim free lifetime Pro access to StartupWiki." />
    <link rel="canonical" href="${SITE_URL}/signup" />
    <meta name="robots" content="noindex, nofollow" />
`.trim();
const signupHtml = rebuildHead(template, signupMeta);
fs.writeFileSync(path.join(signupDir, 'index.html'), signupHtml);
console.log('✓ Prerendered: /signup');

// Prerender the two linked SPA routes that are not content pages: /login and
// /launch/submit. Both are linked from the header, the launch board and the
// blog CTAs, so a missing file here means the site publishes links to its own
// 404 (Ahrefs reports them as "Links to 4xx URLs"). They stay noindex — there
// is nothing to rank — but they must answer 200 when opened directly or
// crawled. `follow` is kept so the launch-board and blog link equity still
// flows through them.
const loginDir = path.join(DIST, 'login');
fs.mkdirSync(loginDir, { recursive: true });
const loginMeta = `
    <title>Log in - StartupWiki</title>
    <meta name="description" content="Sign in to StartupWiki to submit a launch, follow startups, and manage your profile." />
    <link rel="canonical" href="${SITE_URL}/login" />
    <meta name="robots" content="noindex, follow" />
`.trim();
fs.writeFileSync(path.join(loginDir, 'index.html'), rebuildHead(template, loginMeta));
console.log('✓ Prerendered: /login (noindex)');

const launchSubmitDir = path.join(DIST, 'launch', 'submit');
fs.mkdirSync(launchSubmitDir, { recursive: true });
const launchSubmitMeta = `
    <title>Submit a Launch - StartupWiki</title>
    <meta name="description" content="Put your product on the StartupWiki launch board: a week in front of the startup community and a lasting do-follow backlink to your site." />
    <link rel="canonical" href="${SITE_URL}/launch/submit" />
    <meta name="robots" content="noindex, follow" />
`.trim();
fs.writeFileSync(path.join(launchSubmitDir, 'index.html'), rebuildHead(template, launchSubmitMeta));
console.log('✓ Prerendered: /launch/submit (noindex)');

// --- BLOG PRERENDERING ---

let blogSitemapEntries = [];

if (fs.existsSync(CONTENT_DIR)) {
  const blogFiles = fs.readdirSync(CONTENT_DIR).filter(f => f.endsWith('.md') || f.endsWith('.mdx'));

  // Build blog index data JSON for the SPA
  const blogIndexData = [];

  for (const file of blogFiles) {
    try {
      const raw = fs.readFileSync(path.join(CONTENT_DIR, file), 'utf-8');
      const { data, content } = matter(raw);
      const slug = data.slug || file.replace(/\.mdx?$/, '');
      const draft = data.draft === true;
      const html = await marked(content);

      if (draft) continue;

      blogIndexData.push({
        slug,
        title: data.title || '',
        description: data.description || '',
        publishedDate: data.publishedDate || '',
        featuredImage: data.featuredImage || '',
        draft: false,
      });

      // Prerender individual blog post page
      const title = `${data.title || slug} - StartupWiki Blog`;
      const canonical = `${SITE_URL}/blog/${slug}`;

      const imageTags = data.featuredImage ? `
    <meta property="og:image" content="${escapeHtml(data.featuredImage.startsWith('http') ? data.featuredImage : SITE_URL + '/' + data.featuredImage.replace(/^\//, ''))}" />
    <meta name="twitter:image" content="${escapeHtml(data.featuredImage.startsWith('http') ? data.featuredImage : SITE_URL + '/' + data.featuredImage.replace(/^\//, ''))}" />` : '';

      const blogDesc = (data.description || '');
      const truncatedBlogDesc = blogDesc.length > 155 ? blogDesc.substring(0, 152) + '...' : blogDesc;

      const metaTags = `
    <title>${escapeHtml(title)}</title>
    <meta name="description" content="${escapeHtml(truncatedBlogDesc)}" />
    <link rel="canonical" href="${escapeHtml(canonical)}" />
    <meta property="og:type" content="article" />
    <meta property="og:url" content="${escapeHtml(canonical)}" />
    <meta property="og:title" content="${escapeHtml(title)}" />
    <meta property="og:description" content="${escapeHtml(truncatedBlogDesc)}" />${imageTags}
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${escapeHtml(title)}" />
    <meta name="twitter:description" content="${escapeHtml(truncatedBlogDesc)}" />
    <script type="application/ld+json">
${JSON.stringify({
  '@context': 'https://schema.org',
  '@type': 'BlogPosting',
  headline: data.title,
  description: data.description,
  datePublished: data.publishedDate,
  dateModified: data.publishedDate,
  image: data.featuredImage
    ? (data.featuredImage.startsWith('http') ? data.featuredImage : SITE_URL + '/' + data.featuredImage.replace(/^\//, ''))
    : undefined,
  url: canonical,
  mainEntityOfPage: { '@type': 'WebPage', '@id': canonical },
  author: { '@type': 'Organization', name: 'StartupWiki', url: SITE_URL },
  publisher: {
    '@type': 'Organization',
    name: 'StartupWiki',
    url: SITE_URL,
    logo: { '@type': 'ImageObject', url: `${SITE_URL}/badges/featured-on-startupwiki.svg` },
  },
}, null, 2)}
    </script>
  `.trim();

      let htmlTemplate = rebuildHead(template, metaTags);

      // Full article copy in the first response — no truncation, no <noscript>.
      const pubDateStr = data.publishedDate ? new Date(data.publishedDate).toISOString().split('T')[0] : '';
      const blogBlocks = [
        { h1: `${data.title || slug} — StartupWiki Blog` },
        ...(data.description ? [{ p: data.description }] : []),
        ...(pubDateStr ? [{ p: `Published: ${pubDateStr}` }] : []),
      ];
      const blogNavHtml = `      <p><strong>Browse:</strong> <a href="${SITE_URL}/">Home</a> | <a href="${SITE_URL}/blog">All Posts</a> | <a href="${escapeHtml(canonical)}">Read full article on StartupWiki</a></p>`;
      htmlTemplate = injectSsr(
        htmlTemplate,
        `${renderBlocksHtml(blogBlocks)}\n${blogNavHtml}\n      <article>\n${html}\n      </article>`
      );
      // Markdown twin: the headings and body copy — the raw Markdown body,
      // no navigation and no footer.
      writeTwin(`/blog/${slug}`, `${renderBlocksMd(blogBlocks)}\n\n${content.trim()}\n`);

      const outDir = path.join(DIST, 'blog', slug);
      fs.mkdirSync(outDir, { recursive: true });
      fs.writeFileSync(path.join(outDir, 'index.html'), htmlTemplate);

      // Save post data as static JSON for SPA fallback
      const postData = {
        slug,
        title: data.title || '',
        description: data.description || '',
        publishedDate: data.publishedDate || '',
        featuredImage: data.featuredImage || '',
        draft: false,
        html,
      };
      fs.writeFileSync(path.join(outDir, 'data.json'), JSON.stringify(postData));
      console.log(`  ✓ Saved data for /blog/${slug}`);

      const pubDate = data.publishedDate ? new Date(data.publishedDate).toISOString() : new Date().toISOString();
      blogSitemapEntries.push({
        url: canonical,
        lastmod: pubDate,
      });

      console.log(`✓ Prerendered: /blog/${slug}`);
    } catch (err) {
      console.error(`✗ Failed to prerender blog post ${file}:`, err.message);
    }
  }

  // Prerender blog index page
  blogIndexData.sort((a, b) => new Date(b.publishedDate) - new Date(a.publishedDate));
  const blogDir = path.join(DIST, 'blog');
  fs.mkdirSync(blogDir, { recursive: true });
  const blogMeta = `
    <title>Blog - StartupWiki | Insights & Updates</title>
    <meta name="description" content="StartupWiki Blog — insights, deep dives, and updates from the team." />
    <link rel="canonical" href="${SITE_URL}/blog" />
    <meta property="og:type" content="website" />
    <meta property="og:url" content="${SITE_URL}/blog" />
    <meta property="og:title" content="Blog - StartupWiki" />
    <meta property="og:description" content="StartupWiki Blog — insights, deep dives, and updates from the team." />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="Blog - StartupWiki" />
    <meta name="twitter:description" content="StartupWiki Blog — insights, deep dives, and updates from the team." />
  `.trim();
  let blogHtml = rebuildHead(template, blogMeta);
  const blogIndexBlocks = [
    { h1: 'Blog' },
    { p: 'Insights, deep dives, and updates from the StartupWiki team.' },
    { ul: blogIndexData.map(post => ({
        label: post.title || post.slug,
        text: post.description || '',
        href: `${SITE_URL}/blog/${post.slug}`,
      })) },
  ];
  blogHtml = injectSsr(blogHtml, renderBlocksHtml(blogIndexBlocks));
  fs.writeFileSync(path.join(blogDir, 'index.html'), blogHtml);
  writeTwin('/blog', renderBlocksMd(blogIndexBlocks));
  console.log('✓ Prerendered: /blog (+ /blog.md twin)');

  // Generate blog-posts.json for SPA fallback
  fs.writeFileSync(path.join(DIST, 'blog-posts.json'), JSON.stringify(blogIndexData, null, 2));
  console.log('✓ Generated blog-posts.json');
} else {
  console.log('✗ Blog content directory not found at', CONTENT_DIR);
}

// --- CATEGORY PRERENDERING ---
const catSitemapEntries = [];

for (const catName of RECOGNIZED_CATEGORIES) {
  const slug = CATEGORY_SLUGS[catName];
  if (!slug) continue;
  
  const content = CATEGORY_CONTENT[catName] || {};
  const canonical = `${SITE_URL}/category/${slug}`;
  const title = `${catName} Startups - StartupWiki Directory`;
  const description = content.description || content.intro || `Browse our directory of ${catName} startups.`;
  // Category membership must mirror matchesCategoryIndustry() in src/App.tsx
  // (exact + keyword matching) so the prerendered listing matches what the SPA
  // renders, and so every startup lands on at least one crawlable category page.
  const filteredStartups = startups.filter(s => {
    const ind = (s.industry || '').toLowerCase();
    if (!ind) return false;
    if (ind.includes(catName.toLowerCase()) || catName.toLowerCase().includes(ind)) return true;
    return (CATEGORY_KEYWORDS[catName] || []).some(kw => ind.includes(kw));
  });

  const listItems = filteredStartups.map((s, i) => `      {
        "@type": "ListItem",
        "position": ${i + 1},
        "item": {
          "@type": "Organization",
          "name": "${escapeHtml(s.name || '')}",
          "url": "${SITE_URL}/startup/${encodeURIComponent(s.id)}",
          "description": "${escapeHtml(s.tagline || s.elevatorPitch || '')}"
        }
      }`).join(',\n');

  const truncatedDesc = description.length > 155 ? description.substring(0, 152) + '...' : description;
  const truncatedOgDesc = truncatedDesc.length > 155 ? truncatedDesc.substring(0, 152) + '...' : truncatedDesc;

  const metaTags = `
    <title>${escapeHtml(title)}</title>
    <meta name="description" content="${escapeHtml(truncatedDesc)}" />
    <link rel="canonical" href="${escapeHtml(canonical)}" />
    <meta property="og:type" content="website" />
    <meta property="og:url" content="${escapeHtml(canonical)}" />
    <meta property="og:title" content="${escapeHtml(catName + ' Startups - StartupWiki')}" />
    <meta property="og:description" content="${escapeHtml(truncatedOgDesc)}" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${escapeHtml(catName + ' Startups - StartupWiki')}" />
    <meta name="twitter:description" content="${escapeHtml(truncatedOgDesc)}" />
    <script type="application/ld+json">
{
  "@context": "https://schema.org",
  "@type": ["CollectionPage", "ItemList"],
  "name": "${escapeHtml(catName)} Startups Directory",
  "description": "${escapeHtml(description)}",
  "url": "${escapeHtml(canonical)}",
  "numberOfItems": ${filteredStartups.length},
  "itemListElement": [
${listItems}
  ],
  "breadcrumb": {
    "@type": "BreadcrumbList",
    "itemListElement": [
      { "@type": "ListItem", "position": 1, "name": "Home", "item": "${SITE_URL}/" },
      { "@type": "ListItem", "position": 2, "name": "${escapeHtml(catName)}", "item": "${escapeHtml(canonical)}" }
    ]
  }
}
    </script>
  `.trim();

  let html = rebuildHead(template, metaTags);

  // Server-rendered copy + Markdown twin for the category listing.
  const catBlocks = [
    { h1: `${catName} Startups Directory` },
    { p: description },
    { h2: `All ${filteredStartups.length} ${catName.toLowerCase()} startups` },
    { ul: filteredStartups.map(s => ({
        label: s.name || s.id,
        text: (s.tagline || s.elevatorPitch || '').substring(0, 100),
        href: `${SITE_URL}/startup/${encodeURIComponent(s.id)}`,
      })) },
  ];
  const catNavHtml = `      <p><a href="${escapeHtml(canonical)}">Browse all ${filteredStartups.length} ${escapeHtml(catName.toLowerCase())} startups on StartupWiki</a></p>`;
  html = injectSsr(html, `${renderBlocksHtml(catBlocks)}\n${catNavHtml}`);
  writeTwin(`/category/${slug}`, renderBlocksMd(catBlocks));

  const outDir = path.join(DIST, 'category', slug);
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, 'index.html'), html);

  catSitemapEntries.push({
    url: canonical,
    lastmod: new Date().toISOString(),
  });

  console.log(`✓ Prerendered: /category/${slug}`);
}

// --- ALL-STARTUPS HUB PAGE (/startups) ---
// Safety net against orphan pages: this static page links EVERY public startup
// exactly once, alphabetically. Any startup not covered by category pages is
// still crawlable from here.
const publicStartupsSorted = startups
  .filter(s => s.id && s.visibility !== 'admin_only')
  .sort((a, b) => String(a.name || a.id).localeCompare(String(b.name || b.id)));

const startupsHubDir = path.join(DIST, 'startups');
fs.mkdirSync(startupsHubDir, { recursive: true });
const startupsHubCanonical = `${SITE_URL}/startups`;
const startupsHubTitle = 'All Startups A-Z - StartupWiki Directory';
const startupsHubDescription = `Complete A-Z directory of all ${publicStartupsSorted.length} startups on StartupWiki with AI-researched profiles, funding data and competitive analysis.`;

const startupsHubMeta = `
    <title>${escapeHtml(startupsHubTitle)}</title>
    <meta name="description" content="${escapeHtml(startupsHubDescription)}" />
    <link rel="canonical" href="${escapeHtml(startupsHubCanonical)}" />
    <meta property="og:type" content="website" />
    <meta property="og:url" content="${escapeHtml(startupsHubCanonical)}" />
    <meta property="og:title" content="${escapeHtml(startupsHubTitle)}" />
    <meta property="og:description" content="${escapeHtml(startupsHubDescription)}" />
    <meta name="robots" content="index, follow" />
  `.trim();

let startupsHubHtml = rebuildHead(template, startupsHubMeta);
const startupsHubBlocks = [
  { h1: 'All Startups A-Z' },
  { p: startupsHubDescription },
  { ul: publicStartupsSorted.map(s => ({
      label: s.name || s.id,
      text: (s.tagline || '').substring(0, 100),
      href: `${SITE_URL}/startup/${encodeURIComponent(s.id)}`,
    })) },
];
const startupsHubNavHtml = `      <p><strong>Browse:</strong> <a href="${SITE_URL}/">Home</a> | <a href="${SITE_URL}/blog">Blog</a></p>`;
startupsHubHtml = injectSsr(startupsHubHtml, `${renderBlocksHtml(startupsHubBlocks)}\n${startupsHubNavHtml}`);
fs.writeFileSync(path.join(startupsHubDir, 'index.html'), startupsHubHtml);
writeTwin('/startups', renderBlocksMd(startupsHubBlocks));
console.log(`✓ Prerendered: /startups (${publicStartupsSorted.length} startups) (+ /startups.md twin)`);

for (const startup of startups) {
  const id = startup.id;
  if (!id || !isPublicStartup(startup)) continue;

  const slug = id;
  const name = startup.name || id;
  const description = startup.elevatorPitch || startup.tagline || `Profile of ${name}`;
  const tagline = startup.tagline || '';
  const industry = startup.industry || '';
  const foundedYear = startup.foundedYear || '';
  const location = startup.location || '';
  const website = startup.websiteUrl || '';
  const banner = startup.bannerImage || '';

  // Build prerendered HTML with proper meta tags
  const title = `${name} - StartupWiki | AI Startup Research Directory`;
  const canonical = `${SITE_URL}/startup/${slug}`;

  const imageTags = banner ? `
    <meta property="og:image" content="${escapeHtml(banner.startsWith('http') ? banner : SITE_URL + '/' + banner.replace(/^\//, ''))}" />
    <meta name="twitter:image" content="${escapeHtml(banner.startsWith('http') ? banner : SITE_URL + '/' + banner.replace(/^\//, ''))}" />` : `
    <meta property="og:image" content="${SITE_URL}/badges/featured-on-startupwiki.svg" />
    <meta name="twitter:image" content="${SITE_URL}/badges/featured-on-startupwiki.svg" />`;

  const truncatedDesc = description.length > 155 ? description.substring(0, 152) + '...' : description;
  const truncatedOgDesc = truncatedDesc.length > 155 ? truncatedDesc.substring(0, 152) + '...' : truncatedDesc;

  const metaTags = `
    <title>${escapeHtml(title)}</title>
    <meta name="description" content="${escapeHtml(truncatedDesc)}" />
    <link rel="canonical" href="${escapeHtml(canonical)}" />
    <meta property="og:type" content="website" />
    <meta property="og:url" content="${escapeHtml(canonical)}" />
    <meta property="og:title" content="${escapeHtml(name + ' - StartupWiki')}" />
    <meta property="og:description" content="${escapeHtml(truncatedOgDesc)}" />${imageTags}
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${escapeHtml(name + ' - StartupWiki')}" />
    <meta name="twitter:description" content="${escapeHtml(truncatedOgDesc)}" />
    <script type="application/ld+json">
${JSON.stringify({
  "@context": "https://schema.org",
  "@type": "Organization",
  "name": name,
  "description": tagline || description,
  "url": website,
  "foundingDate": foundedYear,
  "location": location,
  "knowsAbout": industry,
  "mainEntityOfPage": {
    "@type": "WebPage",
    "@id": canonical
  }
}, null, 2)}
    </script>
  `.trim();

  // Strip all existing meta tags, title, and link canonical from the template head
  let html = rebuildHead(template, metaTags);

  // Server-rendered copy with the real profile data — untruncated, so the
  // text a crawler or assistant quotes is in the first response in full.
  const p = startup.profile || {};
  const h = p.header || {};
  const theTake = p.theTake || '';
  const about = p.about || '';
  const fundingRounds = p.fundingRounds || [];
  const leadership = p.leadership || [];
  const competitors = p.competitiveMatrix || [];
  const timeline = (p.timeline || []).slice().reverse();
  const news = p.news || [];
  const quickStats = p.quickStats || [];

  // Build funding round HTML
  const fundingHtml = fundingRounds.length > 0
    ? `\n        <h3>Funding Rounds</h3>\n        <ul>\n${fundingRounds.map(r => `          <li><strong>${escapeHtml(r.roundName || 'Round')}:</strong> ${escapeHtml(r.amount || 'Undisclosed')}${r.date ? ' (' + escapeHtml(r.date) + ')' : ''}${r.leadInvestors ? ' — ' + escapeHtml(typeof r.leadInvestors === 'string' ? r.leadInvestors : r.leadInvestors.join?.(', ') || '') : ''}</li>`).join('\n')}\n        </ul>`
    : '';

  // Build leadership HTML
  const leadershipHtml = leadership.length > 0
    ? `\n        <h3>Key People</h3>\n        <ul>\n${leadership.map(l => `          <li><strong>${escapeHtml(l.name || '')}</strong>${l.role ? ' — ' + escapeHtml(l.role) : ''}${l.bioSnippet ? '<br><small>' + escapeHtml(l.bioSnippet) + '</small>' : ''}</li>`).join('\n')}\n        </ul>`
    : '';

  // Build competitors HTML
  const competitorsHtml = competitors.length > 0
    ? `\n        <h3>Key Competitors</h3>\n        <ul>\n${competitors.map(c => `          <li><strong>${escapeHtml(c.name || '')}</strong> — ${escapeHtml(c.description || '')}</li>`).join('\n')}\n        </ul>`
    : '';

  // Build timeline HTML
  const timelineHtml = timeline.length > 0
    ? `\n        <h3>Timeline Highlights</h3>\n        <ul>\n${timeline.map(t => `          <li><strong>${escapeHtml(t.date || '')}:</strong> ${escapeHtml(t.event || t.description || '')}</li>`).join('\n')}\n        </ul>`
    : '';

  // Build news HTML
  const newsHtml = news.length > 0
    ? `\n        <h3>Recent News</h3>\n        <ul>\n${news.map(n => `          <li><strong>${escapeHtml(n.headline || '')}</strong>${n.publisher ? ' — ' + escapeHtml(n.publisher) : ''}${n.date ? ' (' + escapeHtml(n.date) + ')' : ''}${n.abstract ? '<br><small>' + escapeHtml(n.abstract) + '</small>' : ''}</li>`).join('\n')}\n        </ul>`
    : '';

  // Build quick stats HTML
  const quickStatsHtml = quickStats.length > 0
    ? `\n        <h3>Key Metrics</h3>\n        <ul>\n${quickStats.map(s => `          <li><strong>${escapeHtml(s.label || '')}:</strong> ${escapeHtml(s.value || 'Unknown')}</li>`).join('\n')}\n        </ul>`
    : '';

  // Category link and similar startups links for crawler discovery
  const categorySlug = (CATEGORY_SLUGS[industry] || '');
  const categoryLinkHtml = categorySlug
    ? `        <p><strong>Category:</strong> <a href="${SITE_URL}/category/${escapeHtml(categorySlug)}">${escapeHtml(industry)} Startups</a></p>\n`
    : '';

  // Similar startups from prerendered data. Links are validated + backfilled
  // via the shared link-graph module so they never point at missing pages.
  const similarIds = linkSets.get(startup.id) || resolveSimilarIds(startup, startups, null);
  const similarStartupLinks = [];
  for (const sid of similarIds.slice(0, SIMILAR_COUNT)) {
    const similar = startups.find(s => s.id === sid);
    if (similar) {
      similarStartupLinks.push(`<li><a href="${SITE_URL}/startup/${encodeURIComponent(similar.id)}">${escapeHtml(similar.name || similar.id)}</a>${similar.tagline ? ' — ' + escapeHtml(similar.tagline.substring(0, 100)) : ''}</li>`);
    }
  }
  const similarStartupHtml = similarStartupLinks.length > 0
    ? `\n        <h3>Similar Startups</h3>\n        <ul>\n${similarStartupLinks.join('\n')}\n        </ul>`
    : '';

  // Discover links — more startups from the same industry
  const sameIndustryStartups = startups
    .filter(s => s.id !== startup.id && (s.industry || '').toLowerCase() === industry.toLowerCase())
    .slice(0, 5);
  const sameIndustryHtml = sameIndustryStartups.length > 0
    ? `\n        <h3>More ${escapeHtml(industry)} Startups</h3>\n        <ul>\n${sameIndustryStartups.map(s => `          <li><a href="${SITE_URL}/startup/${encodeURIComponent(s.id)}">${escapeHtml(s.name || s.id)}</a>${s.tagline ? ' — ' + escapeHtml(s.tagline.substring(0, 100)) : ''}</li>`).join('\n')}\n        </ul>`
    : '';

  const detailsParts = [];
  if (h.hq || location) detailsParts.push(`HQ: ${escapeHtml(h.hq || location)}`);
  if (h.foundedYear || foundedYear) detailsParts.push(`Founded: ${escapeHtml(h.foundedYear || foundedYear)}`);
  if (h.employeeCount) detailsParts.push(`Employees: ${escapeHtml(h.employeeCount)}`);
  if (h.stage) detailsParts.push(`Stage: ${escapeHtml(h.stage)}`);
  if (startup.fundingTotal) detailsParts.push(`Funding: ${escapeHtml(startup.fundingTotal)}`);
  if (h.website || website) detailsParts.push(`Website: ${escapeHtml(h.website || website)}`);
  const detailsLine = detailsParts.length > 0 ? `<p>${detailsParts.join(' | ')}</p>` : '';

  // Body copy as real HTML in the first response (no <noscript>): the React
  // app replaces #root on hydration. The Markdown twin takes only the body
  // copy — Similar/Category/Browse links are navigation and stay out of it.
  const bodyHtml = `
    <h1>${escapeHtml(name)} — Startup Profile</h1>
    <p><strong>${escapeHtml(startup.tagline || h.tagline || description)}</strong></p>
${detailsParts.length > 0 ? '    ' + detailsLine + '\n' : ''}${about ? '    <h2>About</h2>\n    <p>' + escapeHtml(about).replace(/\n\n/g, '</p><p>') + '</p>\n' : ''}${theTake ? '    <h2>The Take</h2>\n    <p>' + escapeHtml(theTake).replace(/\n\n/g, '</p><p>') + '</p>\n' : ''}${quickStatsHtml}${fundingHtml}${leadershipHtml}${competitorsHtml}${timelineHtml}${newsHtml}`;
  const navHtml = `${similarStartupHtml}${sameIndustryHtml}${categoryLinkHtml}    <p><strong>Browse:</strong> <a href="${SITE_URL}/">Home</a> | <a href="${SITE_URL}/blog">Blog</a> | <a href="${SITE_URL}/about">About</a> | <a href="${SITE_URL}/startups">All Startups A-Z</a>${categorySlug ? ' | <a href="' + escapeHtml(SITE_URL + '/category/' + categorySlug) + '">' + escapeHtml(industry) + ' Startups</a>' : ''} | <a href="${escapeHtml(canonical)}">View full profile on StartupWiki</a></p>
`;
  html = injectSsr(html, `${bodyHtml}\n${navHtml}`);
  writeTwin(`/startup/${slug}`, htmlFragmentToMarkdown(bodyHtml));

  // Write to dist/startup/[slug]/index.html
  const outDir = path.join(DIST, 'startup', slug);
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, 'index.html'), html);

  sitemapEntries.push({
    url: canonical,
    lastmod: startup.lastUpdated || new Date().toISOString(),
  });

  console.log(`✓ Prerendered: /startup/${slug}`);
}

// Generate sitemap.xml
const allSitemapEntries = [...sitemapEntries, ...blogSitemapEntries, ...catSitemapEntries];
const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url>
    <loc>${SITE_URL}/</loc>
    <changefreq>daily</changefreq>
    <priority>1.0</priority>
  </url>
  <url>
    <loc>${SITE_URL}/about</loc>
    <changefreq>monthly</changefreq>
    <priority>0.5</priority>
  </url>
  <url>
    <loc>${SITE_URL}/api-docs</loc>
    <changefreq>monthly</changefreq>
    <priority>0.5</priority>
  </url>
  <url>
    <loc>${SITE_URL}/blog</loc>
    <changefreq>weekly</changefreq>
    <priority>0.7</priority>
  </url>
  <url>
    <loc>${SITE_URL}/startups</loc>
    <changefreq>daily</changefreq>
    <priority>0.8</priority>
  </url>
${allSitemapEntries.map(e => `  <url>
    <loc>${e.url}</loc>
    <lastmod>${e.lastmod}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>0.9</priority>
  </url>`).join('\n')}
</urlset>`;

fs.writeFileSync(path.join(DIST, 'sitemap.xml'), sitemap);
console.log(`✓ Generated sitemap.xml with ${allSitemapEntries.length + 5} URLs`);

// Generate robots.txt.
// The rules live in public/robots.txt — that is where the AI crawler groups
// (GPTBot, ClaudeBot, PerplexityBot, Google-Extended) are written down — and
// this step is what ships them: copy that file, rewrite only the Sitemap line
// to match SITE_URL. A fresh template here would silently drop those groups
// from every deployed build.
const robotsSource = path.join(process.cwd(), 'public', 'robots.txt');
let robotsBody = fs.existsSync(robotsSource)
  ? fs.readFileSync(robotsSource, 'utf-8').trimEnd()
  : 'User-agent: *\nAllow: /';
const sitemapLine = `Sitemap: ${SITE_URL}/sitemap.xml`;
robotsBody = /^Sitemap:/im.test(robotsBody)
  ? robotsBody.replace(/^Sitemap:.*$/im, sitemapLine)
  : `${robotsBody}\n${sitemapLine}`;
fs.writeFileSync(path.join(DIST, 'robots.txt'), `${robotsBody}\n`);
const robotGroups = (robotsBody.match(/^User-agent:/gim) || []).length;
console.log(`✓ Generated robots.txt from public/robots.txt (${robotGroups} user-agent groups)`);

// Generate individual API JSON files (no full directory listing)
const apiDir = path.join(DIST, 'api', 'startups');
fs.mkdirSync(apiDir, { recursive: true });

for (const startup of startups) {
  const id = startup.id;
  if (!id || !isPublicStartup(startup)) continue;
  const filePath = path.join(apiDir, `${id}.json`);
  fs.writeFileSync(filePath, JSON.stringify(startup, null, 2));
  console.log(`✓ Generated api/startups/${id}.json`);
}

console.log(`\nDone! Prerendered ${sitemapEntries.length} startup pages, ${blogSitemapEntries.length} blog posts.`);
