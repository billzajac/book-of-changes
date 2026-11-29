// The site has no italics: no CSS font-style italic, no italic font, no <i> or <em> built in a view.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const walk = (dir, ext) => readdirSync(dir, { withFileTypes: true }).flatMap((d) => {
  const p = join(dir, d.name);
  return d.isDirectory() ? walk(p, ext) : ext.some((e) => p.endsWith(e)) ? [p] : [];
});
const root = new URL('../app/', import.meta.url).pathname;

test('no italic under app/js or app/css', () => {
  const bad = [];
  for (const f of walk(join(root, 'js'), ['.js']).concat(walk(join(root, 'css'), ['.css']))) {
    const t = readFileSync(f, 'utf8');
    if (/italic|oblique/i.test(t)) bad.push(`${f}: italic`);
    if (/\bh\(\s*['"](i|em|cite)['"]/.test(t)) bad.push(`${f}: h('i'/'em'/'cite')`);
    if (/<(i|em|cite)[\s>]/.test(t)) bad.push(`${f}: <i> or <em>`);
  }
  assert.deepEqual(bad, []);
});

test('the italic font is not shipped (so not precached) and the page asks for none', () => {
  assert.ok(!existsSync(join(root, 'fonts/ebgaramond-italic.woff2')));
  assert.ok(!/italic/i.test(readFileSync(join(root, 'index.html'), 'utf8')));
});
