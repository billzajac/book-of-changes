// The core Worker: POST /api/e stores anonymous events (worker/analytics.js); other paths go to the assets.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeWorker } from '../../worker/index.js';
import { device } from '../../worker/analytics.js';
import { fakeD1 } from './helpers/fake-d1.js';
import { chunked } from './helpers/stream.js';

const SCHEMA = new URL('../../worker/analytics-schema.sql', import.meta.url);
const URL_E = 'https://app.example/api/e';
const worker = makeWorker({ events: ['view', 'cast'] });
const env = () => ({ ANALYTICS_DB: fakeD1(SCHEMA), ASSETS: { fetch: async () => new Response('asset') } });
const rows = (e) => e.ANALYTICS_DB.raw.prepare('SELECT * FROM events ORDER BY id').all();
function post(body, { ua, country, headers = {} } = {}) {
  const req = new Request(URL_E, { method: 'POST', body: typeof body === 'string' ? body : JSON.stringify(body), headers: { 'sec-fetch-site': 'same-origin', ...(ua ? { 'user-agent': ua } : {}), ...headers } });
  if (country) Object.defineProperty(req, 'cf', { value: { country } });
  return req;
}

test('GET /api/e is 405', async () => {
  const res = await makeWorker({ events: ['view'] }).fetch(new Request(URL_E), env());
  assert.equal(res.status, 405);
  assert.equal(res.headers.get('allow'), 'POST');
});

test('unknown events are dropped; known ones are stored with clipped fields', async () => {
  const e = env();
  const res = await worker.fetch(post([
    { ev: 'view', path: `/${'p'.repeat(99)}`, prev: `/${'q'.repeat(99)}`, detail: 'd'.repeat(100), vid: 'v'.repeat(60), sid: 's'.repeat(60), standalone: true },
    { ev: 'drop-table', path: '/x' },
    { ev: 'cast', detail: 14 },
    { ev: 'cast', detail: { text: 'not a string' }, path: ['/x'] },
    null,
  ]), e);
  assert.equal(res.status, 204);
  const r = rows(e);
  assert.deepEqual(r.map((x) => x.ev), ['view', 'cast', 'cast']);
  assert.deepEqual([r[0].path.length, r[0].prev.length, r[0].detail.length, r[0].vid.length, r[0].sid.length, r[0].standalone], [80, 80, 64, 40, 40, 1]);
  assert.deepEqual([r[1].detail, r[1].standalone, r[1].vid], ['14', 0, null]);
  assert.deepEqual([r[2].detail, r[2].path], [null, null]);
  assert.ok(r.every((x) => typeof x.ts === 'number' && x.ts > 0));
});

test('one event without a list is stored too', async () => {
  const e = env();
  assert.equal((await worker.fetch(post({ ev: 'view', path: '/h/1', vid: 't', sid: 't' }), e)).status, 204);
  assert.deepEqual(rows(e).map((x) => [x.ev, x.path, x.vid]), [['view', '/h/1', 't']]);
});

test('a body over 4000 bytes is 413; bad JSON is 400', async () => {
  const e = env();
  const at = (n) => { const s = JSON.stringify({ ev: 'view', detail: '' }); return JSON.stringify({ ev: 'view', detail: 'a'.repeat(n - s.length) }); };
  assert.equal(at(4000).length, 4000);
  assert.equal((await worker.fetch(post(at(4000)), e)).status, 204);
  assert.equal((await worker.fetch(post(at(4001)), e)).status, 413);
  assert.equal((await worker.fetch(post('{"ev": "view"'), e)).status, 400);
  assert.equal(rows(e).length, 1);
});

test('a body whose content-length is over the cap is refused before it is read', async () => {
  const e = env();
  const { body, seen } = chunked([new TextEncoder().encode(JSON.stringify({ ev: 'view' }))]);
  const req = new Request(URL_E, { method: 'POST', headers: { 'content-length': '4001', 'sec-fetch-site': 'same-origin' }, body, duplex: 'half' });
  assert.equal((await worker.fetch(req, e)).status, 413);
  assert.equal(seen.pulled, 0);
  assert.equal(rows(e).length, 0);
});

