// The passkey sync API (worker/sync.js) against an in-memory SQLite stand-in for D1.
// WebAuthn verification is stubbed: these tests cover the routes, the rules, and what is stored.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeSyncApi } from '../../worker/sync.js';
import { makeWorker } from '../../worker/index.js';
import { fakeD1 } from './helpers/fake-d1.js';
import { J } from './helpers/journal.js';
import { openLimits } from './helpers/limits.js';
import { chunked } from './helpers/stream.js';

const ORIGIN = 'https://app.example';
const RP_ID = 'app.example';
const SCHEMA = new URL('../../worker/sync-schema.sql', import.meta.url);
const T0 = Date.parse('2026-11-25T12:00:00Z');
const DAY = 86400000;
const CFG = { journal: J, rpName: 'Test', accountLabel: 'Test journal', cookie: '__Host-test_s' };
const handleApi = makeSyncApi(CFG);

function stubLib() {
  const calls = { regOpts: [], authOpts: [], regVerify: [], authVerify: [] };
  let n = 0;
  const stub = {
    calls,
    nextCounter: 0, // the signature counter the next login reports (many passkeys always send 0)
    generateRegistrationOptions: async (o) => { calls.regOpts.push(o); return { challenge: `reg-${++n}`, rp: { id: o.rpID } }; },
    generateAuthenticationOptions: async (o) => { calls.authOpts.push(o); return { challenge: `auth-${++n}` }; },
    verifyRegistrationResponse: async (o) => {
      calls.regVerify.push(o);
      if (!o.response?.ok || o.response.challenge !== o.expectedChallenge) throw new Error('bad');
      return { verified: true, registrationInfo: { credential: { id: o.response.id, publicKey: new Uint8Array([1, 2, 3]), counter: 0 } } };
    },
    verifyAuthenticationResponse: async (o) => {
      calls.authVerify.push(o);
      if (!o.response?.ok || o.response.challenge !== o.expectedChallenge) throw new Error('bad');
      return { verified: true, authenticationInfo: { newCounter: stub.nextCounter } };
    },
  };
  return stub;
}

function setup({ origin: site = ORIGIN, ...over } = {}) {
  const env = { SYNC_DB: fakeD1(SCHEMA), RP_ID, ORIGIN, ...openLimits(), ...over };
  const lib = stubLib();
  let now = T0;
  const call = async (method, path, body, { cookie, origin = site, headers = {} } = {}) => {
    const h = { ...headers };
    if (origin) h.origin = origin;
    if (cookie) h.cookie = `__Host-test_s=${cookie}`;
    const req = new Request(`${ORIGIN}${path}`, { method, headers: h, body: body === undefined ? undefined : (typeof body === 'string' ? body : JSON.stringify(body)) });
    const res = await handleApi(req, env, { lib, now });
    const text = await res.text();
    return { status: res.status, headers: res.headers, body: text ? JSON.parse(text) : null };
  };
  const tokenOf = (res) => res.headers.get('set-cookie')?.match(/__Host-test_s=([^;]*)/)?.[1];
  const signUp = async (credId = 'cred-1') => {
    const o = await call('POST', '/api/auth/register/options', {});
    const v = await call('POST', '/api/auth/register/verify', { challengeId: o.body.challengeId, response: { id: credId, ok: true, challenge: o.body.options.challenge } });
    return { res: v, token: tokenOf(v), id: v.body?.account?.id };
  };
  /** A sync as the client sends it: the journal and the account it was sent for. */
  const sync = (journal, { token, id }, account = id) => call('POST', '/api/journal/sync', { account, journal }, { cookie: token });
  return { env, lib, call, signUp, sync, tokenOf, setNow: (t) => { now = t; } };
}

test('non-sync paths return null; unknown /api path is 404', async () => {
  const env = { SYNC_DB: fakeD1(SCHEMA), RP_ID: 'x', ORIGIN };
  assert.equal(await handleApi(new Request(`${ORIGIN}/index.html`), env), null);
  assert.equal((await handleApi(new Request(`${ORIGIN}/api/nope`), env)).status, 404);
});

test('writes need our Origin, or Sec-Fetch-Site same-origin when Origin is missing', async () => {
  const { call } = setup();
  assert.equal((await call('POST', '/api/auth/login/options', {}, { origin: 'https://evil.example' })).status, 403);
  assert.equal((await call('POST', '/api/auth/login/options', {}, { origin: null })).status, 403);
  assert.equal((await call('POST', '/api/auth/login/options', {}, { origin: null, headers: { 'sec-fetch-site': 'cross-site' } })).status, 403);
  assert.equal((await call('POST', '/api/auth/login/options', {}, { origin: null, headers: { 'sec-fetch-site': 'same-origin' } })).status, 200);
});

