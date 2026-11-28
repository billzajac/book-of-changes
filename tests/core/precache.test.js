// The precache list and block (scripts/build-precache.mjs), and the service worker that reads them.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdtempSync, mkdirSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { tmpdir } from 'node:os';
import vm from 'node:vm';
import { LAZY, listFiles, readApp, precacheBlock, build } from '../../scripts/build-precache.mjs';

const root = new URL('../../', import.meta.url);
const read = (p) => readFileSync(new URL(p, root), 'utf8');
const blockValues = (src) => new Function(`${src}\nreturn { APP, VERSION, MODEL_VERSION, SEARCH_VERSION, AUDIO_VERSION, ART_VERSION, FILES };`)();

function tree(files) {
  const dir = mkdtempSync(join(tmpdir(), 'precache-'));
  for (const [f, body] of Object.entries(files)) { mkdirSync(dirname(join(dir, f)), { recursive: true }); writeFileSync(join(dir, f), body); }
  return dir;
}

test('lazy folders (art/lazy/ too), dotfiles, sw.js, index.html, and the phone frame are not precached', () => {
  const dir = tree({
    'index.html': 'x', 'sw.js': 'x', 'phone.html': 'x', 'phone.js': 'x', '.assetsignore': 'x', 'css/.DS_Store': 'x', '.well-known/a.txt': 'x',
    'model/m.bin': 'x', 'data/search/vecs.bin': 'x', 'audio/ba1.mp3': 'x', 'audio/listen/01.zh.mp3': 'x', 'icons/src/icon.svg': 'x', 'art/lazy/photo.jpg': 'x',
    'js/app.js': 'x', 'data/text.json': 'x', 'icons/icon-192.png': 'x',
  });
  assert.deepEqual(listFiles(dir), ['data/text.json', 'icons/icon-192.png', 'js/app.js']);
  const real = listFiles();
  assert.ok(real.includes('js/app.js'));
  for (const f of real) {
    assert.ok(!LAZY.some((d) => f.startsWith(d)), f);
    assert.ok(!basename(f).startsWith('.'), f);
  }
  for (const f of ['sw.js', 'index.html', 'phone.html', 'phone.js']) assert.ok(!real.includes(f), f);
});

test('files the deploy leaves out are not precached', () => {
  const ignored = read('app/.assetsignore').split('\n').map((l) => l.trim()).filter(Boolean);
  assert.ok(ignored.length > 0);
  const files = listFiles();
  for (const line of ignored) assert.ok(!files.some((f) => f === line || basename(f) === line), line);
  assert.ok(!read('app/sw.js').includes('".assetsignore"'));
});

test('readApp reads data-app and refuses a page without it', () => {
  assert.equal(readApp('<html lang="en" data-app="myapp">'), 'myapp');
  assert.throws(() => readApp('<html>'));
  assert.throws(() => readApp('<html lang="en"><body data-app="myapp">'));
});

test('the block names the app, the versions, and the files', () => {
  const b = precacheBlock({ app: 'x', version: 'v', model: 'm', search: 's', audio: 'a', art: 'p', files: ['./'] });
  assert.ok(b.startsWith('// <precache>\n'));
  assert.ok(b.endsWith('// </precache>'));
  for (const s of ["const APP = 'x';", "const MODEL_VERSION = 'm';", 'const FILES = [']) assert.ok(b.includes(s), s);
  assert.deepEqual(blockValues(b), { APP: 'x', VERSION: 'v', MODEL_VERSION: 'm', SEARCH_VERSION: 's', AUDIO_VERSION: 'a', ART_VERSION: 'p', FILES: ['./'] });
});

