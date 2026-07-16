import http from 'http';
import fs from 'fs';
import path from 'path';

const STARTUPS_FILE = path.join(process.cwd(), 'startups.json');
const PORT = 3000;
const CONCURRENCY = 2;
const YC_CONTEXT = "This is a Y Combinator (YC) company. Keep that in mind for research — for example, when searching for information about this company, add 'YC' or 'Y Combinator' to your search queries to find more relevant results.";

const genNames = [
  "Amplitude","Segment","Heap","Mixpanel","Datost","Netter","Constellation Space",
  "Laurence","DiligenceSquared","Bron","Pleom","Foresight","Fulcrum","Theora",
  "Tesora","OnDeck AI","Lotas","Preseen","Labric","BitBoard","nao Labs","Roark",
  "Artificial Societies","Lopus","Zeit AI","Sharpe","Overstand Labs","MinusX",
  "kater.ai","BetterBasket","Voicepanel","PandasAI","Keystroke","GetCrux"
];

function makeRequest(method, ep, body, timeoutMs = 300000) {
  return new Promise((resolve, reject) => {
    const opts = { hostname: 'localhost', port: PORT, path: ep, method, headers: { 'Content-Type': 'application/json' } };
    const req = http.request(opts, (res) => {
      let data = '';
      res.on('data', c => data += c);
      res.on('end', () => {
        try { resolve({ status: res.statusCode, body: JSON.parse(data) }); }
        catch { resolve({ status: res.statusCode, body: data }); }
      });
    });
    req.setTimeout(timeoutMs, () => { req.destroy(); reject(new Error('timeout')); });
    req.on('error', reject);
    req.write(JSON.stringify(body));
    req.end();
  });
}

async function poll(ms = 15000) {
  const start = Date.now();
  while (Date.now() - start < ms) {
    try { await makeRequest('GET', '/', null, 2000); return; }
    catch { await new Promise(r => setTimeout(r, 500)); }
  }
  throw new Error('Cannot reach server');
}

async function main() {
  await poll();
  console.log('Server reachable\n');

  let startups;
  try { startups = JSON.parse(fs.readFileSync(STARTUPS_FILE, 'utf-8')); } catch { startups = []; }

  const todo = genNames
    .map(n => ({ name: n, s: startups.find(x => x.name === n) }))
    .filter(x => x.s && x.s.id);

  console.log(`Running improve pipeline for ${todo.length} companies (2x parallel)\n`);

  for (let i = 0; i < todo.length; i += CONCURRENCY) {
    const chunk = todo.slice(i, i + CONCURRENCY);
    const results = await Promise.allSettled(chunk.map(({ name, s }, ci) => {
      process.stdout.write(`[${i + ci + 1}/${todo.length}] ${name}... `);
      return makeRequest('POST', `/api/startups/${s.id}/improve`, { context: YC_CONTEXT })
        .then(r => {
          if (r.status === 200 && r.body?.updated) {
            console.log(`✓ ${r.body.summary || ''}`);
            return true;
          }
          console.log(`FAIL(${r.status})`);
          return false;
        })
        .catch(e => {
          console.log(`ERR(${e.message.slice(0, 60)})`);
          return false;
        });
    }));
  }

  console.log('\n=== IMPROVE PIPELINE DONE ===');
}

main().catch(e => { console.error(e); process.exit(1); });