test('every /api response is no-store', async () => {
  const { call } = setup();
  for (const r of [await call('GET', '/api/session'), await call('POST', '/api/journal/sync', {}), await call('POST', '/api/auth/login/options', {}), await call('GET', '/api/nope')]) {
    assert.equal(r.headers.get('cache-control'), 'no-store');
  }
});

test('register: options use env RP and require UV + resident key; cookie is hardened; token stored hashed', async () => {
  const { call, signUp, lib, env } = setup();
  const { res, token } = await signUp();
  assert.equal(res.status, 200);
  const o = lib.calls.regOpts[0];
  assert.equal(o.rpID, 'app.example');
  assert.equal(o.rpName, 'Test');
  assert.equal(o.authenticatorSelection.userVerification, 'required');
  assert.equal(o.authenticatorSelection.residentKey, 'required');
  assert.deepEqual(o.supportedAlgorithmIDs, [-7, -257]);
  assert.equal(o.userName, 'Test journal · 25 Nov 2026');
  const v = lib.calls.regVerify[0];
  assert.equal(v.expectedOrigin, ORIGIN);
  assert.equal(v.expectedRPID, 'app.example');
  assert.equal(v.requireUserVerification, true);
  assert.deepEqual(v.supportedAlgorithmIDs, [-7, -257]);
  const cookie = res.headers.get('set-cookie');
  for (const part of ['__Host-test_s=', 'Path=/', `Max-Age=${400 * 86400}`, 'HttpOnly', 'Secure', 'SameSite=Strict']) assert.ok(cookie.includes(part), part);
  assert.ok(!cookie.includes('Domain'));
  const rows = env.SYNC_DB.raw.prepare('SELECT token_hash FROM sessions').all();
  assert.equal(rows.length, 1);
  assert.notEqual(rows[0].token_hash, token);
  const s = await call('GET', '/api/session', undefined, { cookie: token });
  assert.deepEqual(s.body.account.label, 'Test journal · 25 Nov 2026');
  assert.equal(env.SYNC_DB.raw.prepare('SELECT rev FROM journals').get().rev, 0);
});

test('register uses the user id from the challenge row, not the client', async () => {
  const { call, env } = setup();
  const o = await call('POST', '/api/auth/register/options', {});
  const want = env.SYNC_DB.raw.prepare('SELECT user_id FROM challenges').get().user_id;
  const v = await call('POST', '/api/auth/register/verify', { challengeId: o.body.challengeId, userId: 'attacker', response: { id: 'c', ok: true, challenge: o.body.options.challenge } });
  assert.equal(v.body.account.id, want);
});

test('challenge is single use, kind-bound, and expires', async () => {
  const { call, setNow } = setup();
  const o = await call('POST', '/api/auth/register/options', {});
  const resp = { id: 'c', ok: true, challenge: o.body.options.challenge };
  // wrong kind: a registration challenge used to log in is consumed and refused
  const a = await call('POST', '/api/auth/login/options', {});
  assert.equal((await call('POST', '/api/auth/login/verify', { challengeId: o.body.challengeId, response: resp })).status, 400);
  assert.equal((await call('POST', '/api/auth/register/verify', { challengeId: o.body.challengeId, response: resp })).status, 400);
  // expired
  const o2 = await call('POST', '/api/auth/register/options', {});
  setNow(T0 + 6 * 60000);
  assert.equal((await call('POST', '/api/auth/register/verify', { challengeId: o2.body.challengeId, response: { id: 'c2', ok: true, challenge: o2.body.options.challenge } })).status, 400);
  assert.ok(a.body.challengeId);
});

