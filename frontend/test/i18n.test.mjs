/**
 * Bahasa Indonesia: what the build marks, what the dictionary may hold.
 *
 *   npm run test:i18n        (in frontend/, where node_modules is)
 *
 * Unlike sheet.test.mjs this one needs @babel/core, because the marking IS a
 * build step.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import babel from '@babel/core';
import plugin from '../i18n/plugin.mjs';
import { texts } from '../i18n/list.mjs';
import id, { SERVER, KEEP } from '../src/i18n/id.js';
import { t, tx, patternOf, pickLang } from '../src/i18n/index.js';

const build = (code, filename = '/app/src/pages/X.jsx') => babel.transformSync(code, {
  filename, configFile: false, babelrc: false,
  parserOpts: { plugins: ['jsx'] }, plugins: [plugin],
}).code;

test('text between tags is one sentence, values and tags included', () => {
  assert.match(build('const A = () => <p>Hello {n} in <b>{s}</b></p>;'), /_tx\("Hello \{0\} in \{1\}", n, <b>\{s\}<\/b>\)/);
});

test('attributes a person reads are marked, and the others are not', () => {
  const out = build('const A = () => <i title="Save it" className="card pad" data-x="Save it" />;');
  assert.match(out, /title=\{_t\("Save it"\)\}/);
  assert.match(out, /className="card pad" data-x="Save it"/);
});

test('a comparison, a key and a request are left alone', () => {
  const src = "const f = (r) => { if (r === 'No collection') request('/api/x y'); return { key: 'a b' }; };";
  assert.doesNotMatch(build(src), /_t\(/);
});

test('a list at the top of a file is read when it is drawn', () => {
  assert.match(build("export const B = [{ key: 'a', label: 'New season' }];"), /get label\(\)/);
});

test('a sum before a string stays a sum', () => {
  assert.match(build("const f = (a, b) => a + b + ' styles left';"), /_t\("\{0\} styles left", a \+ b\)/);
});

test('the workbook’s headings are never touched', () => {
  assert.doesNotMatch(build("const c = { label: 'Style name' };", '/app/src/imsheet.js'), /i18n/);
});

test('in English every text reads as it was written', () => {
  assert.equal(t(' of {0} styles', 3), ' of 3 styles');
  assert.equal(t('{0}', null), 'null');           // as a template literal does
  assert.equal(tx('{0} styles{1}', 3, false), '3 styles');  // as React does
});

test('a message from the server is matched whole, values kept', () => {
  const { match, order } = patternOf('{0} already has a style called {1}');
  assert.deepEqual(match.exec('F27 already has a style called MAUI').slice(1), ['F27', 'MAUI']);
  assert.deepEqual(order, [0, 1]);
  assert.equal(match.exec('F27 already has it'), null);
});

test('no translation uses a value the English does not have', () => {
  const holes = (s) => new Set(s.match(/\{\d+\}/g) || []);
  for (const [k, v] of Object.entries({ ...id, ...SERVER })) {
    for (const h of holes(v)) assert.ok(holes(k).has(h), `${h} in: ${k}`);
  }
});

test('words that are saved or compared are not in the dictionary', () => {
  for (const k of ['sales history', 'No collection', 'Lebar / Width', 'Tinggi / Length',
    'empty', 'SY ONLY', '000 ONLY', 'BOTH', 'error', 'success', 'what it is']) {
    assert.ok(!(k in id), k);
  }
});

test('every entry is still on a screen, and none is listed twice over', () => {
  const now = new Set(texts().map((x) => x.key));
  assert.deepEqual(Object.keys(id).filter((k) => !now.has(k)), []);
  assert.deepEqual(KEEP.filter((k) => k in id), []);
});

test('anything but a language this app has is English', () => {
  assert.equal(pickLang('fr'), 'en');
  assert.equal(pickLang(null), 'en');
  assert.equal(pickLang('id'), 'id');
});
