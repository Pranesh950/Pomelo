import fs from 'fs';
import path from 'path';
import matter from 'gray-matter';
import { marked } from 'marked';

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
    return !n.includes('cognition') && !i.includes('cognition') && !n.includes('strip') && !i.includes('strip');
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
    intro: "Explore biotech and life sciences startups — companies advancing drug discovery, genomics, synthetic biology, medical devices, diagnostics, and therapeutic platforms.",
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

let sitemapEntries = [];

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
let aboutHtml = rebuildHead(template, aboutMeta);
fs.writeFileSync(path.join(aboutDir, 'index.html'), aboutHtml);
console.log('✓ Prerendered: /about');

// Prerender the /directory page
const dirDir = path.join(DIST, 'directory');
fs.mkdirSync(dirDir, { recursive: true });

// Group startups by category for noscript content
const dirCategories = {};
for (const cat of RECOGNIZED_CATEGORIES) {
  const matches = startups.filter(s => {
    const ind = (s.industry || "").toLowerCase();
    return ind.includes(cat.toLowerCase());
  });
  if (matches.length > 0) dirCategories[cat] = matches;
}

const dirNoscriptSections = Object.entries(dirCategories).map(([cat, catStartups]) => {
  const catSlug = CATEGORY_SLUGS[cat] || '';
  const links = catStartups.slice(0, 50).map(s =>
    `<li><a href="${SITE_URL}/startup/${encodeURIComponent(s.id)}">${escapeHtml(s.name || s.id)}</a></li>`
  ).join('\n');
  return `    <h3>${escapeHtml(cat)} (${catStartups.length})${catSlug ? ' — <a href="' + escapeHtml(SITE_URL + '/category/' + catSlug) + '">view category</a>' : ''}</h3>\n    <ul>\n${links}\n    </ul>`;
}).join('\n');

const dirMeta = `
    <title>All Startups Directory - StartupWiki | Browse by Category</title>
    <meta name="description" content="Browse all ${startups.length} startups in the StartupWiki directory. Organized by industry category with AI-researched profiles on funding, financials, competitors, and team insights." />
    <link rel="canonical" href="${SITE_URL}/directory" />
    <meta property="og:type" content="website" />
    <meta property="og:url" content="${SITE_URL}/directory" />
    <meta property="og:title" content="All Startups Directory - StartupWiki" />
    <meta property="og:description" content="Browse all ${startups.length} startups in the StartupWiki directory." />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="All Startups Directory - StartupWiki" />
    <meta name="twitter:description" content="Browse all ${startups.length} startups by category." />
    <meta name="robots" content="index, follow" />
    <script type="application/ld+json">
${JSON.stringify({
  '@context': 'https://schema.org',
  '@type': 'CollectionPage',
  'name': 'All Startups Directory - StartupWiki',
  'description': `Browse all ${startups.length} startups in the StartupWiki directory.`,
  'url': `${SITE_URL}/directory`,
  'breadcrumb': {
    '@type': 'BreadcrumbList',
    'itemListElement': [
      { '@type': 'ListItem', 'position': 1, 'name': 'Home', 'item': `${SITE_URL}/` },
      { '@type': 'ListItem', 'position': 2, 'name': 'All Startups Directory', 'item': `${SITE_URL}/directory` }
    ]
  }
}, null, 2)}
    </script>
`.trim();
let dirHtml = rebuildHead(template, dirMeta);  const dirNoscript = `
  <noscript>
    <h2>All Startups Directory — StartupWiki</h2>
    <p>Browse all ${startups.length} startups in the StartupWiki directory, organized by industry category.</p>
${dirNoscriptSections}
    <hr>
    <p><strong>Browse:</strong> <a href="${SITE_URL}/">Home</a> | <a href="${SITE_URL}/blog">Blog</a> | <a href="${SITE_URL}/about">About</a> | <a href="${SITE_URL}/directory">All Startups Directory</a></p>
  </noscript>
`;
dirHtml = dirHtml.replace('<div id="root"></div>', dirNoscript + '  <div id="root"></div>');
fs.writeFileSync(path.join(dirDir, 'index.html'), dirHtml);
console.log('✓ Prerendered: /directory');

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
let apiDocsHtml = rebuildHead(template, apiDocsMeta);
fs.writeFileSync(path.join(apiDocsDir, 'index.html'), apiDocsHtml);
console.log('✓ Prerendered: /api-docs');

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