test('login: unknown passkey is 404; mismatched userHandle is refused; good login starts a session', async () => {
  const { call, signUp, lib, tokenOf } = setup();
  const { res } = await signUp('cred-A');
  const userId = res.body.account.id;
  let o = await call('POST', '/api/auth/login/options', {});
  assert.equal(lib.calls.authOpts[0].userVerification, 'required');
  assert.equal(lib.calls.authOpts[0].rpID, 'app.example');
  let v = await call('POST', '/api/auth/login/verify', { challengeId: o.body.challengeId, response: { id: 'nope', ok: true, challenge: o.body.options.challenge } });
  assert.equal(v.status, 404);
  assert.equal(v.body.error, 'unknown-passkey');
  o = await call('POST', '/api/auth/login/options', {});
  v = await call('POST', '/api/auth/login/verify', { challengeId: o.body.challengeId, response: { id: 'cred-A', ok: true, challenge: o.body.options.challenge, response: { userHandle: 'other' } } });
  assert.equal(v.status, 400);
  o = await call('POST', '/api/auth/login/options', {});
  v = await call('POST', '/api/auth/login/verify', { challengeId: o.body.challengeId, response: { id: 'cred-A', ok: true, challenge: o.body.options.challenge, response: { userHandle: userId } } });
  assert.equal(v.status, 200);
  assert.equal(v.body.account.id, userId);
  assert.ok(tokenOf(v));
  const av = lib.calls.authVerify.at(-1);
  assert.equal(av.requireUserVerification, true);
  assert.equal(av.expectedOrigin, ORIGIN);
  assert.equal(av.expectedRPID, 'app.example');
});

test('sync needs a session; expired session is 401', async () => {
  const { call, signUp, sync, setNow } = setup();
  assert.equal((await call('POST', '/api/journal/sync', { journal: J.empty() })).status, 401);
  const who = await signUp();
  setNow(T0 + 401 * DAY);
  assert.equal((await sync(J.empty(), who)).status, 401);
});

test('sync merges two devices, strips lastExportAt, and a repeat sync keeps rev', async () => {
  const { signUp, sync, env } = setup();
  const who = await signUp();
  const phone = J.empty();
  J.addEntry(phone, { unit: 1, text: 'phone' }, '2026-11-25T10:00:00.000Z');
  phone.lastExportAt = '2026-11-20T00:00:00.000Z';
  const desk = J.empty();
  J.addEntry(desk, { unit: 2, text: 'desk' }, '2026-11-25T11:00:00.000Z');
  const r1 = await sync(phone, who);
  assert.equal(r1.body.rev, 1);
  assert.equal('lastExportAt' in r1.body.journal, false);
  const r2 = await sync(desk, who);
  assert.equal(r2.body.rev, 2);
  assert.deepEqual(r2.body.journal.entries.map((e) => e.text), ['phone', 'desk']);
  assert.ok(!env.SYNC_DB.raw.prepare('SELECT data FROM journals').get().data.includes('lastExportAt'));
  const r3 = await sync(r2.body.journal, who);
  assert.equal(r3.body.rev, 2);
});

test('a removed draw stays removed on the server', async () => {
  const { signUp, sync } = setup();
  const who = await signUp();
  const a = J.empty();
  const d = J.recordDraw(a, { unit: 5 }, '2026-11-25T10:00:00.000Z');
  await sync(a, who);
  const b = structuredClone(a);
  J.remove(a, d.id, '2026-11-25T10:05:00.000Z');
  await sync(a, who);
  const r = await sync(b, who);
  assert.equal(r.body.journal.draws.length, 0);
});

test('a stale rev is re-read and merged, not overwritten', async () => {
  const { signUp, sync, env } = setup();
  const who = await signUp();
  // Another device writes between our read and our update: simulate by bumping rev and data once.
  const db = env.SYNC_DB;
  const realPrepare = db.prepare;
  let raced = false;
  db.prepare = (sql) => {
    if (!raced && sql.startsWith('UPDATE journals')) {
      raced = true;
      const other = J.empty();
      J.addEntry(other, { unit: 9, text: 'other device' }, '2026-11-25T09:00:00.000Z');
      db.raw.prepare('UPDATE journals SET data = ?, rev = rev + 1').run(JSON.stringify(J.syncCore(other)));
    }
    return realPrepare(sql);
  };
  const mine = J.empty();
  J.addEntry(mine, { unit: 1, text: 'mine' }, '2026-11-25T10:00:00.000Z');
  const r = await sync(mine, who);
  assert.equal(r.status, 200);
  assert.deepEqual(r.body.journal.entries.map((e) => e.text).sort(), ['mine', 'other device']);
  assert.equal(r.body.rev, 2);
});

test('sync refuses a body over 512 KB and an invalid journal', async () => {
  const { call, signUp, sync } = setup();
  const who = await signUp();
  const big = J.empty();
  J.addEntry(big, { unit: 1, text: 'x'.repeat(530 * 1024) }, '2026-11-25T10:00:00.000Z');
  assert.equal((await sync(big, who)).status, 413);
  assert.equal((await sync({ version: 2 }, who)).status, 400);
  assert.equal((await call('POST', '/api/journal/sync', 'not json', { cookie: who.token })).status, 400);
});

