import { fork } from 'child_process';
import http from 'http';
import fs from 'fs';
import path from 'path';

const PROGRESS_FILE = path.join(process.cwd(), 'batch-progress.json');
const STARTUPS_FILE = path.join(process.cwd(), 'startups.json');
const PORT = 3001; // Use different port to avoid conflicts
const CONCURRENCY = 2;

const companies = [
  "Amplitude","Segment","Heap","Mixpanel","Datost","Netter","Constellation Space",
  "Laurence","DiligenceSquared","Bron","Pleom","Foresight","Fulcrum","Theora",
  "Tesora","OnDeck AI","Lotas","Preseen","Labric","BitBoard","nao Labs","Roark",
  "Artificial Societies","Lopus","Zeit AI","Sharpe","Overstand Labs","MinusX",
  "GetCrux","kater.ai","BetterBasket","Voicepanel","PandasAI","Keystroke","Upsolve AI",
  "Orbio Earth","Menza","Outset","Revamp","Poll Everywhere","Mantys","Honeydew",
  "Sherloq","FactIQ","Rollstack","Findly","NewsCatcher","Trackingplan","SmartHelio",
  "Livedocs","Cotera","Siftly","Armilla AI","Elementary","PromptLoop","Redbird",
  "GrowthBook","Datlo","Evidence","Shape","Evidently AI","Whaly","GetDot","Enso",
  "Secoda","Varos","Prequel","Bluelight","Mito","Lightdash","Datafold","College Pulse",
  "Worklytics","Thematic","PostHog","Quill","Basedash","Explo","Polytomic",
  "Meridian Industries","PredictLeads","Avo","Pave","Pagelever","Second Measure",
  "Smarking","Freshplum","Hublo","Framed Data","GrepData","Scuba","Statwing",
  "Deasy Labs","PeerDB","OpenInt","Muffin Data","Helicone","Brewit","Vizzly",
  "HypaHub","Sarus","Cloudthread","Trendpop","HyperGlue","Jitsu","Dataform",
  "Chartio","Custora","Chaos Genius","Memfault","Askdata","Hiptype","Canopy Labs",
  "Infogami","Quary","Vizly","Turntable","CreatorML","ilumadata","Patterns",
  "Data Marketplace","June","Tydo","Anasen","Orbiter","Lantern","Interstate Analytics"
];

function loadProgress() {
  try { return JSON.parse(fs.readFileSync(PROGRESS_FILE, 'utf-8')); }
  catch { return { generated: [], improved: [], updated: [] }; }
}
function saveProgress(p) {
  fs.writeFileSync(PROGRESS_FILE, JSON.stringify(p, null, 2));
}