// Prerender the lifetime Pro giveaway page
const giveawayDir = path.join(DIST, 'giveaway');
fs.mkdirSync(giveawayDir, { recursive: true });
const giveawayMeta = `
    <title>Lifetime Pro Giveaway - StartupWiki</title>
    <meta name="description" content="Get the magic sign-up link for a limited-time giveaway of lifetime StartupWiki Pro subscriptions by subscribing to the StartupWiki Substack." />
    <link rel="canonical" href="${SITE_URL}/giveaway" />
    <meta property="og:type" content="website" />
    <meta property="og:url" content="${SITE_URL}/giveaway" />
    <meta property="og:title" content="Lifetime Pro Giveaway - StartupWiki" />
    <meta property="og:description" content="A limited-time giveaway of lifetime StartupWiki Pro subscriptions for Substack subscribers." />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="Lifetime Pro Giveaway - StartupWiki" />
    <meta name="twitter:description" content="Get the magic sign-up link by subscribing to the StartupWiki Substack." />
    <meta name="robots" content="index, follow" />
`.trim();
const giveawayHtml = rebuildHead(template, giveawayMeta);
fs.writeFileSync(path.join(giveawayDir, 'index.html'), giveawayHtml);
console.log('✓ Prerendered: /giveaway');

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
  image: data.featuredImage,
  url: canonical,
}, null, 2)}
    </script>
  `.trim();

      let htmlTemplate = rebuildHead(template, metaTags);

      // Inject noscript content for blog posts with full article HTML
      const pubDateStr = data.publishedDate ? new Date(data.publishedDate).toISOString().split('T')[0] : '';
      // Strip the blog post HTML to a reasonable length for noscript (first ~3000 chars)
      const blogContentSnippet = escapeHtml(html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().substring(0, 3000));
      const blogNoscript = `
  <noscript>
    <h2>${escapeHtml(data.title || slug)} — StartupWiki Blog</h2>
    <p><em>${escapeHtml(data.description || '')}</em></p>
    <p>Published: ${escapeHtml(pubDateStr)}</p>
    <hr>
    ${blogContentSnippet}
    <hr>
    <p><strong>Browse:</strong> <a href="${SITE_URL}/">Home</a> | <a href="${SITE_URL}/blog">All Posts</a> | <a href="${escapeHtml(canonical)}">Read full article on StartupWiki</a></p>
  </noscript>
`;
      htmlTemplate = htmlTemplate.replace('<div id="root"></div>', blogNoscript + '  <div id="root"></div>');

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
  blogHtml = blogHtml.replace('</head>', blogMeta + '\n</head>');
  fs.writeFileSync(path.join(blogDir, 'index.html'), blogHtml);
  console.log('✓ Prerendered: /blog');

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
  const filteredStartups = startups.filter(s => {
    const ind = (s.industry || "").toLowerCase();
    return ind.includes(catName.toLowerCase());
  });

  const listItems = filteredStartups.slice(0, 30).map((s, i) => `      {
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

  // Inject noscript content for category pages
  const catNoscript = `
  <noscript>
    <h2>${escapeHtml(catName)} Startups Directory</h2>
    <p>${escapeHtml(description)}</p>
    <p>Featured startups: ${filteredStartups.slice(0, 10).map(s => {
      const sname = escapeHtml(s.name || '');
      const sslug = encodeURIComponent(s.id);
      return `<a href="${SITE_URL}/startup/${sslug}">${sname}</a>`;
    }).join(', ')}</p>
    <p><a href="${escapeHtml(canonical)}">Browse all ${filteredStartups.length} ${escapeHtml(catName.toLowerCase())} startups on StartupWiki</a></p>
  </noscript>
`;
  html = html.replace('<div id="root"></div>', catNoscript + '  <div id="root"></div>');

  const outDir = path.join(DIST, 'category', slug);
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, 'index.html'), html);

  catSitemapEntries.push({
    url: canonical,
    lastmod: new Date().toISOString(),
  });

  console.log(`✓ Prerendered: /category/${slug}`);
}

