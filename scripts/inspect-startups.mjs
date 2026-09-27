import { readFileSync } from 'node:fs';

const raw = readFileSync('startups.json', 'utf8');
const data = JSON.parse(raw);
console.log('Top-level type:', Array.isArray(data) ? 'array' : typeof data);
if (!Array.isArray(data)) {
  console.log('Top-level keys:', Object.keys(data).slice(0, 30));
  console.log('Meta:', JSON.stringify(Object.fromEntries(Object.entries(data).filter(([k]) => k !== 'startups' && k !== 'companies').map(([k, v]) => [k, Array.isArray(v) ? `array(${v.length})` : v])).slice(0, 20), null, 2));
}
const arr = Array.isArray(data) ? data : (data.startups || data.companies || []);
console.log('Number of entries:', arr.length);
if (arr.length > 0) {
  console.log('First entry keys:', Object.keys(arr[0]));
  console.log('First entry sample:', JSON.stringify(arr[0], null, 2).slice(0, 1500));
}

const wanted = ['Hugging Face', 'HuggingFace', 'Cursor', 'Anysphere', 'Lovable', 'ElevenLabs', 'Perplexity', 'DeepSeek', 'Mistral', 'Grok', 'xAI', 'OpenAI', 'Anthropic', 'Midjourney', 'Runway', 'Suno', 'Replit', 'Vercel', 'Supabase', 'Polar', 'Resend', 'Clerk', 'Neon', 'Convex', 'LangChain', 'Ollama', 'Together AI', 'Groq', 'Fireworks AI', 'Modal', 'Baseten', 'Cerebras', 'Exa', 'Tavily', 'Browserbase', 'Firecrawl', 'Sentry', 'Prisma', 'Drizzle', 'tRPC', 'Zod', 'Vite', 'Astro', 'Remix', 'Svelte', 'Bun', 'Deno', 'Cloudflare', 'Fly.io', 'Railway', 'Render'];
for (const name of wanted) {
  const hits = arr.filter((s) => s.name && s.name.toLowerCase() === name.toLowerCase());
  console.log(`${name}: ${hits.length === 0 ? 'MISSING' : 'present (' + hits.length + ')'}`);
}
