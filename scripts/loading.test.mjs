import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';

// Exercise the actual loader in isolation, without mounting the app or Firebase.
const source = fs.readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8');
const parsed = ts.createSourceFile('App.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
const loaderSource = parsed.statements.filter(statement =>
  (ts.isFunctionDeclaration(statement) && statement.name?.text === 'loadFallbackStartups') ||
  (ts.isVariableStatement(statement) && statement.declarationList.declarations.some(
    declaration => declaration.name.getText(parsed) === 'fallbackStartupsPromise'
  ))
).map(statement => statement.getText(parsed)).join('\n');
assert.ok(loaderSource.includes('function loadFallbackStartups'));
const compiled = ts.transpileModule(loaderSource, {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.None },
}).outputText;

function createLoader(fetch) {
  const context = vm.createContext({ fetch, fallbackStartupsUrl: '/assets/startups-test.json' });
  vm.runInContext(compiled, context);
  return context.loadFallbackStartups;
}

test('concurrent fallback reads share one request and retain the complete data', async () => {
  const snapshot = JSON.parse(fs.readFileSync(new URL('../startups.json', import.meta.url), 'utf8'));
  let requests = 0;
  const load = createLoader(async url => {
    assert.equal(url, '/assets/startups-test.json');
    requests++;
    return { ok: true, json: async () => snapshot };
  });
  const first = load();
  assert.equal(load(), first);
  assert.deepEqual(await first, snapshot);
  assert.equal(await load(), snapshot);
  assert.equal(requests, 1);
});

test('a failed snapshot request can be retried', async () => {
  let requests = 0;
  const load = createLoader(async () => ++requests === 1
    ? { ok: false, status: 503 }
    : { ok: true, json: async () => [] });
  await assert.rejects(load(), /Snapshot returned 503/);
  assert.deepEqual(await load(), []);
  assert.equal(requests, 2);
});

test('production build preserves the full snapshot outside the entry JavaScript', {
  skip: !process.env.LOADING_BUILD_DIR,
}, () => {
  const assets = `${process.env.LOADING_BUILD_DIR}/assets`;
  const files = fs.readdirSync(assets);
  const snapshotFile = files.find(file => /^startups-.*\.json$/.test(file));
  assert.ok(snapshotFile, 'snapshot must be emitted as a separate cacheable asset');
  assert.deepEqual(
    JSON.parse(fs.readFileSync(`${assets}/${snapshotFile}`, 'utf8')),
    JSON.parse(fs.readFileSync(new URL('../startups.json', import.meta.url), 'utf8')),
  );
  const entry = files.find(file => /^index-.*\.js$/.test(file));
  assert.ok(entry);
  assert.ok(fs.statSync(`${assets}/${entry}`).size < 1_500_000, 'entry must not bundle the full database');
  for (const component of ['StartupArticle', 'BlogPost', 'BlogIndex', 'SubmissionForm', 'LaunchSubmissionForm', 'AdminDashboard']) {
    assert.ok(files.some(file => file.startsWith(`${component}-`) && file.endsWith('.js')), `${component} must be split out`);
  }
});

test('invalid snapshot data does not poison the cache', async () => {
  let requests = 0;
  const load = createLoader(async () => ({
    ok: true,
    json: async () => ++requests === 1 ? { error: 'unavailable' } : [],
  }));
  await assert.rejects(load(), /Invalid startup snapshot/);
  assert.deepEqual(await load(), []);
  assert.equal(requests, 2);
});