test('a chunked body over the cap is refused at the first chunk past it, and never read to its end', async () => {
  const e = env();
  const { body, seen } = chunked(Array.from({ length: 64 }, () => new Uint8Array(1024).fill(0x20))); // 64 KiB, sixteen times the cap
  const req = new Request(URL_E, { method: 'POST', body, duplex: 'half', headers: { 'sec-fetch-site': 'same-origin' } });
  assert.equal(req.headers.get('content-length'), null);
  assert.equal((await worker.fetch(req, e)).status, 413);
  assert.equal(seen.pulled, 4, 'the 4th chunk passes 4000 bytes: no chunk after it is read');
  assert.equal(seen.cancelled, true);
  assert.equal(rows(e).length, 0);
});

test('a chunked body under the cap is stored, with a character split across chunks', async () => {
  const e = env();
  const bytes = new TextEncoder().encode(JSON.stringify({ ev: 'say', detail: '龍 lóng', vid: 't' }));
  const cut = bytes.indexOf(0xE9) + 1; // after the first of 龍's three bytes (E9 BE 8D)
  assert.ok(cut > 0);
  const { body } = chunked([bytes.slice(0, cut), bytes.slice(cut)]);
  const res = await makeWorker({ events: ['say'] }).fetch(new Request(URL_E, { method: 'POST', body, duplex: 'half', headers: { 'sec-fetch-site': 'same-origin' } }), e);
  assert.equal(res.status, 204);
  assert.deepEqual(rows(e).map((x) => [x.ev, x.detail]), [['say', '龍 lóng']]);
});

test('at most 20 events per request', async () => {
  const e = env();
  await worker.fetch(post(Array.from({ length: 25 }, (_, i) => ({ ev: 'view', path: `/${i}` }))), e);
  assert.equal(rows(e).length, 20);
});

test('without the binding the answer is 204', async () => {
  const res = await worker.fetch(post({ ev: 'view' }), { ASSETS: { fetch: async () => new Response('asset') } });
  assert.equal(res.status, 204);
});

test('a database error still answers 204', async () => {
  const res = await worker.fetch(post({ ev: 'view' }), { ANALYTICS_DB: { prepare() { throw new Error('D1 down'); } } });
  assert.equal(res.status, 204);
});

test('device comes from the user agent; no column holds an IP or a user agent', async () => {
  const e = env();
  const iphone = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';
  await worker.fetch(post({ ev: 'view' }, { ua: iphone }), e);
  assert.equal(rows(e)[0].device, 'phone');
  assert.ok(!Object.values(rows(e)[0]).some((v) => typeof v === 'string' && v.includes('Mozilla')));
  assert.equal(device('Mozilla/5.0 (iPad; CPU OS 18_1 like Mac OS X)'), 'tablet');
  assert.equal(device('Mozilla/5.0 (Linux; Android 15; Pixel 9) Mobile Safari/537.36'), 'phone');
  assert.equal(device('Mozilla/5.0 (Macintosh; Intel Mac OS X 15_1) Safari/605.1.15'), 'desktop');
  assert.equal(device(), 'desktop');
  const cols = e.ANALYTICS_DB.raw.prepare("SELECT name FROM pragma_table_info('events')").all().map((c) => c.name);
  assert.deepEqual(cols, ['id', 'ts', 'vid', 'sid', 'ev', 'path', 'prev', 'detail', 'country', 'device', 'standalone']);
});

test('country is two letters from request.cf', async () => {
  const e = env();
  await worker.fetch(post({ ev: 'view' }, { country: 'DEU' }), e);
  await worker.fetch(post({ ev: 'view' }), e);
  assert.deepEqual(rows(e).map((x) => x.country), ['DE', null]);
});

test('other paths go to the assets binding', async () => {
  const res = await worker.fetch(new Request('https://app.example/h/1'), env());
  assert.equal(await res.text(), 'asset');
});

test('other /api/ paths answer 404 JSON when sync is not configured', async () => {
  for (const req of [new Request('https://app.example/api/session'), new Request('https://app.example/api/journal/sync', { method: 'POST', body: '{}' })]) {
    const res = await worker.fetch(req, env());
    assert.equal(res.status, 404);
    assert.equal(res.headers.get('cache-control'), 'no-store');
    assert.deepEqual(await res.json(), { error: 'not-found' });
  }
});

