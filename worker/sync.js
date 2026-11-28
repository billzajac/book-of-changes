// Optional journal sync: passkey sign-in and one merged journal per account. (Core.)
// Routes: /api/auth/*, /api/session, /api/journal/sync, /api/account. D1 binding SYNC_DB (schema
// worker/sync-schema.sql), vars RP_ID and ORIGIN, rate limits AUTH_LIMIT, SYNC_LIMIT, SIGNUP_LIMIT.
// The server merges with the pack's own journal store, the same merge() the browser uses, so a sync
// never drops an entry that only one side has. No response ever echoes a request body.
import {
  generateRegistrationOptions, verifyRegistrationResponse,
  generateAuthenticationOptions, verifyAuthenticationResponse,
} from '@simplewebauthn/server';
import { readCapped } from './body.js';

const DAY = 86400000;
const SESSION_DAYS = 400;
const CHALLENGE_MS = 5 * 60000;
const MAX_BODY = 512 * 1024;
const SIGNUPS_PER_DAY = 300;
const ALGORITHMS = [-7, -257]; // ES256, RS256
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const ROUTES = new Set([
  'POST /api/auth/register/options', 'POST /api/auth/register/verify', 'POST /api/auth/login/options',
  'POST /api/auth/login/verify', 'POST /api/auth/logout', 'GET /api/session', 'POST /api/journal/sync', 'DELETE /api/account',
]);

const LIB = { generateRegistrationOptions, verifyRegistrationResponse, generateAuthenticationOptions, verifyAuthenticationResponse };

const enc = new TextEncoder();
const b64url = (bytes) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64url = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (s.length % 4)) % 4)), (c) => c.charCodeAt(0));
const randomId = (n = 32) => b64url(crypto.getRandomValues(new Uint8Array(n)));
async function sha256(s) {
  return b64url(new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(s))));
}

function json(body, status = 200, headers = {}) {
  return new Response(JSON.stringify(body), {
    status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...headers },
  });
}
const err = (status, error) => json({ error }, status);

/** Same-site writes only: Origin must be ours, or (no Origin) the browser says same-origin. */
function sameOrigin(request, env) {
  const origin = request.headers.get('origin');
  if (origin) return origin === env.ORIGIN;
  return request.headers.get('sec-fetch-site') === 'same-origin';
}

/**
 * The refusal when this client is over a per-IP limit, else null. A missing binding fails closed (503),
 * so a deploy that loses its limits cannot take sign-ups and syncs without them; only on localhost
 * (`npm run dev`, RP_ID "localhost") may a request go on without one.
 */
async function overLimit(binding, request, env) {
  if (!binding?.limit) return env.RP_ID === 'localhost' ? null : err(503, 'unavailable');
  const key = request.headers.get('cf-connecting-ip') || 'unknown'; // used for the count only, never stored
  const { success } = await binding.limit({ key });
  return success ? null : err(429, 'slow-down');
}

async function sweep(db, now) {
  await db.batch([
    db.prepare('DELETE FROM challenges WHERE expires < ?').bind(now),
    db.prepare('DELETE FROM sessions WHERE expires < ?').bind(now),
  ]);
}

async function signupsFull(db, now) {
  const { n } = await db.prepare('SELECT COUNT(*) AS n FROM users WHERE created > ?').bind(now - DAY).first();
  return n >= SIGNUPS_PER_DAY;
}

/** A challenge is used once: it is deleted as it is read, whatever happens next. */
async function takeChallenge(db, id, kind, now) {
  if (typeof id !== 'string') return null;
  const row = await db.prepare('DELETE FROM challenges WHERE id = ? RETURNING challenge, kind, user_id, label, expires').bind(id).first();
  if (!row || row.kind !== kind || row.expires < now) return null;
  return row;
}

async function readJson(request) {
  const text = await readCapped(request, MAX_BODY);
  if (text === null) return { tooLarge: true };
  try { return { body: JSON.parse(text) }; } catch { return { body: null }; }
}

/**
 * The sync API with the pack's values.
 * @param {object} o
 * @param {object} o.journal  the pack's journal store (makeJournal): validate, merge, syncCore, sameCore, empty
 * @param {string} o.rpName  the site name that the passkey sheet shows
 * @param {string} o.accountLabel  the account and passkey name: "<accountLabel> · 25 Nov 2026"
 * @param {string} o.cookie  the session cookie; the name must start with __Host- (Secure, no Domain, Path=/)
 * @param {object} [o.lib]  the WebAuthn library (tests pass a stub)
 * @returns {(request: Request, env: object, o?: {lib?: object, now?: number}) => Promise<Response | null>}
 *   null when the path is not a sync path
 */