test('a journal of another app is refused', async () => {
  const { signUp, sync, env } = setup();
  const who = await signUp();
  const theirs = { ...J.empty(), app: 'other' };
  const r = await sync(theirs, who);
  assert.equal(r.status, 400);
  assert.deepEqual(r.body, { error: 'invalid' });
  assert.equal(env.SYNC_DB.raw.prepare('SELECT rev FROM journals').get().rev, 0);
});

test('session slides at most once a day', async () => {
  const { call, signUp, setNow } = setup();
  const { token } = await signUp();
  setNow(T0 + 3600000);
  assert.equal((await call('GET', '/api/session', undefined, { cookie: token })).headers.get('set-cookie'), null);
  setNow(T0 + 2 * DAY);
  assert.ok((await call('GET', '/api/session', undefined, { cookie: token })).headers.get('set-cookie').includes('__Host-test_s='));
});

test('signups stop at 300 a day', async () => {
  const { call, env } = setup();
  const ins = env.SYNC_DB.raw.prepare('INSERT INTO users (id, label, created) VALUES (?, ?, ?)');
  for (let i = 0; i < 300; i++) ins.run(`u${i}`, 'x', T0 - 1000);
  assert.equal((await call('POST', '/api/auth/register/options', {})).status, 503);
});

test('rate limit binding refuses with 429 when over, counted per client IP', async () => {
  const { call, env } = setup();
  const keys = [];
  env.AUTH_LIMIT = { limit: async ({ key }) => { keys.push(key); return { success: true }; } };
  assert.equal((await call('POST', '/api/auth/login/options', {}, { headers: { 'cf-connecting-ip': '203.0.113.9' } })).status, 200);
  assert.deepEqual(keys, ['203.0.113.9']);
  env.AUTH_LIMIT = { limit: async () => ({ success: false }) };
  assert.equal((await call('POST', '/api/auth/login/options', {})).status, 429);
});

test('sync has its own per-IP limit', async () => {
  const { signUp, sync, env } = setup();
  const who = await signUp();
  env.SYNC_LIMIT = { limit: async () => ({ success: false }) };
  const r = await sync(J.empty(), who);
  assert.equal(r.status, 429);
  assert.equal(r.body.error, 'slow-down');
});

test('logout ends the session; delete account removes every row', async () => {
  const { call, signUp, sync, env } = setup();
  const s1 = await signUp('c1');
  const out = await call('POST', '/api/auth/logout', {}, { cookie: s1.token });
  assert.ok(out.headers.get('set-cookie').includes('Max-Age=0'));
  assert.equal((await call('GET', '/api/session', undefined, { cookie: s1.token })).body.account, null);
  const s2 = await signUp('c2');
  assert.equal((await call('DELETE', '/api/account', { account: s2.id, rev: 0 }, { cookie: s2.token })).status, 200);
  const id = s2.res.body.account.id;
  const count = (sql) => env.SYNC_DB.raw.prepare(sql).get(id).n;
  assert.equal(count('SELECT COUNT(*) AS n FROM journals WHERE user_id = ?'), 0);
  assert.equal(count('SELECT COUNT(*) AS n FROM sessions WHERE user_id = ?'), 0);
  assert.equal(count('SELECT COUNT(*) AS n FROM credentials WHERE user_id = ?'), 0);
  assert.equal(count('SELECT COUNT(*) AS n FROM users WHERE id = ?'), 0);
  assert.equal((await sync(J.empty(), s2)).status, 401);
});

test('sign-up has its own per-IP limit', async () => {
  const { call, env } = setup();
  env.SIGNUP_LIMIT = { limit: async () => ({ success: false }) };
  assert.equal((await call('POST', '/api/auth/register/options', {})).status, 429);
  assert.equal((await call('POST', '/api/auth/login/options', {})).status, 200);
});

const LIMITS = [['AUTH_LIMIT', '/api/auth/login/options'], ['SIGNUP_LIMIT', '/api/auth/register/options'], ['SYNC_LIMIT', '/api/journal/sync']];

test('a missing rate-limit binding fails closed: 503 before any work', async () => {
  for (const [name, path] of LIMITS) {
    const { call, env, lib, signUp } = setup();
    const { token, id } = await signUp();
    const before = lib.calls.regOpts.length + lib.calls.authOpts.length;
    delete env[name];
    const r = await call('POST', path, path === '/api/journal/sync' ? { account: id, journal: J.empty() } : {}, { cookie: token });
    assert.deepEqual([r.status, r.body], [503, { error: 'unavailable' }], name);
    assert.equal(lib.calls.regOpts.length + lib.calls.authOpts.length, before, name);
  }
  const { call, env } = setup();
  delete env.AUTH_LIMIT;
  assert.equal((await call('GET', '/api/session')).status, 200); // a read has no limit
  assert.equal((await call('POST', '/api/auth/logout', {})).status, 200); // nor does signing out
});