test('a request that says Do Not Track or Global Privacy Control is answered 204, never read, never stored', async () => {
  for (const headers of [{ dnt: '1' }, { 'sec-gpc': '1' }]) {
    const e = env();
    const { body, seen } = chunked([new TextEncoder().encode(JSON.stringify({ ev: 'view', path: '/h/1' }))]);
    const res = await worker.fetch(new Request(URL_E, { method: 'POST', headers, body, duplex: 'half' }), e);
    assert.equal(res.status, 204, JSON.stringify(headers));
    assert.equal(seen.pulled, 0, 'the body is not read');
    assert.equal(rows(e).length, 0);
  }
  const e = env();
  await worker.fetch(post({ ev: 'view' }, { headers: { dnt: '0', 'sec-gpc': '0' } }), e);
  assert.equal(rows(e).length, 1, 'a 0 is no opt-out');
});

test('an event from another site is dropped; one from the site, or with no Origin, is stored', async () => {
  const e = { ...env(), ORIGIN: 'https://app.example' };
  assert.equal((await worker.fetch(post({ ev: 'view', path: '/x' }, { headers: { origin: 'https://evil.example' } }), e)).status, 204);
  assert.equal(rows(e).length, 0);
  await worker.fetch(post({ ev: 'view', path: '/a' }, { headers: { origin: 'https://app.example' } }), e);
  await worker.fetch(post({ ev: 'view', path: '/b' }), e);
  assert.deepEqual(rows(e).map((x) => x.path), ['/a', '/b']);
});

test('over the rate limit, events are dropped (204), counted per client IP; with no limit binding they are stored', async () => {
  const keys = [];
  let allow = true;
  const e = { ...env(), EVENTS_LIMIT: { limit: async ({ key }) => { keys.push(key); return { success: allow }; } } };
  await worker.fetch(post({ ev: 'view', path: '/a' }, { headers: { 'cf-connecting-ip': '203.0.113.9' } }), e);
  allow = false;
  const res = await worker.fetch(post({ ev: 'view', path: '/b' }, { headers: { 'cf-connecting-ip': '203.0.113.9' } }), e);
  assert.equal(res.status, 204);
  assert.deepEqual(rows(e).map((x) => x.path), ['/a']);
  assert.deepEqual(keys, ['203.0.113.9', '203.0.113.9']);
  const open = env(); // no binding: analytics fails open (unlike sync)
  await worker.fetch(post({ ev: 'view' }), open);
  assert.equal(rows(open).length, 1);
});

test('a request with neither Origin nor Sec-Fetch-Site: same-origin is dropped (a script, not this app)', async () => {
  const e = { ...env(), ORIGIN: 'https://app.example' };
  for (const headers of [{}, { 'sec-fetch-site': 'cross-site' }]) {
    const res = await worker.fetch(new Request(URL_E, { method: 'POST', body: JSON.stringify({ ev: 'view', path: '/' }), headers }), e);
    assert.equal(res.status, 204);
  }
  assert.deepEqual(rows(e), []);
  const ok = await worker.fetch(new Request(URL_E, { method: 'POST', body: JSON.stringify({ ev: 'view', path: '/' }), headers: { origin: 'https://app.example' } }), e);
  assert.equal(ok.status, 204);
  assert.equal(rows(e).length, 1);
});

// ---- F12: only route-shaped paths are stored ----

test('path and prev are stored only in route shape; any other text is stored as unknown', async () => {
  const e = env();
  const kept = ['/', '/h/12', '/h/64', '/search', '/journal', '/trigrams', 'unknown'];
  const raw = ['/search?q=my secret words', '#/journal', '/h/123', '/H/1', '/h/1/2', 'free text', '/a b', ''];
  await worker.fetch(post([...kept, ...raw].map((p) => ({ ev: 'view', path: p, prev: p }))), e);
  const r = rows(e);
  assert.deepEqual(r.map((x) => x.path), [...kept, ...raw.map(() => 'unknown')]);
  assert.deepEqual(r.map((x) => x.prev), r.map((x) => x.path), 'prev gets the same rule');
  const none = env();
  await worker.fetch(post({ ev: 'view' }), none);
  assert.deepEqual([rows(none)[0].path, rows(none)[0].prev], [null, null], 'no path stays no path');
});

test('a pack may pass its own route shape', async () => {
  const w = makeWorker({ events: ['view'], route: /^\/(?:book\/\d{1,2}\/\d{1,3})?$/ });
  const e = env();
  await w.fetch(post([{ ev: 'view', path: '/book/2/17' }, { ev: 'view', path: '/h/1' }]), e);
  assert.deepEqual(rows(e).map((x) => x.path), ['/book/2/17', 'unknown']);
});