test('build writes the block; the version follows the page and the precached files, each lazy folder has its own', () => {
  const sw = '// head\n// <precache>\n// </precache>\nconst CACHE = `${APP}-${VERSION}`;\n';
  const dir = tree({ 'index.html': '<html data-app="myapp">', 'sw.js': sw, 'js/a.js': 'a', 'audio/ba1.mp3': '1', 'audio/listen/01.zh.mp3': 'z', 'model/m.json': 'm', 'art/lazy/a.jpg': 'p' });
  const run = () => { const r = build(dir); return { r, v: blockValues(readFileSync(join(dir, 'sw.js'), 'utf8').split('\nconst CACHE')[0]) }; };
  const first = run();
  assert.deepEqual(first.r, { app: 'myapp', version: first.v.VERSION, files: ['js/a.js'] });
  assert.equal(first.v.APP, 'myapp');
  assert.deepEqual(first.v.FILES, ['./', 'js/a.js']);
  assert.match(first.v.VERSION, /^[0-9a-f]{12}$/);
  for (const k of ['MODEL_VERSION', 'SEARCH_VERSION', 'AUDIO_VERSION', 'ART_VERSION']) assert.match(first.v[k], /^[0-9a-f]{8}$/, k);
  assert.ok(readFileSync(join(dir, 'sw.js'), 'utf8').startsWith('// head\n// <precache>\n'));

  writeFileSync(join(dir, 'index.html'), '<html data-app="myapp"><title>new</title>');
  const second = run();
  assert.notEqual(second.v.VERSION, first.v.VERSION); // the page is precached as './'
  writeFileSync(join(dir, 'audio/listen/01.zh.mp3'), 'z2');
  const third = run();
  assert.deepEqual([third.v.VERSION, third.v.AUDIO_VERSION], [second.v.VERSION, second.v.AUDIO_VERSION]); // recordings are versioned apart
  writeFileSync(join(dir, 'audio/ba1.mp3'), '2');
  writeFileSync(join(dir, 'model/m.json'), 'm2');
  const fourth = run();
  assert.equal(fourth.v.VERSION, third.v.VERSION);
  assert.notEqual(fourth.v.AUDIO_VERSION, third.v.AUDIO_VERSION);
  assert.notEqual(fourth.v.MODEL_VERSION, third.v.MODEL_VERSION);
  writeFileSync(join(dir, 'art/lazy/a.jpg'), 'p2'); // a changed picture: a new picture cache, the same shell
  const fifth = run();
  assert.equal(fifth.v.VERSION, fourth.v.VERSION);
  assert.notEqual(fifth.v.ART_VERSION, fourth.v.ART_VERSION);
  assert.throws(() => build(tree({ 'index.html': '<html data-app="myapp">', 'sw.js': '// no markers\n' })));
});

test('the listen cache comes before the syllable cache', () => {
  // LAZY matches in order, and '/audio/' would also match a recording under '/audio/listen/'.
  const src = read('app/sw.js');
  const listen = src.indexOf("['/audio/listen/'");
  assert.ok(listen > 0 && listen < src.indexOf("['/audio/'"), 'the /audio/listen/ entry comes first');
  assert.match(src, /^importScripts\('js\/core\/sw-range\.js'\);/m);
});

test('sw.js never answers /api/ and names caches by APP only', () => {
  const src = read('app/sw.js');
  assert.match(src, /if \(url\.pathname\.startsWith\('\/api\/'\)\) return;/);
  assert.match(src, /`\$\{APP\}-\$\{VERSION\}`/);
  assert.ok(!src.includes(readApp(read('app/index.html')) + '-'));
});

// ---- The service worker, run in a sandbox with in-memory caches ----

const ORIGIN = 'https://app.example';
// In a service worker a relative URL resolves against the worker's own address.
class SwRequest extends Request { constructor(input, init) { super(typeof input === 'string' ? new URL(input, `${ORIGIN}/`).href : input, init); } }
/** store: the CacheStorage, shared by two worker versions in one test; src: the worker's code. */
function loadSw(fetchLog, { store = new Map(), src = read('app/sw.js') } = {}) {
  const on = {};
  let online = true;
  const keyOf = (r, ignoreSearch) => { const u = new URL(typeof r === 'string' ? r : r.url, `${ORIGIN}/`); if (ignoreSearch) u.search = ''; return u.href; };
  const open = (name) => {
    if (!store.has(name)) store.set(name, new Map());
    const m = store.get(name);
    return {
      match: async (r, o) => m.get(keyOf(r, o?.ignoreSearch))?.clone(),
      put: async (r, res) => { m.set(keyOf(r), res); },
      // All or nothing, as the Cache API: one failed request leaves the cache as it was.
      addAll: async (list) => { if (!online) throw new TypeError('Failed to fetch'); for (const r of list) m.set(keyOf(r), new Response(`file ${keyOf(r)}`)); },
      keys: async () => [...m.keys()].map((u) => new Request(u)),
      delete: async (r) => m.delete(keyOf(r)),
    };
  };
  const sandbox = {
    self: { addEventListener: (t, f) => { on[t] = f; }, skipWaiting() {}, clients: { claim: async () => {}, matchAll: async () => [] }, registration: { scope: `${ORIGIN}/` } },
    caches: { open: async (n) => open(n), has: async (n) => store.has(n), keys: async () => [...store.keys()], delete: async (n) => store.delete(n) },
    fetch: async (req) => {
      if (!online) throw new TypeError('Failed to fetch');
      fetchLog.push(new URL(req.url).pathname);
      return new Response(`net ${req.url}`, { status: 200 });
    },
    location: new URL(`${ORIGIN}/`), URL, Request: SwRequest, Response, console,
  };
  // As in a worker: the scripts run in the worker's own global scope, paths relative to the worker (app/).
  sandbox.importScripts = (...paths) => { for (const p of paths) vm.runInContext(read(`app/${p}`), ctx); };
  const ctx = vm.createContext(sandbox);
  vm.runInContext(src, ctx);
  const names = vm.runInContext('({ CACHE, MODEL_CACHE, SEARCH_CACHE, AUDIO_CACHE, ART_CACHE, LISTEN_CACHE, APP })', ctx);
  const run = async (type, extra = {}) => { const waits = []; on[type]({ waitUntil: (p) => waits.push(p), ...extra }); await Promise.all(waits); };
  async function get(path, headers = {}, init = {}) {
    let answer = null;
    const waits = [];
    on.fetch({ request: new Request(`${ORIGIN}${path}`, { headers, ...init }), respondWith: (p) => { answer = Promise.resolve(p); }, waitUntil: (p) => waits.push(p) });
    const res = answer && await answer;
    await Promise.all(waits);
    return res;
  }
  const put = (cache, path, body) => open(cache).put(path, new Response(body));
  return { store, names, run, get, put, setOnline: (v) => { online = v; } };
}