export function makeSyncApi({ journal, rpName, accountLabel, cookie: cookieName, lib: defaultLib = LIB }) {
  if (typeof cookieName !== 'string' || !/^__Host-[\w-]+$/.test(cookieName)) {
    throw new Error(`makeSyncApi: the session cookie name must start with __Host- (got ${cookieName})`);
  }
  const setCookie = (token) => `${cookieName}=${token}; Path=/; Max-Age=${SESSION_DAYS * 86400}; HttpOnly; Secure; SameSite=Strict`;
  const clearCookie = `${cookieName}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Strict`;
  const emptyData = () => JSON.stringify(journal.syncCore(journal.empty()));

  function label(now) {
    const d = new Date(now);
    return `${accountLabel} · ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
  }

  function readCookie(request) {
    const raw = request.headers.get('cookie') || '';
    for (const part of raw.split(';')) {
      const [k, ...v] = part.trim().split('=');
      if (k === cookieName) return v.join('=');
    }
    return null;
  }

  async function startSession(db, userId, now) {
    const token = randomId();
    await db.prepare('INSERT INTO sessions (token_hash, user_id, expires, refreshed) VALUES (?, ?, ?, ?)')
      .bind(await sha256(token), userId, now + SESSION_DAYS * DAY, now).run();
    return setCookie(token);
  }

  /**
   * The signed-in account, or null. With `slide` (only GET /api/session, at app start), it slides the expiry at
   * most once a day and returns the new cookie. Other answers set no cookie: a late answer must not bring back
   * a cookie that a logout ended.
   */
  async function currentUser(request, db, now, { slide = false } = {}) {
    const token = readCookie(request);
    if (!token) return null;
    const hash = await sha256(token);
    const row = await db.prepare(
      'SELECT s.user_id AS id, s.refreshed AS refreshed, u.label AS label FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ? AND s.expires > ?',
    ).bind(hash, now).first();
    if (!row) return null;
    let renewed = null;
    if (slide && now - row.refreshed > DAY) {
      await db.prepare('UPDATE sessions SET expires = ?, refreshed = ? WHERE token_hash = ?').bind(now + SESSION_DAYS * DAY, now, hash).run();
      renewed = setCookie(token);
    }
    return { id: row.id, label: row.label, cookie: renewed, hash };
  }

  async function registerOptions(env, lib, now) {
    const db = env.SYNC_DB;
    await sweep(db, now);
    if (await signupsFull(db, now)) return err(503, 'signups-full');
    const userBytes = crypto.getRandomValues(new Uint8Array(16));
    const name = label(now);
    const options = await lib.generateRegistrationOptions({
      rpName, rpID: env.RP_ID, userID: userBytes, userName: name, userDisplayName: name,
      attestationType: 'none', supportedAlgorithmIDs: ALGORITHMS,
      authenticatorSelection: { residentKey: 'required', requireResidentKey: true, userVerification: 'required' },
    });
    const challengeId = randomId(16);
    await db.prepare('INSERT INTO challenges (id, challenge, kind, user_id, label, expires) VALUES (?, ?, ?, ?, ?, ?)')
      .bind(challengeId, options.challenge, 'reg', b64url(userBytes), name, now + CHALLENGE_MS).run();
    return json({ challengeId, options });
  }

  async function registerVerify(request, env, lib, now) {
    const db = env.SYNC_DB;
    const { body } = await readJson(request);
    const ch = await takeChallenge(db, body?.challengeId, 'reg', now);
    if (!ch) return err(400, 'challenge');
    if (await signupsFull(db, now)) return err(503, 'signups-full'); // again here: options fetched early must not pass the cap
    let info;
    try {
      const r = await lib.verifyRegistrationResponse({
        response: body.response, expectedChallenge: ch.challenge, expectedOrigin: env.ORIGIN, expectedRPID: env.RP_ID,
        requireUserVerification: true, supportedAlgorithmIDs: ALGORITHMS,
      });
      if (!r.verified) return err(400, 'verify');
      info = r.registrationInfo;
    } catch { return err(400, 'verify'); }
    const { credential } = info;
    await db.batch([
      db.prepare('INSERT INTO users (id, label, created) VALUES (?, ?, ?)').bind(ch.user_id, ch.label, now),
      db.prepare('INSERT INTO credentials (id, user_id, public_key, counter, created) VALUES (?, ?, ?, ?, ?)')
        .bind(credential.id, ch.user_id, b64url(credential.publicKey), credential.counter || 0, now),
      db.prepare('INSERT INTO journals (user_id, data, rev, updated) VALUES (?, ?, 0, ?)').bind(ch.user_id, emptyData(), now),
    ]);
    const session = await startSession(db, ch.user_id, now);
    return json({ account: { id: ch.user_id, label: ch.label } }, 200, { 'set-cookie': session });
  }

  async function loginOptions(env, lib, now) {
    const db = env.SYNC_DB;
    await sweep(db, now);
    const options = await lib.generateAuthenticationOptions({ rpID: env.RP_ID, userVerification: 'required', allowCredentials: [] });
    const challengeId = randomId(16);
    await db.prepare('INSERT INTO challenges (id, challenge, kind, user_id, label, expires) VALUES (?, ?, ?, NULL, NULL, ?)')
      .bind(challengeId, options.challenge, 'auth', now + CHALLENGE_MS).run();
    return json({ challengeId, options });
  }

  async function loginVerify(request, env, lib, now) {
    const db = env.SYNC_DB;
    const { body } = await readJson(request);
    const ch = await takeChallenge(db, body?.challengeId, 'auth', now);
    if (!ch) return err(400, 'challenge');
    const credId = body?.response?.id;
    if (typeof credId !== 'string') return err(400, 'verify');
    const cred = await db.prepare(
      'SELECT c.id, c.user_id, c.public_key, c.counter, u.label FROM credentials c JOIN users u ON u.id = c.user_id WHERE c.id = ?',
    ).bind(credId).first();
    if (!cred) return err(404, 'unknown-passkey');
    const handle = body.response.response?.userHandle;
    if (handle && handle !== cred.user_id) return err(400, 'verify');
    let newCounter;
    try {
      const r = await lib.verifyAuthenticationResponse({
        response: body.response, expectedChallenge: ch.challenge, expectedOrigin: env.ORIGIN, expectedRPID: env.RP_ID,
        credential: { id: cred.id, publicKey: unb64url(cred.public_key), counter: cred.counter }, requireUserVerification: true,
      });
      if (!r.verified) return err(400, 'verify');
      newCounter = r.authenticationInfo.newCounter;
    } catch { return err(400, 'verify'); }
    // A counter must move up. Two logins can check against the same stored counter; only the one that still
    // raises it here gets a session. A passkey that always sends 0 (many do) has nothing to raise: its login
    // counts only while the stored counter is still 0, checked in the same statement (another login may have
    // raised it since the read above).
    const next = newCounter || 0;
    const res = next > 0
      ? await db.prepare('UPDATE credentials SET counter = ? WHERE id = ? AND counter < ?').bind(next, cred.id, next).run()
      : await db.prepare('UPDATE credentials SET counter = 0 WHERE id = ? AND counter = 0').bind(cred.id).run();
    if (res.meta?.changes !== 1) return err(400, 'verify');
    const session = await startSession(db, cred.user_id, now);
    return json({ account: { id: cred.user_id, label: cred.label } }, 200, { 'set-cookie': session });
  }

  async function sync(request, db, user, now) {
    const { body, tooLarge } = await readJson(request);
    if (tooLarge) return err(413, 'too-large');
    if (!body || typeof body !== 'object') return err(400, 'invalid');
    // The client names the account it sent this journal for. When another tab signed in to another account,
    // the cookie is that account's: its journal must not take this one.
    if (body.account !== user.id) return err(409, 'account-changed');
    const r = journal.validate(body.journal);
    if (!r.ok) return err(400, 'invalid');
    const incoming = r.journal;
    // Only for a live account: a sync racing an account delete must not re-create the row.
    await db.prepare('INSERT OR IGNORE INTO journals (user_id, data, rev, updated) SELECT ?, ?, 0, ? WHERE EXISTS (SELECT 1 FROM users WHERE id = ?)')
      .bind(user.id, emptyData(), now, user.id).run();
    for (let i = 0; i < 3; i++) {
      const row = await db.prepare('SELECT data, rev FROM journals WHERE user_id = ?').bind(user.id).first();
      if (!row) return err(401, 'signed-out');
      const stored = journal.validate(JSON.parse(row.data));
      const base = stored.ok ? stored.journal : journal.empty();
      const merged = journal.syncCore(journal.merge(base, incoming));
      if (journal.sameCore(merged, base)) return json({ journal: journal.syncCore(base), rev: row.rev });
      const data = JSON.stringify(merged);
      if (enc.encode(data).length > MAX_BODY) return err(413, 'too-large');
      const res = await db.prepare('UPDATE journals SET data = ?, rev = rev + 1, updated = ? WHERE user_id = ? AND rev = ?')
        .bind(data, now, user.id, row.rev).run();
      if (res.meta?.changes === 1) return json({ journal: merged, rev: row.rev + 1 });
    }
    return err(409, 'busy');
  }

  async function deleteAccount(request, db, user) {
    // The body must be readable: JSON under the cap. An empty body is no old client here (every client of
    // this app names its account), so it is refused like bad JSON.
    const text = await readCapped(request, MAX_BODY);
    if (text === null) return err(413, 'too-large');
    let body;
    try { body = JSON.parse(text); } catch { return err(400, 'invalid'); }
    if (!body || typeof body !== 'object') return err(400, 'invalid');
    // The client names the account the reader confirmed; a session switched since (in another tab) is not deleted.
    if (body.account !== user.id) return err(409, 'account-changed');
    // The client names the rev of the server copy that its storage holds. Another device can upload a newer
    // rev after that; then nothing is deleted. A client without a rev (a page cached before this rule) is
    // refused: it can try again after its update. Every statement checks the rev in the same batch, and the
    // journal row goes last, so the check sees the row until the end.
    if (!Number.isInteger(body.rev)) return err(400, 'invalid');
    const guard = 'EXISTS (SELECT 1 FROM journals WHERE user_id = ? AND rev = ?)';
    const out = await db.batch([
      db.prepare(`DELETE FROM sessions WHERE user_id = ? AND ${guard}`).bind(user.id, user.id, body.rev),
      db.prepare(`DELETE FROM credentials WHERE user_id = ? AND ${guard}`).bind(user.id, user.id, body.rev),
      db.prepare(`DELETE FROM users WHERE id = ? AND ${guard}`).bind(user.id, user.id, body.rev),
      db.prepare('DELETE FROM journals WHERE user_id = ? AND rev = ?').bind(user.id, body.rev),
    ]);
    if (out[3]?.meta?.changes !== 1) return err(409, 'changed');
    return json({ ok: true }, 200, { 'set-cookie': clearCookie });
  }

  /** Answers a sync route, or returns null when the path is not one. */
  return async function handleApi(request, env, { lib = defaultLib, now = Date.now() } = {}) {
    const { pathname } = new URL(request.url);
    const route = `${request.method} ${pathname}`;
    if (!ROUTES.has(route)) return pathname.startsWith('/api/') ? err(404, 'not-found') : null;
    const db = env.SYNC_DB;
    if (!db) return err(503, 'unavailable');
    if (request.method !== 'GET') {
      // Fail closed: without both vars a passkey would not be checked against this site's RP ID and origin.
      if (!env.RP_ID || !env.ORIGIN) return err(503, 'unavailable');
      if (!sameOrigin(request, env)) return err(403, 'origin');
    }
    try {
      if (pathname.startsWith('/api/auth/') && pathname !== '/api/auth/logout') {
        const refused = await overLimit(env.AUTH_LIMIT, request, env);
        if (refused) return refused;
      }
      switch (route) {
        case 'POST /api/auth/register/options':
          return (await overLimit(env.SIGNUP_LIMIT, request, env)) || await registerOptions(env, lib, now);
        case 'POST /api/auth/register/verify': return await registerVerify(request, env, lib, now);
        case 'POST /api/auth/login/options': return await loginOptions(env, lib, now);
        case 'POST /api/auth/login/verify': return await loginVerify(request, env, lib, now);
        default: break;
      }
      const user = await currentUser(request, db, now, { slide: route === 'GET /api/session' });
      if (route === 'GET /api/session') return json({ account: user ? { id: user.id, label: user.label } : null }, 200, user?.cookie ? { 'set-cookie': user.cookie } : {});
      if (route === 'POST /api/auth/logout') {
        if (user) await db.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(user.hash).run();
        return json({ ok: true }, 200, { 'set-cookie': clearCookie });
      }
      // No clear-cookie here: this answer can arrive late, after a new sign-in set a new cookie. Only a logout
      // and a delete that worked end the cookie.
      if (!user) return err(401, 'signed-out');
      if (route === 'POST /api/journal/sync') return (await overLimit(env.SYNC_LIMIT, request, env)) || await sync(request, db, user, now);
      return (await overLimit(env.SYNC_LIMIT, request, env)) || await deleteAccount(request, db, user);
    } catch {
      return err(500, 'server'); // never echo the body: it may hold journal text
    }
  };
}
