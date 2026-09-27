import { readFileSync } from 'node:fs';
const arr = JSON.parse(readFileSync('startups.json', 'utf8'));
const names = arr.map((s) => s.name || '').filter(Boolean);
const candidates = ['cerebras', 'convex', 'bun', 'railway', 'tavily', 'mistral', 'cloudflare', 'fly', 'prisma', 'vite', 'astro', 'deno', 'polar'];
for (const c of candidates) {
  const hits = names.filter((n) => n.toLowerCase().includes(c));
  console.log(`${c}: ${hits.length ? hits.join(' | ') : 'ABSENT'}`);
}
console.log('Total:', names.length);
console.log('Sample names:', names.slice(0, 40).join(', '));
