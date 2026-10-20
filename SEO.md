# StartupWiki SEO Strategy

## Overview

This document outlines the comprehensive SEO strategy for StartupWiki, an AI-powered startup research directory. The goal is to maximize organic search visibility for startup profiles, category landing pages, and blog content.

---

## 1. Category Page Strategy (HIGHEST IMPACT)

### Problem
Categories only existed as client-side filter parameters (`?industry=...`). No server-side category pages existed, meaning Google could not index category-specific content.

### Solution Implemented
Dedicated `/category/:slug` pages (e.g., `/category/ai-machine-learning`, `/category/fintech`) with:

**URL Structure:**
```
/category/:slug  →  e.g. /category/ai-machine-learning
```

**On-Page SEO Elements per Category Page:**
- **Unique H1**: Matches real search language (e.g., "AI & Machine Learning Startups Directory")
- **Title Tag**: Includes category name + "Startups | StartupWiki" (e.g., "AI & Machine Learning Startups - StartupWiki Directory")
- **Meta Description**: 150-160 characters summarizing the category with key entities
- **150-300 word intro** above the startup grid explaining the category
- **400-800 word editorial content** below the grid with buying guide, FAQ
- **Breadcrumb trails**: Home > Category Name
- **Canonical URLs**: Each category has a self-referencing canonical

**Structured Data (JSON-LD):**
- `BreadcrumbList` schema — hierarchy path for rich snippets
- `ItemList` schema — describes startups as an ordered collection
- `CollectionPage` schema — identifies the page as a curated collection
- `FAQPage` schema — for FAQ sections within category content

**Filter Control:**
- Filter URLs (`?industry=...`) canonical to the main category page
- Paginated pages get self-referencing canonicals
- Only high-value filter combos promoted to indexable subcategory pages

### Internal Linking
- **Breadcrumbs** on every category page
- **Navigation links** in the header dropdown point to top categories
- **Startup profiles** link back to their parent category
- **Blog posts** link to relevant category pages with descriptive anchor text
- **Related categories** module links between sibling categories

---

## 2. Backlinking Strategy

### Tier 1: High-Value Links (Direct to Category Pages)

| Strategy | Target | Method |
|----------|--------|--------|
| Resource Page Outreach | Directory roundups, "best startup databases" | Find resource pages, pitch inclusion |
| Brand/Supplier Links | VC firm sites, incubator pages | Request inclusion on portfolio/where-to-find pages |
| Roundup Inclusion | "Best startup directories 2026" articles | Pitch for editorial roundups |
| Digital PR | Data studies, market reports | Create shareable research hosted on category-adjacent pages |

### Tier 2: Content-Based Links (Indirect Authority Flow)

| Strategy | Target | Method |
|----------|--------|--------|
| Guest Posts | Tech blogs, VC blogs | Write about startup trends, link to category pages |
| Data Syndication | News sites, research platforms | Syndicate unique startup data with attribution |
| Interview/Quote | Podcasts, publications | Be quoted as a source on startup trends |

### Internal Linking (Zero-Cost Authority Distribution)
- Every blog post includes 1-2 contextual links to relevant category pages
- Blog posts use descriptive, keyword-rich anchor text (not "click here")
- Category pages link to top startup profiles within the category
- Startup profiles link back to their parent category page

---

## 3. Technical SEO Implementation

### Sitemap
- Dynamic sitemap (`/sitemap.xml`) includes all startup pages, blog posts, and **category pages**
- Category pages get priority 0.7 (between homepage 1.0 and blog 0.5)
- Updated daily via the server endpoint

### Robots.txt
- Allows all crawlers
- Points to sitemap location
- Blocks low-value parameter URLs

### Deep links and the 4xx check
- Every route the site links to must exist as a prerendered file. `/login` and
  `/launch/submit` are linked from the header and every launch/blog CTA, so
  `scripts/prerender.mjs` writes them as `noindex, follow` shells — a linked
  route with no file is a 404 the site publishes about itself.
- `scripts/audit-links.mjs` (part of `npm run build`) fails the build when any
  internal `<a href>` has neither a prerendered page nor a static file behind it.
  `/admin` and `/launch/<id>` are the only client-only routes it exempts.
- Host rewrites must never point at a `.html` file: `vercel.json` sets
  `cleanUrls: true`, so `/index.html` answers with a 308 and the rewrite resolves
  to `NOT_FOUND`. Rewrite to the page's clean path (e.g. `/launch`) instead, and
  keep the fallback scoped to real SPA routes rather than `/(.*)`.

### IndexNow
- `npm run submit:indexnow` re-pings every public URL.
- `npm run submit:indexnow:changed` pings only what the deploy changed: it diffs
  `startups.json` against the base commit for added/edited profiles and maps
  changed posts and layout files to their URLs. Use it after a deploy so the
  "changed pages not submitted to IndexNow" audit flag stays clear.
- `--dry-run` prints the URL list without sending; `INDEXNOW_BASE` overrides the
  base commit (default `HEAD~1`).

### Core Web Vitals
- Lazy-loaded images
- Minimal JavaScript for category pages
- Fast server response times with caching headers

### Pagination
- Self-referencing canonicals on paginated pages
- Crawlable anchor links between pages
- No infinite scroll without URL updates

---

## 4. Structured Data Schema

