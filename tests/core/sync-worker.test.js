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
  return { env, lib, call, signUp, tokenOf, setNow: (t) => { now = t; } };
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
  const { call, signUp, setNow } = setup();
  assert.equal((await call('POST', '/api/journal/sync', { journal: J.empty() })).status, 401);
  const { token } = await signUp();
  setNow(T0 + 401 * DAY);
  assert.equal((await call('POST', '/api/journal/sync', { journal: J.empty() }, { cookie: token })).status, 401);
});

test('sync merges two devices, strips lastExportAt, and a repeat sync keeps rev', async () => {
  const { call, signUp, env } = setup();
  const { token } = await signUp();
  const phone = J.empty();
  J.addEntry(phone, { unit: 1, text: 'phone' }, '2026-11-25T10:00:00.000Z');
  phone.lastExportAt = '2026-11-20T00:00:00.000Z';
  const desk = J.empty();
  J.addEntry(desk, { unit: 2, text: 'desk' }, '2026-11-25T11:00:00.000Z');
  const r1 = await call('POST', '/api/journal/sync', { journal: phone }, { cookie: token });
  assert.equal(r1.body.rev, 1);
  assert.equal('lastExportAt' in r1.body.journal, false);
  const r2 = await call('POST', '/api/journal/sync', { journal: desk }, { cookie: token });
  assert.equal(r2.body.rev, 2);
  assert.deepEqual(r2.body.journal.entries.map((e) => e.text), ['phone', 'desk']);
  assert.ok(!env.SYNC_DB.raw.prepare('SELECT data FROM journals').get().data.includes('lastExportAt'));
  const r3 = await call('POST', '/api/journal/sync', { journal: r2.body.journal }, { cookie: token });
  assert.equal(r3.body.rev, 2);
});

test('a removed draw stays removed on the server', async () => {
  const { call, signUp } = setup();
  const { token } = await signUp();
  const a = J.empty();
  const d = J.recordDraw(a, { unit: 5 }, '2026-11-25T10:00:00.000Z');
  await call('POST', '/api/journal/sync', { journal: a }, { cookie: token });
  const b = structuredClone(a);
  J.remove(a, d.id, '2026-11-25T10:05:00.000Z');
  await call('POST', '/api/journal/sync', { journal: a }, { cookie: token });
  const r = await call('POST', '/api/journal/sync', { journal: b }, { cookie: token });
  assert.equal(r.body.journal.draws.length, 0);
});

test('a stale rev is re-read and merged, not overwritten', async () => {
  const { call, signUp, env } = setup();
  const { token } = await signUp();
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
  const r = await call('POST', '/api/journal/sync', { journal: mine }, { cookie: token });
  assert.equal(r.status, 200);
  assert.deepEqual(r.body.journal.entries.map((e) => e.text).sort(), ['mine', 'other device']);
  assert.equal(r.body.rev, 2);
});

test('sync refuses a body over 512 KB and an invalid journal', async () => {
  const { call, signUp } = setup();
  const { token } = await signUp();
  const big = J.empty();
  J.addEntry(big, { unit: 1, text: 'x'.repeat(530 * 1024) }, '2026-11-25T10:00:00.000Z');
  assert.equal((await call('POST', '/api/journal/sync', { journal: big }, { cookie: token })).status, 413);
  assert.equal((await call('POST', '/api/journal/sync', { journal: { version: 2 } }, { cookie: token })).status, 400);
  assert.equal((await call('POST', '/api/journal/sync', 'not json', { cookie: token })).status, 400);
});

test('a journal of another app is refused', async () => {
  const { call, signUp, env } = setup();
  const { token } = await signUp();
  const theirs = { ...J.empty(), app: 'other' };
  const r = await call('POST', '/api/journal/sync', { journal: theirs }, { cookie: token });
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
  const { call, signUp, env } = setup();
  const { token } = await signUp();
  env.SYNC_LIMIT = { limit: async () => ({ success: false }) };
  const r = await call('POST', '/api/journal/sync', { journal: J.empty() }, { cookie: token });
  assert.equal(r.status, 429);
  assert.equal(r.body.error, 'slow-down');
});

