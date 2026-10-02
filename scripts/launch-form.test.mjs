import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';

const source = fs.readFileSync(new URL('../src/components/LaunchSubmissionForm.tsx', import.meta.url), 'utf8');
const parsed = ts.createSourceFile('form.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
const names = new Set(['CATEGORIES', 'emptyForm', 'DESCRIPTION_MAX', 'PRODUCT_NAME_MAX', 'GATE_LAUNCHES_SHOWN']);
const isolated = parsed.statements.filter(node =>
  (ts.isFunctionDeclaration(node) && ['validateLaunchStep', 'withHttps', 'randomSample'].includes(node.name?.text)) ||
  (ts.isVariableStatement(node) && node.declarationList.declarations.some(item => names.has(item.name.getText(parsed))))
).map(node => node.getText(parsed).replace(/^export /, '')).join('\n');
const context = vm.createContext({ URL, MARKETING_CATEGORIES: ['None'], Math });
vm.runInContext(ts.transpileModule(isolated, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.None } }).outputText, context);
const validate = context.validateLaunchStep;
const form = { websiteUrl: 'example.com', productName: 'Example', category: 'Developer Tools', tagline: 'A helpful tool', about: 'Helps developers ship.', logoUrl: '', marketingToolCategory: 'None' };

test('valid basics accept bare domains and boundary-length names', () => {
  assert.equal(validate(0, form, false), '');
  assert.equal(validate(0, { ...form, productName: 'x'.repeat(120) }, false), '');
});
test('Next rejects long names, missing categories and invalid public URLs', () => {
  assert.match(validate(0, { ...form, productName: 'x'.repeat(121) }, false), /121\/120/);
  assert.match(validate(0, { ...form, category: '' }, false), /category/);
  for (const websiteUrl of ['http://localhost', 'https://192.168.1.1', 'not a url', 'ftp://example.com']) {
    assert.match(validate(0, { ...form, websiteUrl }, false), /valid public website/);
  }
});
test('copy validation catches typed and autofilled over-limit text before images', () => {
  assert.match(validate(1, { ...form, tagline: 'x'.repeat(61) }, false), /61\/60/);
  assert.match(validate(1, { ...form, about: 'x'.repeat(301) }, false), /301\/300/);
  assert.match(validate(1, { ...form, tagline: ' ' }, false), /Add a tagline/);
  assert.match(validate(1, { ...form, about: ' ' }, false), /Add a description/);
  assert.equal(validate(1, { ...form, tagline: 'x'.repeat(60), about: 'x'.repeat(300) }, false), '');
});
test('optional visuals can be skipped but processing cannot; badge required at launch', () => {
  assert.equal(validate(2, form, false), '');
  assert.match(validate(2, form, false, true), /still processing/);
  assert.match(validate(3, form, false), /Verify/);
  assert.equal(validate(3, form, true), '');
});
test('gate samples two distinct projects without mutating the board; tiny boards work', () => {
  const board = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
  const original = [...board];
  const sample = context.randomSample(board, 2);
  assert.equal(sample.length, 2);
  assert.equal(new Set(sample.map(project => project.id)).size, 2);
  assert.deepEqual(board, original);
  assert.equal(context.randomSample([board[0]], 2).length, 1);
  assert.equal(context.randomSample([], 2).length, 0);
});