test('the worker leaves /api/ alone, keeps each lazy folder in its own cache, and serves the rest from the precache', async () => {
  const fetched = [];
  const sw = loadSw(fetched);
  await sw.run('install');
  fetched.length = 0;
  assert.equal(await sw.get('/api/session'), null);
  assert.deepEqual(fetched, []);
  const m1 = await sw.get('/model/m.json');
  assert.equal(await m1.text(), `net ${ORIGIN}/model/m.json`);
  assert.ok(sw.store.get(sw.names.MODEL_CACHE).has(`${ORIGIN}/model/m.json`));
  await sw.get('/model/m.json');
  assert.deepEqual(fetched, ['/model/m.json']); // the second time comes from its cache
  await sw.get('/data/search/index.json');
  await sw.get('/audio/ba1.mp3');
  assert.ok(sw.store.get(sw.names.SEARCH_CACHE).has(`${ORIGIN}/data/search/index.json`));
  assert.ok(sw.store.get(sw.names.AUDIO_CACHE).has(`${ORIGIN}/audio/ba1.mp3`));
  assert.equal(await (await sw.get('/js/app.js?x=1')).text(), `file ${ORIGIN}/js/app.js`);
  assert.equal(await (await sw.get('/')).text(), `file ${ORIGIN}/`);
  assert.deepEqual(fetched, ['/model/m.json', '/data/search/index.json', '/audio/ba1.mp3']);
});

test('a large picture is cached on first view, served offline, and an uncached one offline is an error, not the page', async () => {
  const fetched = [];
  const sw = loadSw(fetched);
  await sw.run('install');
  fetched.length = 0;
  await sw.get('/art/lazy/oracle-bone.jpg');
  assert.ok(sw.store.get(sw.names.ART_CACHE).has(`${ORIGIN}/art/lazy/oracle-bone.jpg`));
  assert.equal(sw.store.get(sw.names.CACHE).has(`${ORIGIN}/art/lazy/oracle-bone.jpg`), false);
  sw.setOnline(false);
  assert.equal(await (await sw.get('/art/lazy/oracle-bone.jpg')).text(), `net ${ORIGIN}/art/lazy/oracle-bone.jpg`);
  await assert.rejects(sw.get('/art/lazy/not-seen.jpg'));
});

test('activate drops old caches of this app only', async () => {
  const sw = loadSw([]);
  const { APP, CACHE, MODEL_CACHE, SEARCH_CACHE, AUDIO_CACHE, ART_CACHE, LISTEN_CACHE } = sw.names;
  assert.equal(LISTEN_CACHE, `${APP}-listen`); // not versioned: activate prunes it instead
  for (const n of [CACHE, MODEL_CACHE, SEARCH_CACHE, AUDIO_CACHE, ART_CACHE, LISTEN_CACHE, `${APP}-art-0000aaaa`, `${APP}-0123456789ab`, `${APP}-model-0000aaaa`, 'other-1']) sw.store.set(n, new Map());
  await sw.run('activate');
  assert.deepEqual([...sw.store.keys()].sort(), [CACHE, MODEL_CACHE, SEARCH_CACHE, AUDIO_CACHE, ART_CACHE, LISTEN_CACHE, 'other-1'].sort());
});

