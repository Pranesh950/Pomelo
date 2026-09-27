import { readFileSync, writeFileSync } from 'node:fs';

const raw = readFileSync('startups.json', 'utf8');
const data = JSON.parse(raw);
const arr = Array.isArray(data) ? data : (data.startups || data.companies || []);

for (const name of ['Hugging Face', 'Resend', 'Lovable']) {
  const hit = arr.find((s) => s.name?.toLowerCase() === name.toLowerCase());
  if (hit) {
    writeFileSync(`scripts/example-${name.replace(/\s+/g, '-').toLowerCase()}.json`, JSON.stringify(hit, null, 2));
    console.log(`Saved ${name} (id=${hit.id}) with keys: ${Object.keys(hit).join(', ')}`);
  }
}