test('on localhost (npm run dev) a missing rate-limit binding lets requests through', async () => {
  const dev = 'http://localhost:8787';
  const { call, env, signUp, sync } = setup({ RP_ID: 'localhost', ORIGIN: dev, origin: dev });
  for (const [name] of LIMITS) delete env[name];
  const who = await signUp();
  assert.equal(who.res.status, 200);
  assert.equal((await call('POST', '/api/auth/login/options', {})).status, 200);
  assert.equal((await sync(J.empty(), who)).status, 200);
});

test('a sync after the account is gone does not re-create its journal', async () => {
  const { signUp, sync, env } = setup();
  const who = await signUp();
  const { res } = who;
  env.SYNC_DB.raw.prepare('DELETE FROM journals').run();
  env.SYNC_DB.raw.prepare('DELETE FROM users').run();
  const r = await sync(J.empty(), who);
  assert.equal(r.status, 401);
  assert.equal(env.SYNC_DB.raw.prepare('SELECT COUNT(*) AS n FROM journals WHERE user_id = ?').get(res.body.account.id).n, 0);
});

test('the sign-up cap is checked again at verify', async () => {
  const { call, env } = setup();
  const o = await call('POST', '/api/auth/register/options', {});
  const ins = env.SYNC_DB.raw.prepare('INSERT INTO users (id, label, created) VALUES (?, ?, ?)');
  for (let i = 0; i < 300; i++) ins.run(`u${i}`, 'x', T0 - 1000);
  const v = await call('POST', '/api/auth/register/verify', { challengeId: o.body.challengeId, response: { id: 'c', ok: true, challenge: o.body.options.challenge } });
  assert.equal(v.status, 503);
});

test('an oversized body is refused from content-length before it is read', async () => {
  const { env, signUp } = setup();
  const { token, id } = await signUp();
  const req = new Request(`${ORIGIN}/api/journal/sync`, { method: 'POST', headers: { origin: ORIGIN, cookie: `__Host-test_s=${token}`, 'content-length': String(600 * 1024) }, body: JSON.stringify({ account: id, journal: J.empty() }) });
  const res = await handleApi(req, env, { lib: stubLib(), now: T0 });
  assert.equal(res.status, 413);
});

test('a body with no content-length is read only up to the cap', async () => {
  const { env, signUp } = setup();
  const { token } = await signUp();
  const { body, seen } = chunked(Array.from({ length: 32 }, () => new Uint8Array(64 * 1024).fill(0x20))); // 2 MiB, four times the cap
  const req = new Request(`${ORIGIN}/api/journal/sync`, { method: 'POST', headers: { origin: ORIGIN, cookie: `__Host-test_s=${token}` }, body, duplex: 'half' });
  assert.equal(req.headers.get('content-length'), null);
  const res = await handleApi(req, env, { lib: stubLib(), now: T0 });
  assert.equal(res.status, 413);
  assert.ok(seen.pulled <= 10, `${seen.pulled} of 32 chunks read`); // 8 chunks fill the cap; the 9th passes it
  assert.equal(seen.cancelled, true);
});

test('a body with no content-length under the cap syncs, with a character split across chunks', async () => {
  const { env, signUp } = setup();
  const { token, id } = await signUp();
  const j = J.empty();
  J.addEntry(j, { unit: 1, text: '潛龍 under water' }, '2026-11-25T10:00:00.000Z');
  const bytes = new TextEncoder().encode(JSON.stringify({ account: id, journal: j }));
  const cut = bytes.indexOf(0xE9) + 1; // after the first of 龍's three bytes (E9 BE 8D)
  assert.ok(cut > 0);
  const { body } = chunked([bytes.slice(0, cut), bytes.slice(cut)]);
  const req = new Request(`${ORIGIN}/api/journal/sync`, { method: 'POST', headers: { origin: ORIGIN, cookie: `__Host-test_s=${token}` }, body, duplex: 'half' });
  const res = await handleApi(req, env, { lib: stubLib(), now: T0 });
  assert.equal(res.status, 200);
  assert.deepEqual((await res.json()).journal.entries.map((e) => e.text), ['潛龍 under water']);
});

