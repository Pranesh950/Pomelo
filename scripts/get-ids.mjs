import { readFileSync } from 'node:fs';
const arr = JSON.parse(readFileSync('startups.json', 'utf8'));
const want = ['Supabase', 'Vercel', 'Render', 'Resend', 'Replicate', 'Modal', 'Browserbase', 'Firecrawl', 'Exa', 'Perplexity', 'Together AI', 'Groq', 'OpenAI', 'Anthropic', 'Deno', 'PlanetScale', 'Neon', 'Clerk', 'LangChain', 'Firebase', 'Google', 'Heroku', 'Cloudflare', 'Netlify', 'Retool', 'Cursor', 'Lovable', 'Stripe', 'Docker', 'E2B'];
for (const w of want) {
  const hit = arr.find((s) => (s.name || '').toLowerCase() === w.toLowerCase());
  if (hit) console.log(`${w} -> ${hit.id}`);
  else console.log(`${w} -> (none)`);
}
// any deno/node related
const rx = /deno|node|firebase|heroku|netlify|koyeb|northflank/i;
arr.filter(s => rx.test(s.name || '')).slice(0, 20).forEach(s => console.log('match:', s.name, '->', s.id));