test('a recording is stored whole and a Range gets a 206 from the cache, also offline', async () => {
  const fetched = [];
  const sw = loadSw(fetched);
  await sw.run('install');
  fetched.length = 0;
  const path = '/audio/listen/01.zh.0123abcd.mp3';
  const body = `net ${ORIGIN}${path}`;
  const first = await sw.get(path, { Range: 'bytes=0-3' });
  assert.equal(first.status, 206);
  assert.equal(await first.text(), 'net ');
  assert.equal(await sw.store.get(sw.names.LISTEN_CACHE).get(`${ORIGIN}${path}`).clone().text(), body); // stored whole
  sw.setOnline(false);
  const seek = await sw.get(path, { Range: 'bytes=4-8' });
  assert.equal(seek.status, 206);
  assert.equal(seek.headers.get('Content-Range'), `bytes 4-8/${body.length}`);
  assert.equal(await seek.text(), body.slice(4, 9));
  assert.equal((await sw.get(path)).status, 200); // replay from the start, no Range
  assert.deepEqual(fetched, [path]);
  sw.setOnline(true);
  const syllable = await sw.get('/audio/ba1.mp3', { Range: 'bytes=0-' }); // the syllables take the same path
  assert.equal(syllable.status, 206);
  assert.ok(sw.store.get(sw.names.AUDIO_CACHE).has(`${ORIGIN}/audio/ba1.mp3`));
  assert.equal(sw.store.get(sw.names.LISTEN_CACHE).has(`${ORIGIN}/audio/ba1.mp3`), false);
});

test('activate keeps the recordings that data/listen.json names, as file or prev, and drops the rest', async () => {
  const sw = loadSw([]);
  const { CACHE, LISTEN_CACHE } = sw.names;
  await sw.put(CACHE, 'data/listen.json', JSON.stringify({ zh: { 1: { file: 'audio/listen/01.zh.aaaaaaaa.mp3', prev: 'audio/listen/01.zh.bbbbbbbb.mp3' } }, en: { 1: { file: 'audio/listen/01.en.dddddddd.mp3' } } }));
  for (const f of ['01.zh.aaaaaaaa', '01.zh.bbbbbbbb', '01.zh.cccccccc', '01.en.dddddddd']) await sw.put(LISTEN_CACHE, `audio/listen/${f}.mp3`, 'x');
  await sw.run('activate');
  assert.deepEqual([...sw.store.get(LISTEN_CACHE).keys()].map((u) => u.slice(ORIGIN.length)).sort(),
    ['/audio/listen/01.en.dddddddd.mp3', '/audio/listen/01.zh.aaaaaaaa.mp3', '/audio/listen/01.zh.bbbbbbbb.mp3']);
});

test('a broken data/listen.json never blocks activation and prunes nothing', async () => {
  const sw = loadSw([]);
  const { CACHE, LISTEN_CACHE } = sw.names;
  await sw.put(CACHE, 'data/listen.json', '{ not json');
  await sw.put(LISTEN_CACHE, 'audio/listen/01.zh.aaaaaaaa.mp3', 'x');
  await sw.run('activate');
  assert.equal(sw.store.get(LISTEN_CACHE).size, 1);
});

test('a failed update never deletes the shell cache that the running worker serves', async () => {
  const store = new Map();
  const v1 = loadSw([], { store });
  await v1.run('install');
  const shell = v1.names.CACHE;
  const before = [...store.get(shell).keys()];
  assert.ok(before.length > 50, `${before.length} files in the shell`);
  // A release that changes only a lazy folder: sw.js has new bytes, so the browser installs it, under the same shell name.
  const src = read('app/sw.js').replace(/const MODEL_VERSION = '[0-9a-f]+';/, "const MODEL_VERSION = '00000000';");
  const v2 = loadSw([], { store, src });
  assert.equal(v2.names.CACHE, shell);
  assert.notEqual(v2.names.MODEL_CACHE, v1.names.MODEL_CACHE);
  v2.setOnline(false); // the update fails half way: the phone went offline
  await assert.rejects(v2.run('install'));
  assert.deepEqual([...(store.get(shell)?.keys() ?? [])], before, 'the old shell keeps every file');
  v1.setOnline(false);
  assert.equal(await (await v1.get('/')).text(), `file ${ORIGIN}/`, 'and the app still opens offline');
});

test('a failed first install leaves no half-filled cache', async () => {
  const sw = loadSw([]);
  sw.setOnline(false);
  await assert.rejects(sw.run('install'));
  assert.equal(sw.store.has(sw.names.CACHE), false);
});

test('a lazy request with cache "reload" goes to the network and replaces the cached copy', async () => {
  const fetched = [];
  const sw = loadSw(fetched);
  await sw.run('install');
  await sw.put(sw.names.SEARCH_CACHE, '/data/search/index.json', 'old build');
  fetched.length = 0;
  assert.equal(await (await sw.get('/data/search/index.json')).text(), 'old build', 'a plain request uses the cache');
  assert.deepEqual(fetched, []);
  const fresh = await sw.get('/data/search/index.json', {}, { cache: 'reload' }); // the page's retry after a mismatch
  assert.equal(await fresh.text(), `net ${ORIGIN}/data/search/index.json`);
  assert.deepEqual(fetched, ['/data/search/index.json']);
  assert.equal(await (await sw.get('/data/search/index.json')).text(), `net ${ORIGIN}/data/search/index.json`, 'the new copy replaced the old one');
});