### Category Pages
```json
{
  "@context": "https://schema.org",
  "@type": ["CollectionPage", "ItemList"],
  "name": "Category Name Startups",
  "description": "Browse our directory of Category Name startups...",
  "url": "https://startupwiki.com/category/slug",
  "breadcrumb": {
    "@type": "BreadcrumbList",
    "itemListElement": [
      { "@type": "ListItem", "position": 1, "name": "Home", "item": "https://startupwiki.com/" },
      { "@type": "ListItem", "position": 2, "name": "Category Name", "item": "https://startupwiki.com/category/slug" }
    ]
  },
  "itemListElement": [
    { "@type": "ListItem", "position": 1, "item": { "@type": "Organization", "name": "Startup Name", "url": "https://startupwiki.com/startup/id" } }
  ]
}
```

### Startup Profile Pages
```json
{
  "@context": "https://schema.org",
  "@type": "Organization",
  "name": "Startup Name",
  "description": "...",
  "foundingDate": "YYYY",
  "location": "City, Country",
  "industry": "Category",
  "mainEntityOfPage": { "@type": "WebPage", "@id": "https://startupwiki.com/startup/id" }
}
```

### Blog Posts
```json
{
  "@context": "https://schema.org",
  "@type": "BlogPosting",
  "headline": "Post Title",
  "description": "...",
  "datePublished": "YYYY-MM-DD",
  "url": "https://startupwiki.com/blog/slug"
}
```

---

## 5. Content Strategy

### Category Content
Each category page includes:
- **Above grid (150-300 words)**: Category definition, what to look for, key players
- **Below grid (400-800 words)**: Buying guide, comparison table, FAQ section
- **FAQ section**: 5-8 questions with FAQPage schema markup

### Blog Content
Each blog post should:
- Target a specific keyword with search volume
- Include 1-2 contextual links to relevant category pages
- Use descriptive anchor text (e.g., "explore AI startups in our directory")
- Be at least 800 words for in-depth topics

### Internal Link Network
```
Homepage
  ├── Top Categories (1 click)
  │   ├── AI & Machine Learning (/category/ai-machine-learning)
  │   ├── FinTech (/category/fintech)
  │   ├── Biotech (/category/biotech-life-sciences)
  │   ├── Cybersecurity (/category/cybersecurity)
  │   ├── CleanTech (/category/cleantech-climate)
  │   └── ... (12 categories total)
  │       ├── Startup Profiles (2-3 clicks)
  │       └── Blog Posts (with contextual links back)
  ├── About (/about)
  ├── Blog (/blog)
  └── API Docs (/api-docs)
```

---

## 6. Performance Monitoring

### Key Metrics to Track
| Metric | Tool | Frequency |
|--------|------|-----------|
| Keyword Rankings (category pages) | Google Search Console, Ahrefs | Weekly |
| Organic Traffic per Category | Google Analytics | Weekly |
| Referring Domains per Category URL | Ahrefs, Semrush | Monthly |
| CTR from SERP | Google Search Console | Weekly |
| Core Web Vitals | PageSpeed Insights | Monthly |
| AI Overview Citations | Otterly, AthenaHQ | Monthly |

### Benchmarks
- Category pages should capture 3-5x more organic revenue than individual startup profiles
- 150-300 words of unique intro content ranks 2.7x higher than product-grid-only pages
- BreadcrumbList schema lifts CTR by 5-12%

---

## 7. Implementation Log

### Completed
- [x] Created SEO.md documentation
- [x] Added `/category/:slug` routes to React Router
- [x] Created category page component with full SEO meta tags
- [x] Added BreadcrumbList, ItemList, CollectionPage schema markup
- [x] Added 150-300 word intro content above the grid
- [x] Added 400-800 word editorial content below the grid
- [x] Added FAQ section with FAQPage schema
- [x] Added category pages to prerendering script
- [x] Added category pages to sitemap (both static and dynamic)
- [x] Updated robots.txt
- [x] Added category links to startup profiles
- [x] Added category links in navigation
- [x] Added internal links from blog posts to categories

### In Progress
- [ ] Writing unique category descriptions for all 12 categories
- [ ] Adding FAQ content per category

### Planned
- [ ] Resource page outreach for backlinks
- [ ] Creating data study content for digital PR
- [ ] Setting up rank tracking for category keywords
- [ ] Monitoring AI overview citations

---

## 8. Category-to-Slug Mapping

| Category Name | URL Slug |
|---------------|----------|
| AI & Machine Learning | ai-machine-learning |
| Cloud & Infrastructure | cloud-infrastructure |
| Developer Tools | developer-tools |
| Biotech & Life Sciences | biotech-life-sciences |
| Aerospace & Defense | aerospace-defense |
| Robotics & Automation | robotics-automation |
| FinTech | fintech |
| Cybersecurity | cybersecurity |
| HR & Productivity | hr-productivity |
| Creative & Design Tools | creative-design-tools |
| CleanTech & Climate | cleantech-climate |
| Quantum Computing | quantum-computing |

---

## 9. Category Page Content Templates

### Title Tag Template
```
{Category Name} Startups - StartupWiki Directory
```

### Meta Description Template
```
Browse our directory of {category name} startups. AI-researched profiles with funding data, financial metrics, competitive analysis, and more.
```

### H1 Template
```
{Category Name} Startups Directory
```

### Breadcrumb Template
```
Home > {Category Name}
```

### Schema Types Used
- `BreadcrumbList` — every category page
- `ItemList` — every category page (describes startup list)
- `CollectionPage` — every category page
- `FAQPage` — category pages with FAQ sections
- `Organization` — startup profile pages
- `BlogPosting` — blog post pages
- `WebSite` — homepage
