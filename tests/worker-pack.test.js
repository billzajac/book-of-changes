// The pack's Worker (worker/pack.js): the core Worker with this app's sync values and journal.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import worker, { EVENTS, SYNC } from '../worker/pack.js';
import { makeWorker } from '../worker/index.js';
import { journalStore } from '../app/js/text/identity.js';
import { fakeD1 } from './core/helpers/fake-d1.js';
import { openLimits } from './core/helpers/limits.js';

const SCHEMA = new URL('../worker/sync-schema.sql', import.meta.url);
const ORIGIN = 'https://yijing.windupworkshop.com';
const LEGACY_ORIGIN = 'https://yijing.tensor.group';
const cfg = readJsonc(new URL('../wrangler.jsonc', import.meta.url));
const ASSETS = { fetch: async () => new Response('asset') };

const stub = {
  generateRegistrationOptions: async () => ({ challenge: 'reg-1' }),
  verifyRegistrationResponse: async (o) => ({ verified: true, registrationInfo: { credential: { id: o.response.id, publicKey: new Uint8Array([1]), counter: 0 } } }),
  generateAuthenticationOptions: async () => ({ challenge: 'auth-1' }),
  verifyAuthenticationResponse: async () => ({ verified: true, authenticationInfo: { newCounter: 0 } }),
};

test('the pack worker answers a session check from its sync database', async () => {
  const res = await worker.fetch(new Request(`${ORIGIN}/api/session`), { ...cfg.vars, SYNC_DB: fakeD1(SCHEMA), ASSETS });
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { account: null });
});

test('the pack sync config is the documented one', () => {
  assert.deepEqual(SYNC, { rpName: 'Book of Changes · 易經', accountLabel: 'Book of Changes journal', cookie: '__Host-changes_s' });
});

test('the pack journal refuses a unit outside 1–64', async () => {
  const w = makeWorker({ events: EVENTS, journal: journalStore, ...SYNC, lib: stub });
  const env = { SYNC_DB: fakeD1(SCHEMA), RP_ID: 'yijing.windupworkshop.com', ORIGIN, ...openLimits(), ASSETS };
  const post = (path, body, cookie) => w.fetch(new Request(`${ORIGIN}${path}`, {
    method: 'POST', body: JSON.stringify(body), headers: { origin: ORIGIN, ...(cookie ? { cookie: `__Host-changes_s=${cookie}` } : {}) },
  }), env);
  const o = await (await post('/api/auth/register/options', {})).json();
  const v = await post('/api/auth/register/verify', { challengeId: o.challengeId, response: { id: 'cred' } });
  assert.equal(v.status, 200);
  const token = v.headers.get('set-cookie').match(/__Host-changes_s=([^;]*)/)[1];
  const account = (await v.json()).account.id; // a sync names the account it is for
  const withUnit = (unit) => {
    const j = journalStore.empty();
    journalStore.addEntry(j, { unit, text: 'x' }, '2026-11-27T10:00:00.000Z');
    return j;
  };
  assert.equal((await post('/api/journal/sync', { account, journal: withUnit(64) }, token)).status, 200);
  const r = await post('/api/journal/sync', { account, journal: withUnit(65) }, token);
  assert.equal(r.status, 400);
  assert.deepEqual(await r.json(), { error: 'invalid' });
});

/** JSONC as Wrangler reads it: line and block comments, trailing commas; a string may hold "//". */
function readJsonc(url) {
  const src = readFileSync(url, 'utf8');
  let out = '';
  for (let i = 0; i < src.length; i++) {
    if (src[i] === '"') {
      let j = i + 1;
      while (j < src.length && src[j] !== '"') j += src[j] === '\\' ? 2 : 1;
      out += src.slice(i, j + 1);
      i = j;
    } else if (src.startsWith('//', i)) {
      while (i < src.length && src[i] !== '\n') i++;
      out += '\n';
    } else if (src.startsWith('/*', i)) {
      i = src.indexOf('*/', i + 2) + 1;
    } else out += src[i];
  }
  return JSON.parse(out.replace(/,(\s*[}\]])/g, '$1'));
}

test('the Worker serves both production domains with origin-specific passkeys', async () => {
  assert.equal(cfg.workers_dev, false);
  assert.equal(cfg.preview_urls, false);
  assert.deepEqual(cfg.routes.map(r => r.pattern).sort(), [new URL(ORIGIN).hostname, new URL(LEGACY_ORIGIN).hostname].sort());
  assert.ok(cfg.routes.every(r => r.custom_domain));
  const env = { ...cfg.vars, SYNC_DB: fakeD1(SCHEMA), ...openLimits(), ASSETS };
  const login = (url, origin, bindings = env) => worker.fetch(new Request(url + '/api/auth/login/options', {
    method: 'POST', headers: { origin },
  }), bindings);
  for (const origin of [ORIGIN, LEGACY_ORIGIN]) {
    const res = await login(origin, origin);
    assert.equal(res.status, 200, origin);
    assert.equal((await res.json()).options.rpId, new URL(origin).hostname);
  }
  assert.equal((await login(ORIGIN, LEGACY_ORIGIN)).status, 403);
  assert.equal((await login(LEGACY_ORIGIN, ORIGIN)).status, 403);
  assert.equal((await login('https://unknown.example', ORIGIN)).status, 403);
  const local = 'http://localhost:8787';
  const dev = await login(local, local, { ...env, RP_ID: 'localhost', ORIGIN: local });
  assert.equal(dev.status, 200);
  assert.equal((await dev.json()).options.rpId, 'localhost');
});

test('every rate limit the Worker reads is bound, with a namespace id of this app (4201-4204), none shared', () => {
  // EVENTS_LIMIT fails open (analytics), so a missing binding would never show as an error.
  const cfg = readJsonc(new URL('../wrangler.jsonc', import.meta.url));
  const byName = Object.fromEntries(cfg.ratelimits.map((r) => [r.name, r]));
  for (const name of ['AUTH_LIMIT', 'SYNC_LIMIT', 'SIGNUP_LIMIT', 'EVENTS_LIMIT']) assert.ok(byName[name], name);
  const ids = cfg.ratelimits.map((r) => Number(r.namespace_id));
  assert.equal(new Set(ids).size, ids.length, 'no id is used twice');
  for (const id of ids) assert.ok(id >= 4201 && id <= 4204, String(id));
  assert.deepEqual(byName.EVENTS_LIMIT.simple, { limit: 60, period: 60 });
});

test('the pack Worker keeps only real routes in analytics; any other path is "unknown"', async () => {
  const ANALYTICS = new URL('../worker/analytics-schema.sql', import.meta.url);
  const env = { ...cfg.vars, ANALYTICS_DB: fakeD1(ANALYTICS), ASSETS };
  const real = ['/', '/h/1', '/h/9', '/h/10', '/h/64', '/search', '/browse', '/trigrams', '/journal', '/about', '/how'];
  const fake = ['/diary', '/h/0', '/h/65', '/h/07', '/h', '/journal/2', '/about/1'];
  const events = [...real, ...fake].map((path) => ({ ev: 'view', path }));
  const res = await worker.fetch(new Request(`${ORIGIN}/api/e`, {
    method: 'POST', body: JSON.stringify(events), headers: { 'sec-fetch-site': 'same-origin' },
  }), env);
  assert.equal(res.status, 204);
  const paths = env.ANALYTICS_DB.raw.prepare('SELECT path FROM events ORDER BY id').all().map((r) => r.path);
  assert.deepEqual(paths, [...real, ...fake.map(() => 'unknown')]);
});