test('a server error answers 500 and never echoes the journal', async () => {
  const { signUp, sync, env } = setup();
  const who = await signUp();
  const realPrepare = env.SYNC_DB.prepare;
  env.SYNC_DB.prepare = (sql) => { if (sql.startsWith('UPDATE journals')) throw new Error('write failed: private words'); return realPrepare(sql); };
  const j = J.empty();
  J.addEntry(j, { unit: 1, text: 'private words' }, '2026-11-25T10:00:00.000Z');
  const r = await sync(j, who);
  assert.equal(r.status, 500);
  assert.deepEqual(r.body, { error: 'server' });
});

test('without RP_ID or ORIGIN no passkey or sync write runs', async () => {
  for (const missing of ['RP_ID', 'ORIGIN']) {
    const { call, env, lib } = setup();
    delete env[missing];
    assert.equal((await call('POST', '/api/auth/register/options', {})).status, 503, missing);
    assert.equal((await call('POST', '/api/auth/login/options', {})).status, 503, missing);
    assert.equal(lib.calls.regOpts.length + lib.calls.authOpts.length, 0, missing);
    assert.equal((await call('GET', '/api/session')).status, 200, missing); // a read needs neither
  }
});

test('the cookie name must keep the __Host- prefix', () => {
  for (const cookie of ['test_s', 'Host-test_s', '__Secure-test_s', '__Host-a;b', undefined]) {
    assert.throws(() => makeSyncApi({ ...CFG, cookie }), /__Host-/, String(cookie));
  }
  assert.doesNotThrow(() => makeSyncApi(CFG));
});

test('with a journal, the core Worker sends the sync paths to the sync API', async () => {
  const w = makeWorker({ events: ['view'], ...CFG, lib: stubLib() });
  const env = { SYNC_DB: fakeD1(SCHEMA), RP_ID, ORIGIN, ...openLimits(), ASSETS: { fetch: async () => new Response('asset') } };
  const s = await w.fetch(new Request(`${ORIGIN}/api/session`), env);
  assert.deepEqual([s.status, await s.json()], [200, { account: null }]);
  const o = await w.fetch(new Request(`${ORIGIN}/api/auth/login/options`, { method: 'POST', body: '{}', headers: { origin: ORIGIN } }), env);
  assert.equal(o.status, 200);
  assert.ok((await o.json()).challengeId);
  const nope = await w.fetch(new Request(`${ORIGIN}/api/nope`), env);
  assert.deepEqual([nope.status, nope.headers.get('cache-control')], [404, 'no-store']);
  assert.equal((await w.fetch(new Request(`${ORIGIN}/api/e`), env)).status, 405);
  assert.equal(await (await w.fetch(new Request(`${ORIGIN}/h/1`), env)).text(), 'asset');
});

test('a sync names its account: a session of another account takes nothing, and no account is no sync', async () => {
  const { call, signUp, sync, env } = setup();
  const a = await signUp('cred-a');
  const b = await signUp('cred-b');
  const mine = J.empty();
  J.addEntry(mine, { unit: 1, text: 'A only' }, '2026-11-25T10:00:00.000Z');
  // Another tab signed in to B, so this tab's request for A goes out with B's cookie.
  const r = await sync(mine, b, a.id);
  assert.deepEqual([r.status, r.body], [409, { error: 'account-changed' }]);
  const stored = (id) => env.SYNC_DB.raw.prepare('SELECT data, rev FROM journals WHERE user_id = ?').get(id);
  assert.equal(stored(b.id).rev, 0, "B's journal is untouched");
  assert.ok(!stored(b.id).data.includes('A only'));
  assert.equal((await call('POST', '/api/journal/sync', { journal: mine }, { cookie: a.token })).status, 409, 'no account named');
  assert.equal((await sync(mine, a)).status, 200);
  assert.ok(stored(a.id).data.includes('A only'));
});

test('delete needs the account it deletes: a session of another account deletes nothing', async () => {
  const { call, signUp, env } = setup();
  const a = await signUp('cred-a');
  const b = await signUp('cred-b');
  const rows = (id) => env.SYNC_DB.raw.prepare('SELECT COUNT(*) AS n FROM users WHERE id = ?').get(id).n
    + env.SYNC_DB.raw.prepare('SELECT COUNT(*) AS n FROM journals WHERE user_id = ?').get(id).n;
  for (const body of [{ account: a.id, rev: 0 }, { rev: 0 }, {}]) {
    const r = await call('DELETE', '/api/account', body, { cookie: b.token }); // the confirm showed A; the cookie is B's now
    assert.deepEqual([r.status, r.body], [409, { error: 'account-changed' }], JSON.stringify(body));
  }
  assert.deepEqual([rows(a.id), rows(b.id)], [2, 2], 'both accounts are whole');
  assert.equal((await call('DELETE', '/api/account', { account: b.id, rev: 0 }, { cookie: b.token })).status, 200);
  assert.deepEqual([rows(a.id), rows(b.id)], [2, 0]);
});

