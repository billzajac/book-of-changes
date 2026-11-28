// The analytics client (core/track.js): what it sends, when, and never.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { configureTrack, isOff, routeOf, trackView, track } from '../../app/js/core/track.js';

// Routes in the router's shape ([pattern, view, nav]); trackView reads the patterns only.
const ROUTES = [[/^#?\/?$/], [/^#\/h\/(\d{1,2})(?:\?(?:d=([\w-]+)|l=([1-7])))?$/], [/^#\/search(?:\?q=([^&]*))?$/], [/^#\/journal$/]];
const mem = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), keys: () => [...m.keys()] }; };
function setup(env = { protocol: 'https:' }) {
  const sent = [];
  const local = mem();
  const session = mem();
  configureTrack({ app: 'test', env, transport: (body) => sent.push(body), local, session });
  return { sent, local, session, bodies: () => sent.map((b) => JSON.parse(b)) };
}

test('nothing is sent before configureTrack', async () => {
  const calls = [];
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (...a) => { calls.push(a); return new Response(null, { status: 204 }); };
  globalThis.location = { protocol: 'https:' }; // as on the live site, so only the missing configuration can stop it
  try {
    track('cast', 'a 14');
    trackView('#/h/1', ROUTES);
    await new Promise((r) => setTimeout(r, 0));
  } finally { globalThis.fetch = realFetch; delete globalThis.location; }
  assert.deepEqual(calls, []);
});

test('routeOf drops the query', () => {
  assert.equal(routeOf('#/h/14?d=abc'), '/h/14');
  assert.equal(routeOf('#/search?q=grief'), '/search');
  assert.equal(routeOf(''), '/');
  assert.equal(routeOf('#/'), '/');
  assert.equal(routeOf('#?q=grief'), '/');
});

test('isOff: GPC, DNT, or a page that is not https', () => {
  assert.equal(isOff({ gpc: true, protocol: 'https:' }), true);
  assert.equal(isOff({ dnt: '1', protocol: 'https:' }), true);
  assert.equal(isOff({ protocol: 'http:' }), true);
  assert.equal(isOff({}), true);
  assert.equal(isOff({ protocol: 'https:' }), false);
  assert.equal(isOff({ gpc: false, dnt: '0', protocol: 'https:' }), false);
});

test('a view is sent once per route, with the route before it', () => {
  const t = setup();
  trackView('#/h/1', ROUTES);
  trackView('#/h/1?d=x', ROUTES);
  trackView('#/journal', ROUTES);
  const b = t.bodies();
  assert.equal(b.length, 2);
  assert.deepEqual(b.map((e) => [e.ev, e.path, e.prev]), [['view', '/h/1', null], ['view', '/journal', '/h/1']]);
  track('cast', 'a 14');
  assert.deepEqual([t.bodies()[2].path, t.bodies()[2].prev], ['/journal', '/h/1']); // an action carries the current route
});

test('a search route reaches analytics without its query', () => {
  const t = setup();
  trackView('#/search?q=grief%20and%20loss', ROUTES);
  assert.equal(t.bodies()[0].path, '/search');
  assert.ok(!t.sent[0].includes('grief'));
});

test('the body has the seven fields only, and detail is cut to 64', () => {
  const t = setup({ protocol: 'https:', standalone: true });
  trackView('#/', ROUTES);
  track('cast', 'x'.repeat(100));
  track('journal-save', 14);
  track('journal-export');
  const b = t.bodies();
  assert.deepEqual(Object.keys(JSON.parse(t.sent[0])), ['ev', 'path', 'prev', 'detail', 'vid', 'sid', 'standalone']);
  for (const e of b) assert.deepEqual(Object.keys(e), ['ev', 'path', 'prev', 'detail', 'vid', 'sid', 'standalone']);
  assert.equal(b[1].detail, 'x'.repeat(64));
  assert.equal(b[2].detail, '14');
  assert.equal(b[3].detail, null);
  assert.equal(b[0].standalone, true);
});

test('ids are kept under the app prefix', () => {
  const t = setup();
  track('cast', 'a 1');
  track('cast', 'a 2');
  assert.deepEqual(t.local.keys(), ['test.vid']);
  assert.deepEqual(t.session.keys(), ['test.sid']);
  const [a, b] = t.bodies();
  assert.equal(a.vid, t.local.getItem('test.vid'));
  assert.equal(a.sid, t.session.getItem('test.sid'));
  assert.deepEqual([b.vid, b.sid], [a.vid, a.sid]);
  assert.notEqual(a.vid, a.sid);
});

test('a storage or transport that throws never breaks the page', () => {
  const sent = [];
  const broken = { getItem() { throw new Error('denied'); }, setItem() { throw new Error('denied'); } };
  configureTrack({ app: 'test', env: { protocol: 'https:' }, transport: (body) => sent.push(body), local: broken, session: broken });
  track('cast', 'a 1');
  assert.deepEqual([JSON.parse(sent[0]).vid, JSON.parse(sent[0]).sid], [null, null]);
  configureTrack({ app: 'test', env: { protocol: 'https:' }, transport: () => { throw new Error('offline'); }, local: mem(), session: mem() });
  assert.doesNotThrow(() => { trackView('#/journal', ROUTES); track('cast', 'a 1'); });
});

test('nothing is sent when the browser asks not to be tracked', () => {
  for (const env of [{ dnt: '1', protocol: 'https:' }, { gpc: true, protocol: 'https:' }, { protocol: 'http:' }]) {
    const t = setup(env);
    trackView('#/h/2', ROUTES);
    track('cast', 'a 2');
    assert.deepEqual(t.sent, [], JSON.stringify(env));
    assert.deepEqual([t.local.keys(), t.session.keys()], [[], []], 'no id is stored either');
  }
});

test('a fragment that matches no route reaches analytics as "unknown", never as its text', () => {
  const t = setup();
  trackView('#/h/1', ROUTES);
  trackView('#/search/private-words', ROUTES); // a malformed deep link: the router shows its not-found page
  trackView('#/journal', ROUTES);
  assert.deepEqual(t.bodies().map((e) => [e.path, e.prev]), [['/h/1', null], ['unknown', '/h/1'], ['/journal', 'unknown']]);
  assert.ok(!t.sent.join('').includes('private'));
  trackView('', ROUTES); // no fragment: the start page, as the router reads it
  assert.equal(t.bodies().at(-1).path, '/');
});

test('without the pack\'s routes every view is "unknown"', () => {
  const t = setup();
  trackView('#/h/1');
  assert.deepEqual(t.bodies().map((e) => e.path), ['unknown']);
});