function makeRequest(method, endpoint, body, timeoutMs = 300000) {
  return new Promise((resolve, reject) => {
    const opts = {
      hostname: 'localhost',
      port: PORT,
      path: endpoint,
      method,
      headers: { 'Content-Type': 'application/json' },
    };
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

async function waitForServer(ms = 15000) {
  const start = Date.now();
  while (Date.now() - start < ms) {
    try {
      await makeRequest('GET', '/', {}, 2000);
      return true;
    } catch { await new Promise(r => setTimeout(r, 500)); }
  }
  throw new Error('Server did not start');
}

async function generate(name, idx, total) {
  console.log(`[G ${idx+1}/${total}] ${name}...`);
  try {
    const res = await makeRequest('POST', '/api/startups', { name, industry: 'Analytics', tagline: '' });
    if (res.status === 200 || res.status === 201) {
      const id = res.body?.id || res.body?.startup?.id || null;
      if (id) {
        console.log(`   ✓ ${name} -> ${id}`);
        return { name, id };
      }
      // Try to find in startups.json
      const list = JSON.parse(fs.readFileSync(STARTUPS_FILE, 'utf-8'));
      const s = list.find(x => x.name === name);
      if (s) {
        console.log(`   ✓ ${name} -> ${s.id}`);
        return { name, id: s.id };
      }
      console.log(`   ✓ ${name} (no id found)`);
      return { name, id: null };
    }
    console.log(`   ✗ ${name}: ${res.status}`);
    return null;
  } catch (e) {
    console.log(`   ✗ ${name}: ${e.message}`);
    return null;
  }
}

async function improve(id, name, idx, total) {
  console.log(`  [I ${idx+1}/${total}] ${name}...`);
  try {
    const res = await makeRequest('POST', `/api/startups/${id}/improve`, {}, 300000);
    if (res.status === 200) { console.log(`   ✓ ${name}`); return true; }
    console.log(`   ✗ ${name}: ${res.status}`);
    return false;
  } catch (e) { console.log(`   ✗ ${name}: ${e.message}`); return false; }
}

async function update(id, name, idx, total) {
  console.log(`  [U ${idx+1}/${total}] ${name}...`);
  try {
    const res = await makeRequest('POST', `/api/startups/${id}/update`, {}, 300000);
    if (res.status === 200) { console.log(`   ✓ ${name}`); return true; }
    console.log(`   ✗ ${name}: ${res.status}`);
    return false;
  } catch (e) { console.log(`   ✗ ${name}: ${e.message}`); return false; }
}

async function processConcurrently(items, fn, label, progressKey) {
  const progress = loadProgress();
  const remaining = items.filter(n => !(progress[progressKey] || []).includes(n));
  if (remaining.length === 0) { console.log(`\n=== ${label}: all done ===`); return; }
  console.log(`\n=== ${label}: ${remaining.length} remaining ===\n`);
  for (let i = 0; i < remaining.length; i += CONCURRENCY) {
    const chunk = remaining.slice(i, i + CONCURRENCY);
    const results = await Promise.allSettled(
      chunk.map((item, ci) => fn(item, i + ci, remaining.length))
    );
    const p = loadProgress();
    for (let ri = 0; ri < results.length; ri++) {
      if (results[ri].status === 'fulfilled' && results[ri].value) {
        const item = chunk[ri];
        if (!p[progressKey].includes(item)) p[progressKey].push(item);
      }
    }
    saveProgress(p);
  }
}

async function main() {
  console.log('Starting server...');
  const serverProc = fork(path.join(process.cwd(), 'server.ts'), [], {
    env: { ...process.env, PORT: String(PORT) },
    execArgv: ['--import', 'tsx'],
  });
  serverProc.on('exit', (code) => console.log(`Server exited with code ${code}`));
  
  await waitForServer();
  console.log(`Server ready on port ${PORT}\n`);

  // Phase 1: Generate
  await processConcurrently(companies, async (name, i, t) => {
    const r = await generate(name, i, t);
    return r !== null;
  }, 'GENERATION', 'generated');

  // Reload startups from file to get IDs
  let startups;
  try { startups = JSON.parse(fs.readFileSync(STARTUPS_FILE, 'utf-8')); } catch { startups = []; }

  // Phase 2: Improve
  const p = loadProgress();
  const improveList = p.generated.filter(n => {
    if (p.improved.includes(n)) return false;
    return startups.some(s => s.name === n && s.id);
  });
  if (improveList.length > 0) {
    await processConcurrently(improveList, async (name, i, t) => {
      const s = startups.find(x => x.name === name);
      if (!s || !s.id) return false;
      return improve(s.id, name, i, t);
    }, 'IMPROVEMENT', 'improved');
  }

  // Phase 3: Update
  const p2 = loadProgress();
  const updateList = p2.generated.filter(n => {
    if (p2.updated.includes(n)) return false;
    return startups.some(s => s.name === n && s.id);
  });
  if (updateList.length > 0) {
    await processConcurrently(updateList, async (name, i, t) => {
      const s = startups.find(x => x.name === name);
      if (!s || !s.id) return false;
      return update(s.id, name, i, t);
    }, 'UPDATE', 'updated');
  }

  console.log('\n=== ALL DONE ===');
  const final = loadProgress();
  console.log(`Generated: ${final.generated.length}/${companies.length}`);
  console.log(`Improved:  ${final.improved.length}/${companies.length}`);
  console.log(`Updated:   ${final.updated.length}/${companies.length}`);

  serverProc.kill();
}

main().catch(e => { console.error(e); process.exit(1); });