test('a login whose counter does not move past the stored one starts no session; counter-0 passkeys still sign in', async () => {
  const { call, signUp, lib, env, tokenOf } = setup();
  const { id } = await signUp('cred-c');
  // The stub does not check counters, as if each login had read the stored counter before the other wrote it.
  const login = async (counter) => {
    lib.nextCounter = counter;
    const o = await call('POST', '/api/auth/login/options', {});
    return call('POST', '/api/auth/login/verify', { challengeId: o.body.challengeId, response: { id: 'cred-c', ok: true, challenge: o.body.options.challenge, response: { userHandle: id } } });
  };
  const sessions = () => env.SYNC_DB.raw.prepare('SELECT COUNT(*) AS n FROM sessions').get().n;
  const stored = () => env.SYNC_DB.raw.prepare('SELECT counter FROM credentials').get().counter;
  for (let i = 0; i < 2; i++) assert.equal((await login(0)).status, 200, 'a passkey that always sends 0');
  assert.equal((await login(7)).status, 200);
  assert.equal(stored(), 7);
  const before = sessions();
  for (const c of [6, 7, 0]) {
    const r = await login(c);
    assert.deepEqual([r.status, r.body, tokenOf(r)], [400, { error: 'verify' }, undefined], `counter ${c} after 7`);
  }
  assert.equal(sessions(), before, 'no session for a counter that did not advance');
  assert.equal(stored(), 7);
  assert.equal((await login(8)).status, 200);
  assert.equal(stored(), 8);
});

// ---- F2, F11: a delete names the rev the client holds; the body must be readable ----

test('delete deletes only while the server copy still has the rev the client confirmed', async () => {
  const { call, signUp, sync, env } = setup();
  const a = await signUp('cred-a');
  const count = (sql) => env.SYNC_DB.raw.prepare(sql).get(a.id).n;
  const all = () => ['SELECT COUNT(*) AS n FROM journals WHERE user_id = ?', 'SELECT COUNT(*) AS n FROM sessions WHERE user_id = ?',
    'SELECT COUNT(*) AS n FROM credentials WHERE user_id = ?', 'SELECT COUNT(*) AS n FROM users WHERE id = ?'].map(count);
  const j = J.empty();
  J.addEntry(j, { unit: 1, text: 'from another device' }, '2026-11-25T10:00:00.000Z');
  assert.equal((await sync(j, a)).body.rev, 1); // another device uploads after this browser's answer (rev 0)
  const r = await call('DELETE', '/api/account', { account: a.id, rev: 0 }, { cookie: a.token });
  assert.deepEqual([r.status, r.body], [409, { error: 'changed' }]);
  assert.deepEqual(all(), [1, 1, 1, 1], 'nothing was deleted');
  const ok = await call('DELETE', '/api/account', { account: a.id, rev: 1 }, { cookie: a.token });
  assert.equal(ok.status, 200);
  assert.ok(ok.headers.get('set-cookie').includes('Max-Age=0'));
  assert.deepEqual(all(), [0, 0, 0, 0]);
});

test('every delete statement checks the rev in one batch, and the journal row goes last', async () => {
  const { call, signUp, env } = setup();
  const a = await signUp('cred-a');
  const batches = [];
  const inner = env.SYNC_DB.batch;
  env.SYNC_DB.batch = (list) => { batches.push(list.map((st) => st.sql)); return inner(list); };
  assert.equal((await call('DELETE', '/api/account', { account: a.id, rev: 0 }, { cookie: a.token })).status, 200);
  const del = batches.find((b) => b.some((q) => q.startsWith('DELETE FROM users')));
  assert.ok(del, 'one batch deletes the account');
  assert.match(del.at(-1), /^DELETE FROM journals WHERE user_id = \? AND rev = \?$/);
  for (const q of del.slice(0, -1)) assert.match(q, /EXISTS \(SELECT 1 FROM journals WHERE user_id = \? AND rev = \?\)/, q);
});

