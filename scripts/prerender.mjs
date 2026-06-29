import fs from 'fs';
import path from 'path';
import matter from 'gray-matter';
import { marked } from 'marked';

const DIST = path.join(process.cwd(), 'dist');
const STARTUPS_JSON = path.join(process.cwd(), 'startups.json');
const CONTENT_DIR = path.join(process.cwd(), 'content', 'posts');
const SITE_URL = process.env.SITE_URL || 'https://startupwiki.tech';

function escapeHtml(str) {
  if (!str) return '';
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

const startups = JSON.parse(fs.readFileSync(STARTUPS_JSON, 'utf-8'));

if (!Array.isArray(startups) || startups.length === 0) {
  console.error('No startups found in startups.json');
  process.exit(1);
}

// Read the built index.html template
const templatePath = path.join(DIST, 'index.html');
if (!fs.existsSync(templatePath)) {
  console.error('Built index.html not found at', templatePath);
  console.error('Run "vite build" first');
  process.exit(1);
}

const template = fs.readFileSync(templatePath, 'utf-8');

let sitemapEntries = [];

// Prerender the /about page
const aboutDir = path.join(DIST, 'about');
fs.mkdirSync(aboutDir, { recursive: true });
let aboutHtml = template.replace(/<title>.*?<\/title>/g, '');
aboutHtml = aboutHtml.replace(/<meta\s[^>]*>/g, '');
aboutHtml = aboutHtml.replace(/<link\s[^>]*rel="canonical"[^>]*>/g, '');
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
`.trim();
aboutHtml = aboutHtml.replace('</head>', aboutMeta + '\n</head>');
fs.writeFileSync(path.join(aboutDir, 'index.html'), aboutHtml);
console.log('✓ Prerendered: /about');

// Prerender the /api-docs page
const apiDocsDir = path.join(DIST, 'api-docs');
fs.mkdirSync(apiDocsDir, { recursive: true });
let apiDocsHtml = template.replace(/<title>.*?<\/title>/g, '');
apiDocsHtml = apiDocsHtml.replace(/<meta\s[^>]*>/g, '');
apiDocsHtml = apiDocsHtml.replace(/<link\s[^>]*rel="canonical"[^>]*>/g, '');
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
`.trim();
apiDocsHtml = apiDocsHtml.replace('</head>', apiDocsMeta + '\n</head>');
fs.writeFileSync(path.join(apiDocsDir, 'index.html'), apiDocsHtml);
console.log('✓ Prerendered: /api-docs');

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

      const metaTags = `
    <title>${escapeHtml(title)}</title>
    <meta name="description" content="${escapeHtml(data.description || '')}" />
    <link rel="canonical" href="${escapeHtml(canonical)}" />
    <meta property="og:type" content="article" />
    <meta property="og:url" content="${escapeHtml(canonical)}" />
    <meta property="og:title" content="${escapeHtml(title)}" />
    <meta property="og:description" content="${escapeHtml(data.description || '')}" />${imageTags}
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${escapeHtml(title)}" />
    <meta name="twitter:description" content="${escapeHtml(data.description || '')}" />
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

      let htmlTemplate = template.replace(/<title>.*?<\/title>/g, '');
      htmlTemplate = htmlTemplate.replace(/<meta\s[^>]*>/g, '');
      htmlTemplate = htmlTemplate.replace(/<link\s[^>]*rel="canonical"[^>]*>/g, '');
      htmlTemplate = htmlTemplate.replace('</head>', metaTags + '\n</head>');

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
  let blogHtml = template.replace(/<title>.*?<\/title>/g, '');
  blogHtml = blogHtml.replace(/<meta\s[^>]*>/g, '');
  blogHtml = blogHtml.replace(/<link\s[^>]*rel="canonical"[^>]*>/g, '');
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
  blogHtml = blogHtml.replace('</head>', blogMeta + '\n</head>');
  fs.writeFileSync(path.join(blogDir, 'index.html'), blogHtml);
  console.log('✓ Prerendered: /blog');

  // Generate blog-posts.json for SPA fallback
  fs.writeFileSync(path.join(DIST, 'blog-posts.json'), JSON.stringify(blogIndexData, null, 2));
  console.log('✓ Generated blog-posts.json');
} else {
  console.log('✗ Blog content directory not found at', CONTENT_DIR);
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
    <meta name="twitter:image" content="${escapeHtml(banner.startsWith('http') ? banner : SITE_URL + '/' + banner.replace(/^\//, ''))}" />` : '';

  const metaTags = `
    <title>${escapeHtml(title)}</title>
    <meta name="description" content="${escapeHtml(description)}" />
    <link rel="canonical" href="${escapeHtml(canonical)}" />
    <meta property="og:type" content="website" />
    <meta property="og:url" content="${escapeHtml(canonical)}" />
    <meta property="og:title" content="${escapeHtml(name + ' - StartupWiki')}" />
    <meta property="og:description" content="${escapeHtml(description)}" />${imageTags}
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${escapeHtml(name + ' - StartupWiki')}" />
    <meta name="twitter:description" content="${escapeHtml(description)}" />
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
  let html = template.replace(/<title>.*?<\/title>/g, '');
  html = html.replace(/<meta\s[^>]*>/g, '');
  html = html.replace(/<link\s[^>]*rel="canonical"[^>]*>/g, '');

  // Inject our meta tags before </head>, keeping Vite's module scripts/links
  html = html.replace('</head>', metaTags + '\n</head>');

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
const allSitemapEntries = [...sitemapEntries, ...blogSitemapEntries];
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
${allSitemapEntries.map(e => `  <url>
    <loc>${e.url}</loc>
    <lastmod>${e.lastmod}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>0.9</priority>
  </url>`).join('\n')}
</urlset>`;

fs.writeFileSync(path.join(DIST, 'sitemap.xml'), sitemap);
console.log(`✓ Generated sitemap.xml with ${allSitemapEntries.length + 4} URLs`);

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