for (const startup of startups) {
  const id = startup.id;
  if (!id) continue;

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
    <meta property="og:image" content="${SITE_URL}/images/startupwiki-og.png" />
    <meta name="twitter:image" content="${SITE_URL}/images/startupwiki-og.png" />`;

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
  "industry": industry,
  "mainEntityOfPage": {
    "@type": "WebPage",
    "@id": canonical
  }
}, null, 2)}
    </script>
  `.trim();

  // Strip all existing meta tags, title, and link canonical from the template head
  let html = rebuildHead(template, metaTags);

  // Build rich noscript content with real profile data for crawlers
  const p = startup.profile || {};
  const h = p.header || {};
  const theTake = (p.theTake || '').substring(0, 500);
  const about = (p.about || '').substring(0, 800);
  const fundingRounds = (p.fundingRounds || []).slice(0, 5);
  const leadership = (p.leadership || []).slice(0, 4);
  const competitors = (p.competitiveMatrix || []).slice(0, 4);
  const timeline = (p.timeline || []).slice(-5).reverse();
  const news = (p.news || []).slice(0, 3);
  const quickStats = (p.quickStats || []).slice(0, 6);

  // Build funding round HTML
  const fundingHtml = fundingRounds.length > 0
    ? `\n        <h3>Funding Rounds</h3>\n        <ul>\n${fundingRounds.map(r => `          <li><strong>${escapeHtml(r.roundName || 'Round')}:</strong> ${escapeHtml(r.amount || 'Undisclosed')}${r.date ? ' (' + escapeHtml(r.date) + ')' : ''}${r.leadInvestors ? ' — ' + escapeHtml(typeof r.leadInvestors === 'string' ? r.leadInvestors : r.leadInvestors.join?.(', ') || '') : ''}</li>`).join('\n')}\n        </ul>`
    : '';

  // Build leadership HTML
  const leadershipHtml = leadership.length > 0
    ? `\n        <h3>Key People</h3>\n        <ul>\n${leadership.map(l => `          <li><strong>${escapeHtml(l.name || '')}</strong>${l.role ? ' — ' + escapeHtml(l.role) : ''}${l.bioSnippet ? '<br><small>' + escapeHtml(l.bioSnippet.substring(0, 150)) + '</small>' : ''}</li>`).join('\n')}\n        </ul>`
    : '';

  // Build competitors HTML
  const competitorsHtml = competitors.length > 0
    ? `\n        <h3>Key Competitors</h3>\n        <ul>\n${competitors.map(c => `          <li><strong>${escapeHtml(c.name || '')}</strong> — ${escapeHtml((c.description || '').substring(0, 200))}</li>`).join('\n')}\n        </ul>`
    : '';

  // Build timeline HTML
  const timelineHtml = timeline.length > 0
    ? `\n        <h3>Timeline Highlights</h3>\n        <ul>\n${timeline.map(t => `          <li><strong>${escapeHtml(t.date || '')}:</strong> ${escapeHtml(t.event || t.description || '')}</li>`).join('\n')}\n        </ul>`
    : '';

  // Build news HTML
  const newsHtml = news.length > 0
    ? `\n        <h3>Recent News</h3>\n        <ul>\n${news.map(n => `          <li><strong>${escapeHtml(n.headline || '')}</strong>${n.publisher ? ' — ' + escapeHtml(n.publisher) : ''}${n.date ? ' (' + escapeHtml(n.date) + ')' : ''}<br><small>${escapeHtml((n.abstract || '').substring(0, 250))}</small></li>`).join('\n')}\n        </ul>`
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

  // Similar startups from prerendered data
  const similarStartupLinks = [];
  if (startup.similarStartupIds && Array.isArray(startup.similarStartupIds)) {
    for (const sid of startup.similarStartupIds.slice(0, 5)) {
      const similar = startups.find(s => s.id === sid);
      if (similar) {
        similarStartupLinks.push(`<li><a href="${SITE_URL}/startup/${encodeURIComponent(similar.id)}">${escapeHtml(similar.name || similar.id)}</a>${similar.tagline ? ' — ' + escapeHtml(similar.tagline.substring(0, 100)) : ''}</li>`);
      }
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

  const noscriptContent = `
  <noscript>
    <h2>${escapeHtml(name)} — Startup Profile</h2>
    <p><strong>${escapeHtml(startup.tagline || h.tagline || description)}</strong></p>
${detailsParts.length > 0 ? '    ' + detailsLine + '\n' : ''}${about ? '    <h2>About</h2>\n    <p>' + escapeHtml(about).replace(/\n\n/g, '</p><p>') + '</p>\n' : ''}${theTake && !about ? '    <p>' + escapeHtml(theTake) + '</p>\n' : ''}${quickStatsHtml}${fundingHtml}${leadershipHtml}${competitorsHtml}${timelineHtml}${newsHtml}${similarStartupHtml}${sameIndustryHtml}${categoryLinkHtml}    <p><strong>Browse:</strong> <a href="${SITE_URL}/">Home</a> | <a href="${SITE_URL}/blog">Blog</a>${categorySlug ? ' | <a href="' + escapeHtml(SITE_URL + '/category/' + categorySlug) + '">' + escapeHtml(industry) + ' Startups</a>' : ''} | <a href="${escapeHtml(canonical)}">View full profile on StartupWiki</a></p>
  </noscript>
`;
  html = html.replace('<div id="root"></div>', noscriptContent + '  <div id="root"></div>');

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
    <loc>${SITE_URL}/directory</loc>
    <changefreq>daily</changefreq>
    <priority>0.8</priority>
  </url>
  <url>
    <loc>${SITE_URL}/giveaway</loc>
    <changefreq>weekly</changefreq>
    <priority>0.7</priority>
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

// Generate robots.txt
const robots = `User-agent: *
Allow: /
Sitemap: ${SITE_URL}/sitemap.xml
`;
fs.writeFileSync(path.join(DIST, 'robots.txt'), robots);
console.log('✓ Generated robots.txt');

// Generate individual API JSON files (no full directory listing)
const apiDir = path.join(DIST, 'api', 'startups');
fs.mkdirSync(apiDir, { recursive: true });

for (const startup of startups) {
  const id = startup.id;
  if (!id) continue;
  const filePath = path.join(apiDir, `${id}.json`);
  fs.writeFileSync(filePath, JSON.stringify(startup, null, 2));
  console.log(`✓ Generated api/startups/${id}.json`);
}

console.log(`\nDone! Prerendered ${sitemapEntries.length} startup pages, ${blogSitemapEntries.length} blog posts.`);