test('a delete body must be JSON under the cap with a numeric rev: empty or bad JSON is 400, over the cap 413', async () => {
  const { call, signUp, env } = setup();
  const a = await signUp('cred-a');
  const users = () => env.SYNC_DB.raw.prepare('SELECT COUNT(*) AS n FROM users WHERE id = ?').get(a.id).n;
  for (const [what, body] of [['empty', undefined], ['empty string', ''], ['bad JSON', '{"account":'], ['not an object', '7'],
    ['no rev', { account: a.id }], ['rev not a number', { account: a.id, rev: '0' }]]) {
    const r = await call('DELETE', '/api/account', body, { cookie: a.token });
    assert.deepEqual([r.status, r.body], [400, { error: 'invalid' }], what);
  }
  const big = JSON.stringify({ account: a.id, rev: 0, pad: 'x'.repeat(512 * 1024) });
  const r = await call('DELETE', '/api/account', big, { cookie: a.token });
  assert.deepEqual([r.status, r.body], [413, { error: 'too-large' }]);
  assert.equal(users(), 1, 'nothing was deleted');
});

// ---- R3: only a logout and a delete that worked clear the cookie ----

test('a 401 from sync, session, or delete never clears the cookie; logout and a good delete do', async () => {
  const { call, signUp, sync, setNow } = setup();
  const a = await signUp('cred-r3');
  setNow(T0 + 401 * DAY); // the session expired
  const answers = [
    await sync(J.empty(), a),
    await call('DELETE', '/api/account', { account: a.id, rev: 0 }, { cookie: a.token }),
    await call('GET', '/api/session', undefined, { cookie: a.token }),
    await call('POST', '/api/journal/sync', { account: a.id, journal: J.empty() }, { cookie: 'no-such-token' }),
  ];
  assert.deepEqual(answers.map((r) => r.status), [401, 401, 200, 401]);
  for (const r of answers) assert.equal(r.headers.get('set-cookie'), null, 'no set-cookie');
  setNow(T0);
  const b = await signUp('cred-r3b');
  const bad = await call('DELETE', '/api/account', { account: b.id, rev: 99 }, { cookie: b.token }); // 409: nothing deleted
  assert.equal(bad.status, 409);
  assert.equal(bad.headers.get('set-cookie'), null);
  const out = await call('POST', '/api/auth/logout', {}, { cookie: b.token });
  assert.ok(out.headers.get('set-cookie').includes('Max-Age=0'));
});

test('the daily cookie refresh comes only on GET /api/session; a sync answer never sets a cookie or uses up the refresh', async () => {
  const { call, sync, signUp, setNow } = setup();
  const a = await signUp('cred-v5');
  setNow(T0 + 2 * DAY); // due for the daily refresh
  const wrong = await sync(J.empty(), a, 'someone-else'); // 409 account-changed
  assert.equal(wrong.status, 409);
  assert.equal(wrong.headers.get('set-cookie'), null);
  const ok = await sync(J.empty(), a);
  assert.equal(ok.status, 200);
  assert.equal(ok.headers.get('set-cookie'), null, 'a late sync answer must not bring back an old cookie');
  const s = await call('GET', '/api/session', undefined, { cookie: a.token });
  assert.ok(s.headers.get('set-cookie').includes('__Host-test_s='), 'the startup check still slides the session');
});

// ---- R4: a counter-0 login gets a session only while the stored counter is still 0 ----

test('a counter-0 login whose stored counter rose meanwhile (to 5) starts no session', async () => {
  const { call, signUp, lib, env, tokenOf } = setup();
  const { id } = await signUp('cred-z');
  const verify = lib.verifyAuthenticationResponse;
  // The check read counter 0; another login raises it to 5 before this one writes.
  lib.verifyAuthenticationResponse = async (o) => {
    const r = await verify(o);
    env.SYNC_DB.raw.prepare('UPDATE credentials SET counter = 5 WHERE id = ?').run('cred-z');
    return r;
  };
  lib.nextCounter = 0;
  const sessions = () => env.SYNC_DB.raw.prepare('SELECT COUNT(*) AS n FROM sessions').get().n;
  const before = sessions();
  const o = await call('POST', '/api/auth/login/options', {});
  const r = await call('POST', '/api/auth/login/verify', { challengeId: o.body.challengeId, response: { id: 'cred-z', ok: true, challenge: o.body.options.challenge, response: { userHandle: id } } });
  assert.deepEqual([r.status, r.body, tokenOf(r)], [400, { error: 'verify' }, undefined]);
  assert.equal(sessions(), before);
  assert.equal(env.SYNC_DB.raw.prepare('SELECT counter FROM credentials WHERE id = ?').get('cred-z').counter, 5);
});