test('logout ends the session; delete account removes every row', async () => {
  const { call, signUp, env } = setup();
  const s1 = await signUp('c1');
  const out = await call('POST', '/api/auth/logout', {}, { cookie: s1.token });
  assert.ok(out.headers.get('set-cookie').includes('Max-Age=0'));
  assert.equal((await call('GET', '/api/session', undefined, { cookie: s1.token })).body.account, null);
  const s2 = await signUp('c2');
  assert.equal((await call('DELETE', '/api/account', undefined, { cookie: s2.token })).status, 200);
  const id = s2.res.body.account.id;
  const count = (sql) => env.SYNC_DB.raw.prepare(sql).get(id).n;
  assert.equal(count('SELECT COUNT(*) AS n FROM journals WHERE user_id = ?'), 0);
  assert.equal(count('SELECT COUNT(*) AS n FROM sessions WHERE user_id = ?'), 0);
  assert.equal(count('SELECT COUNT(*) AS n FROM credentials WHERE user_id = ?'), 0);
  assert.equal(count('SELECT COUNT(*) AS n FROM users WHERE id = ?'), 0);
  assert.equal((await call('POST', '/api/journal/sync', { journal: J.empty() }, { cookie: s2.token })).status, 401);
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
    const { token } = await signUp();
    const before = lib.calls.regOpts.length + lib.calls.authOpts.length;
    delete env[name];
    const r = await call('POST', path, path === '/api/journal/sync' ? { journal: J.empty() } : {}, { cookie: token });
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
  const { call, env, signUp } = setup({ RP_ID: 'localhost', ORIGIN: dev, origin: dev });
  for (const [name] of LIMITS) delete env[name];
  const { res, token } = await signUp();
  assert.equal(res.status, 200);
  assert.equal((await call('POST', '/api/auth/login/options', {})).status, 200);
  assert.equal((await call('POST', '/api/journal/sync', { journal: J.empty() }, { cookie: token })).status, 200);
});

test('a sync after the account is gone does not re-create its journal', async () => {
  const { call, signUp, env } = setup();
  const { token, res } = await signUp();
  env.SYNC_DB.raw.prepare('DELETE FROM journals').run();
  env.SYNC_DB.raw.prepare('DELETE FROM users').run();
  const r = await call('POST', '/api/journal/sync', { journal: J.empty() }, { cookie: token });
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
  const { token } = await signUp();
  const req = new Request(`${ORIGIN}/api/journal/sync`, { method: 'POST', headers: { origin: ORIGIN, cookie: `__Host-test_s=${token}`, 'content-length': String(600 * 1024) }, body: JSON.stringify({ journal: J.empty() }) });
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
  const { token } = await signUp();
  const j = J.empty();
  J.addEntry(j, { unit: 1, text: '潛龍 under water' }, '2026-11-25T10:00:00.000Z');
  const bytes = new TextEncoder().encode(JSON.stringify({ journal: j }));
  const cut = bytes.indexOf(0xE9) + 1; // after the first of 龍's three bytes (E9 BE 8D)
  assert.ok(cut > 0);
  const { body } = chunked([bytes.slice(0, cut), bytes.slice(cut)]);
  const req = new Request(`${ORIGIN}/api/journal/sync`, { method: 'POST', headers: { origin: ORIGIN, cookie: `__Host-test_s=${token}` }, body, duplex: 'half' });
  const res = await handleApi(req, env, { lib: stubLib(), now: T0 });
  assert.equal(res.status, 200);
  assert.deepEqual((await res.json()).journal.entries.map((e) => e.text), ['潛龍 under water']);
});

test('a server error answers 500 and never echoes the journal', async () => {
  const { call, signUp, env } = setup();
  const { token } = await signUp();
  const realPrepare = env.SYNC_DB.prepare;
  env.SYNC_DB.prepare = (sql) => { if (sql.startsWith('UPDATE journals')) throw new Error('write failed: private words'); return realPrepare(sql); };
  const j = J.empty();
  J.addEntry(j, { unit: 1, text: 'private words' }, '2026-11-25T10:00:00.000Z');
  const r = await call('POST', '/api/journal/sync', { journal: j }, { cookie: token });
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
