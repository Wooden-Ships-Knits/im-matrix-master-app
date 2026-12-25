/**
 *   npm run i18n              what has no translation yet, by file
 *   npm run i18n -- --all     every text the build finds, as JSON
 *
 * Also names the entries of id.js that no screen uses any more, and fails
 * on one whose {0} has no value behind it.
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import babel from '@babel/core';
import plugin from './plugin.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const texts = () => {
  const found = new Map();
  const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).forEach((e) => {
    const f = path.join(d, e.name);
    if (e.isDirectory()) return walk(f);
    if (!/\.jsx?$/.test(e.name)) return undefined;
    babel.transformSync(fs.readFileSync(f, 'utf8'), {
      filename: f, configFile: false, babelrc: false, code: false,
      parserOpts: { plugins: ['jsx'] },
      plugins: [[plugin, { report: (key, file, kind, line) => {
        const r = found.get(key) || { key, kinds: new Set(), at: new Set() };
        r.kinds.add(kind); r.at.add(`${path.relative(path.join(root, 'src'), file)}:${line}`);
        found.set(key, r);
      } }]],
    });
    return undefined;
  });
  walk(path.join(root, 'src'));
  return [...found.values()].map((r) => ({ key: r.key, kinds: [...r.kinds], at: [...r.at] }));
};

const run = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (run && process.argv.includes('--all')) {
  console.log(JSON.stringify(texts()));
} else if (run) {
  const { default: id, SERVER = {}, KEEP = [] } = await import('../src/i18n/id.js');
  const all = texts(); const known = new Set(all.map((x) => x.key));
  const keep = new Set(KEEP);
  const missing = all.filter((x) => !(x.key in id) && !keep.has(x.key));
  const byFile = {};
  for (const m of missing) (byFile[m.at[0].split(':')[0]] ??= []).push(m);
  for (const [f, list] of Object.entries(byFile)) {
    console.log(`\n${f}`);
    for (const m of list) console.log(`  ${m.at[0].split(':')[1]}: ${m.key}`);
  }
  const unused = Object.keys(id).filter((k) => !known.has(k));
  if (unused.length) console.log(`\nNo longer on any screen:\n  ${unused.join('\n  ')}`);
  const holes = (s) => new Set(s.match(/\{\d+\}/g) || []);
  const bad = Object.entries({ ...id, ...SERVER })
    .filter(([k, v]) => [...holes(v)].some((h) => !holes(k).has(h)));
  if (bad.length) console.log(`\nA {number} that the English does not have:\n  ${bad.map(([k]) => k).join('\n  ')}`);
  console.log(`\n${all.length - missing.length} of ${all.length} texts are translated or kept in English on purpose; ${missing.length} are not.`);
  if (bad.length) process.exitCode = 1;
}
