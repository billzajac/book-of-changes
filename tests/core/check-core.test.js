// The core boundary: no core file imports pack code or names a text; no innerHTML in app/js.
// This file is exempt from the word rules: it must spell out the words it tests for.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { checkCore, isCore, repoFiles } from '../../scripts/check-core.mjs';
import { readApp } from '../../scripts/build-precache.mjs';

const one = (path, src) => checkCore([{ path, src }], { app: 'changes' });

test('the core paths are the documented ones', () => {
  for (const p of ['app/js/core/ui.js', 'app/css/core.css', 'app/sw.js', 'worker/index.js', 'worker/sync.js', 'worker/analytics.js', 'worker/body.js', 'worker/analytics-schema.sql',
    'scripts/check-core.mjs', 'scripts/build-precache.mjs', 'scripts/core/lib.mjs', 'scripts/core/report.sh', 'scripts/core/vendor.py', 'tests/core/helpers/fake-d1.js']) assert.ok(isCore(p), p);
  for (const p of ['worker/pack.js', 'app/js/text/pack.js', 'app/js/app.js', 'app/css/app.css', 'scripts/build-text.mjs', 'tests/journal.test.js', 'wrangler.jsonc']) assert.ok(!isCore(p), p);
});

test('a core file that imports the pack fails', () => {
  assert.equal(one('app/js/core/a.js', "import { PACK } from '../text/pack.js';").length, 1);
});

test('a core file that names the text fails', () => {
  assert.equal(one('app/js/core/a.js', '// one hexagram').length, 1);
  assert.equal(one('app/js/core/a.js', "const c = '易';").length, 1);
});

test('names left over from the Tao app fail', () => {
  for (const src of ["const k = 'tao.vid';", 'env.tao_sync', "const c = '__Host-tao_s';", "const o = 'https://tao.tensor.group';"]) assert.ok(one('worker/sync.js', src).length >= 1, src);
});

test("the pack's app id in a quoted core string fails", () => {
  assert.equal(one('app/sw.js', 'const CACHE = `changes-${VERSION}`;').length, 1);
  assert.equal(one('app/sw.js', '// changes in the list').length, 0);
});

test('the generated precache block in sw.js may name the app; the same string outside it fails', () => {
  const block = "// <precache>\nconst APP = 'changes';\nconst FILES = [\n \"./\"\n];\n// </precache>\n";
  assert.deepEqual(one('app/sw.js', `${block}const CACHE = \`\${APP}-\${VERSION}\`;`), []);
  assert.equal(one('app/sw.js', `${block}const OLD = 'changes';`).length, 1);
  assert.equal(one('app/js/core/a.js', block).length, 1); // only sw.js has a generated block
});

test('core worker and script files import core files only', () => {
  assert.equal(one('worker/sync.js', "import x from './pack.js';").length, 1);
  assert.equal(one('worker/index.js', "import { makeSyncApi } from './sync.js';").length, 0);
  assert.equal(one('scripts/core/a.mjs', "import { embed } from '../../app/js/core/search.js';").length, 0);
  assert.equal(one('scripts/core/a.mjs', "import x from '../build-search.mjs';").length, 1);
  assert.equal(one('scripts/core/a.mjs', "import x from '../../app/js/text/sections.js';").length, 1);
});

test('dynamic imports, side-effect imports, and importScripts are checked too; packages pass', () => {
  assert.equal(one('app/js/core/a.js', "const m = await import('../views/x.js');").length, 1);
  assert.equal(one('app/js/core/a.js', "import '../text/pack.js';").length, 1);
  assert.equal(one('app/sw.js', "importScripts('js/core/sw-range.js');").length, 0); // resolved against app/
  assert.equal(one('app/sw.js', "importScripts('js/text/x.js');").length, 1);
  assert.equal(one('worker/sync.js', "import { verify } from '@simplewebauthn/server';\nimport { readFileSync } from 'node:fs';").length, 0);
});

test('innerHTML anywhere under app/js fails', () => {
  assert.equal(one('app/js/views/x.js', 'el.innerHTML = s;').length, 1);
});

test('repoFiles scans every core file and every pack page script, and nothing else', () => {
  // A made-up pack, so the test holds for any text: its views and text code are not core, and still scanned.
  const dir = mkdtempSync(join(tmpdir(), 'core-'));
  const files = {
    'app/js/core/a.js': '', 'app/js/views/page.js': 'el.innerHTML = s;', 'app/js/text/pack.js': '', 'app/js/app.js': '', 'app/sw.js': '',
    'app/css/core.css': '', 'app/css/app.css': '', 'worker/index.js': '', 'worker/pack.js': '', 'scripts/core/a.mjs': '', 'scripts/build-x.mjs': '',
    'tests/core/a.test.js': '', 'tests/x.test.js': '', 'app/js/node_modules/p/index.js': 'el.innerHTML = s;', 'app/js/.hidden.js': '',
  };
  for (const [f, src] of Object.entries(files)) { mkdirSync(dirname(join(dir, f)), { recursive: true }); writeFileSync(join(dir, f), src); }
  const scanned = repoFiles(pathToFileURL(`${dir}/`));
  assert.deepEqual(scanned.map((f) => f.path).sort(),
    ['app/css/core.css', 'app/js/app.js', 'app/js/core/a.js', 'app/js/text/pack.js', 'app/js/views/page.js', 'app/sw.js', 'scripts/core/a.mjs', 'tests/core/a.test.js', 'worker/index.js']);
  assert.deepEqual(checkCore(scanned, { app: 'myapp' }), ['app/js/views/page.js: uses innerHTML'], 'a pack page is checked for innerHTML');
});

test('the repository passes', () => {
  const root = new URL('../../', import.meta.url);
  const app = readApp(readFileSync(new URL('app/index.html', root), 'utf8'));
  const files = repoFiles(root);
  for (const p of ['app/sw.js', 'app/js/core/journal.js', 'app/js/app.js', 'scripts/check-core.mjs', 'tests/core/check-core.test.js']) assert.ok(files.some((f) => f.path === p), `scans ${p}`);
  assert.deepEqual(checkCore(files, { app }), []);
});
