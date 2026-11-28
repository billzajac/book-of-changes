// Optional journal sync with a passkey. Off until the reader turns it on. (Core.)
// The server merges; this module sends the journal, merges the answer into the
// current journal (so a save made during the request is kept), and runs again.
// Each request names the account it is for: the Worker refuses it under another account's session, and
// the answer is used only while this browser is still signed in to that account (tabs share one sign-in).

/** Sent on window after sync news. detail: { changed, status, signedOut, expired, wiped }. */
export const SYNC_EVENT = 'app:sync';
const KEEPALIVE_MAX = 60000; // browsers cap keepalive bodies at 64 KB

/** The storage keys of sync, under the app's prefix. */
export const syncKeys = (app) => ({
  REC: `${app}.sync`,                   // { account, label, at, error } while signed in
  LAST: `${app}.sync.last`,             // the account whose journal this browser holds (kept after sign-out and delete)
  DISMISSED: `${app}.sync.dismissed`,   // "Not now" on the sync card
  PENDING_LOGOUT: `${app}.sync.logout`, // a sign-out the server has not confirmed yet
  WIPED: `${app}.sync.wiped`,           // a new value at each "Remove it from this browser": other tabs reload
  WIPING: `${app}.sync.wiping`,         // "<ts>.<id>" while "Remove it from this browser" runs: every other write waits
  DELETING: `${app}.sync.deleting`,     // "<ts>" while a DELETE /api/account is out: a sign-in waits for its answer
  LOGGING_OUT: `${app}.sync.logging-out`, // "<ts>.<id>" while a POST /api/auth/logout is out: a sign-in waits for its answer
});

const FRESH_MS = 10000; // a wiping marker older than this is left by a crashed tab: ignore it
const SIGNIN_WAIT_MS = 30000; // a logging-out or deleting marker counts this long; a sign-in waits at most this long
const RETRY_MS = 500; // a write that waits for a removal tries again this often
/**
 * True when `value` ("<ts>" or "<ts>.<id>") was written less than `ms` before `t`. The time is the text
 * before the first '.', read with Number() (parseFloat would read "1000.e4…" as 1000e4).
 */
const fresh = (value, t, ms = FRESH_MS) => {
  const ts = Number(String(value ?? '').split('.')[0]);
  return value != null && Number.isFinite(ts) && Math.abs(t - ts) < ms;
};
/** The id part of a "<ts>.<id>" marker. */
const idOf = (value) => (value == null ? null : String(value).split('.').slice(1).join('.'));

const ENDED = 'Your sync session ended, so nothing was deleted. Sign in again, then delete.';
const SWITCHED = 'The sync account changed in another tab, so nothing was deleted.';
const NOT_DELETED = 'The server could not delete the synced copy. Try again later.';
const NEWER = 'Something new reached the synced copy, so nothing was deleted. Try again.';
const NOT_SAVED = 'This browser could not save the synced copy, so nothing was deleted. Free some storage, or Export first.';
const NOT_SAVED_OUT = 'This browser could not save the synced copy, so the journal stays in this browser. Free some storage, or Export first.';
const NO_LOCKS = 'This browser cannot do this safely. Export your journal, then clear this site\'s data in the browser settings.';
const NOT_REMOVED = 'This browser could not remove the journal. Nothing changed.';
const ENDED_OUT = 'Your sync session ended in another tab, so nothing changed.';
const SWITCHED_OUT = 'The sync account changed in another tab, so nothing changed.';
const NOT_ASIDE = 'This browser could not set the old journal aside, so nothing changed.';
const NOT_KEPT = 'Could not keep a copy of this browser’s journal (storage full). Export it first.';
const SAVED_ELSEWHERE = 'Something new was saved in another tab, so the journal stays in this browser. Try again.';
const NOT_PREPARED = 'This browser could not prepare the removal, so nothing changed.';
const TOO_SLOW = 'The removal took too long, so the journal stays in this browser. Try again.';
const TOO_LARGE_OUT = 'The journal is too large to sync, so it stays in this browser. Export keeps a full copy.';

const get = (storage, k) => { try { return storage.getItem(k); } catch { return null; } };
const put = (storage, k, v) => { try { if (v == null) storage.removeItem(k); else storage.setItem(k, v); } catch {} };

const bytes = (s) => new TextEncoder().encode(s).length;

/**
 * Testable core: every browser API is passed in.
 * @param {object} o
 * @param {string} o.app  the storage prefix
 * @param {object} o.journal  the pack's journal store (makeJournal): load, merge, syncCore, sameCore, empty, snapshot, wipeLocal
 * @param {typeof fetch} o.fetch
 * @param {() => object} o.getJournal
 * @param {(j: object, o?: {replace?: boolean}) => (boolean | void)} o.setJournal  saves j; returns false when it could not
 * @param {() => void} [o.reload]  this tab reads its journal from storage again (its memory may be old)
 * @param {(j: object) => boolean} [o.snapshot]  keep a copy before "Use only this account's journal" replaces it here
 * @param {() => void} [o.wipe]  "Remove it from this browser": remove local extras (the kept copy, drafts)
 * @param {Storage} o.storage  @param {() => number} [o.now]  @param {(detail: object) => void} [o.onChange]
 * @param {() => void} [o.onDefer]  a write waits for a removal in some tab (guardWrite): tell the reader
 * @param {() => void} [o.onRefused]  a write was not made: another account is signed in than the one it was made under (guardWrite)
 * @param {(waiting: boolean) => void} [o.onPending]  true while a write waits in the queue (ask before the tab closes)
 * @param {LockManager | null} [o.locks]  navigator.locks: one sign-out or delete at a time across this browser's tabs
 * @param {(ms: number) => Promise<void>} [o.sleep]  waits (tests pass a fake)
 */
export function makeSyncer({
  app, journal, fetch, getJournal, setJournal, reload = () => {},
  snapshot = (j) => journal.snapshot(j), wipe = () => journal.wipeLocal(),
  storage, now = () => Date.now(), onChange = () => {}, onDefer = () => {}, onRefused = () => {}, onPending = () => {}, locks = null,
  sleep = (ms) => new Promise((r) => setTimeout(r, ms)),
}) {
  const keys = syncKeys(app);
  const { REC, LAST, PENDING_LOGOUT, WIPED, WIPING, DELETING, LOGGING_OUT } = keys;
  const record = () => { try { return JSON.parse(get(storage, REC) || 'null'); } catch { return null; } };
  const setRecord = (r) => put(storage, REC, r ? JSON.stringify(r) : null);
  const accountNow = () => record()?.account ?? null;
  let running = null;
  let again = null;
  let confirmed = null; // { account, journal, rev }: the server's copy in the last answer; the server holds all of it
  let lastStatus = null; // the HTTP status of the last sync request (0: no answer)
  let answered = false; // the last sync request brought an answer for its account (`confirmed` is that answer)
  const LOCK_NAME = `${app}-sync-account`;
  const rand = () => Math.random().toString(36).slice(2);
  let myWipeId = null; // the id of the marker this tab wrote: its own second sync must still merge
  const mine = (v) => myWipeId !== null && idOf(v) === myWipeId;
  /** True while a fresh wiping marker exists (this tab's or another's). */
  const wiping = () => fresh(get(storage, WIPING), now());

  // What this tab's journal in memory is from: the WIPED value it handled, and the account it was loaded for.
  let handledWiped = get(storage, WIPED);
  let loadedFor = accountNow();
  let onWiped = () => {};
  /** Read the journal from storage again (every such load goes here), and note the account it is for. */
  function reloadJournal() { reload(); loadedFor = accountNow(); }
  /** Everything this browser holds: this tab's journal and the stored one. */
  const held = () => journal.merge(getJournal(), journal.load(storage));
  const hasData = (j) => j.entries.length > 0 || j.draws.length > 0;
  /**
   * Make this tab's memory current before it writes or uploads. When another tab removed the journal (WIPED
   * changed), reload it and run the wipe news (onWipedElsewhere). When the sync account changed since the
   * journal was loaded, reload it: memory from another account must never go up.
   */
  function revive() {
    const w = get(storage, WIPED);
    if (w !== handledWiped) {
      handledWiped = w;
      reloadJournal();
      onWiped();
      return;
    }
    const a = accountNow();
    if (a !== null && a !== loadedFor) reloadJournal();
  }

  let queue = [];
  /** What an editor opened under: the signed-in account and the WIPED value now. Its saves pass it to guardWrite. */
  const stamp = () => ({ account: accountNow(), gen: get(storage, WIPED) });
  /**
   * True when a write stamped s would go to an account it was not made for: another account is signed in now
   * AND either the journal was removed since (WIPED changed) or s was made under an account (a switch with
   * "Use only this account's journal" or a merge, no removal). A write stamped signed out, after a sign-in
   * with no removal, is made: that journal stayed on this device (merge keeps it; replace kept it aside).
   */
  const refuses = (s) => {
    const a = accountNow();
    return a !== null && a !== s.account && (get(storage, WIPED) !== s.gen || s.account !== null);
  };
  /**
   * Every journal, draft, and kept-copy write in this tab goes through here; only the wipe steps of signOut
   * do not. write() makes the change to the journal as it is when it runs. First revive(). An editor passes
   * the stamp() of the time it opened; a write without one gets the stamp of the time it is queued. A
   * stamped write that refuses() is not made, at once or after the queue: it resolves false and onRefused()
   * tells the reader once (the text stays on screen). While a fresh WIPING marker exists (another tab's, or
   * this tab's own), the write waits in a queue: onDefer() tells the reader once, and the queue tries again
   * every 500 ms. When the marker is gone, revive() runs, then every queued write, in order, with the same
   * check. onPending(true) while the queue holds a write, onPending(false) when it drains.
   * Resolves to what write() returned.
   */
  function guardWrite(write, s = null) {
    revive();
    if (!queue.length && !wiping()) {
      if (s && refuses(s)) { onRefused(); return Promise.resolve(false); }
      return Promise.resolve(write());
    }
    return new Promise((resolve, reject) => {
      queue.push({ write, resolve, reject, stamp: s ?? stamp() });
      if (queue.length === 1) { onDefer(); onPending(true); drain(); }
    });
  }
  async function drain() {
    do await sleep(RETRY_MS); while (wiping());
    revive();
    let refused = false;
    for (const job of queue.splice(0)) {
      if (refuses(job.stamp)) { refused = true; job.resolve(false); continue; }
      try { job.resolve(job.write()); } catch (e) { job.reject(e); }
    }
    onPending(false);
    if (refused) onRefused();
  }

  // Runs fn while no other tab of this browser runs a sign-out or a delete (Web Locks). The lock cannot be
  // lost while this tab lives. A browser without Web Locks cannot remove or delete (NO_LOCKS).
  const exclusive = (fn) => (locks?.request ? locks.request(LOCK_NAME, fn) : fn());
  // A sign-out or a delete that runs in this tab: the sync buttons stay disabled, also on a page built meanwhile.
  let ops = 0;
  let idleWaiters = [];
  const op = (fn) => async (...a) => {
    ops++;
    try { return await fn(...a); } finally {
      if (--ops === 0) for (const r of idleWaiters.splice(0)) r();
    }
  };
  const busy = () => ops > 0;
  const idle = () => (ops ? new Promise((r) => idleWaiters.push(r)) : Promise.resolve());
  // After an await: true when this browser is still signed in to `account`, or to none.
  const stillOrNone = (account) => { const a = accountNow(); return a === null || a === account; };
  /** True when journal `a` holds everything in `b` (b adds nothing to a). */
  const covers = (a, b) => journal.sameCore(journal.merge(a, b), journal.merge(a, journal.empty()));

  async function api(method, path, body, extra = {}) {
    return fetch(path, {
      method, credentials: 'same-origin', cache: 'no-store',
      headers: body === undefined ? {} : { 'content-type': 'application/json' },
      body: body === undefined ? undefined : (typeof body === 'string' ? body : JSON.stringify(body)),
      ...extra,
    });
  }

  let myLogout = null; // { mark, done }: this tab's logout request while it is out
  /** True while another tab's logout request is out (its marker is under 30 s old). */
  const otherLogout = () => { const v = get(storage, LOGGING_OUT); return v !== myLogout?.mark && fresh(v, now(), SIGNIN_WAIT_MS); };

  /**
   * End the server session. Until the server confirms, remember to retry. While the request is out,
   * LOGGING_OUT holds its marker: its answer clears the cookie, so a sign-in waits for it (beforeSignIn).
   * One request at a time in this tab. While another tab's request is out, send none (its late answer
   * could end a newer session); the sign-out stays pending.
   */
  function logout() {
    if (myLogout) return myLogout.done;
    put(storage, PENDING_LOGOUT, '1');
    if (otherLogout()) return Promise.resolve();
    const mark = `${now()}.${rand()}`;
    put(storage, LOGGING_OUT, mark);
    const done = (async () => {
      try {
        const res = await api('POST', '/api/auth/logout', {});
        if (res.ok) put(storage, PENDING_LOGOUT, null);
      } catch { /* retried by check() */ } finally {
        if (get(storage, LOGGING_OUT) === mark) put(storage, LOGGING_OUT, null);
        myLogout = null;
      }
    })();
    myLogout = { mark, done };
    return done;
  }

  /**
   * One request, for the account signed in when it starts. True when the server copy now holds everything this
   * device had, and this device saved what the answer brought.
   */
  async function once({ keepalive = false } = {}) {
    revive(); // before the body: memory from before a wipe, or from another account, never goes up
    const r = record();
    if (!r) return false;
    const { account } = r;
    const body = JSON.stringify({ account, journal: journal.syncCore(getJournal()) });
    const sent = JSON.parse(body).journal; // a copy: saves during the request must not change it
    // A wipe in another tab while the request is out ("Remove it from this browser"): the answer would bring
    // the journal back, even when the reader signed in again to the same account meanwhile. Drop it.
    const wiped0 = get(storage, WIPED);
    const wiped = () => get(storage, WIPED) !== wiped0;
    let res;
    lastStatus = 0;
    answered = false;
    try {
      res = await api('POST', '/api/journal/sync', body, { keepalive: keepalive && bytes(body) < KEEPALIVE_MAX });
    } catch { return false; } // offline: the next trigger retries
    lastStatus = res.status;
    if (wiped()) return false;
    // Another tab may have signed out, or in to another account, while this request was out: then its answer
    // (even a 401) is not news about the account signed in now.
    const still = () => accountNow() === account;
    if (res.status === 401) { if (still()) { setRecord(null); onChange({ signedOut: true, expired: true }); } return false; }
    if (res.status === 413) { if (still()) { setRecord({ ...record(), error: 'too-large' }); onChange({ status: true }); } return false; }
    if (!res.ok) return false; // 409 busy or account-changed, 429, 5xx: nothing merged; the next trigger retries
    let remote, rev;
    try { ({ journal: remote, rev } = await res.json()); } catch { return false; }
    if (!still() || wiped()) return false; // drop the answer: it is another account's journal now, or wiped
    // Another tab is removing the journal from this browser: a merge here would save it back. Drop the
    // answer (the server holds it); the next trigger syncs again. The removing tab merges its own answers.
    const m = get(storage, WIPING);
    if (!mine(m) && fresh(m, now())) return false;
    confirmed = { account, journal: remote, rev };
    answered = true;
    const cur = getJournal(); // read after the wait: keeps anything saved meanwhile
    const merged = journal.merge(cur, remote);
    const changed = !journal.sameCore(merged, cur);
    const saved = !changed || setJournal(merged) !== false; // false: storage full, so the answer lives in memory only
    setRecord({ ...record(), at: now(), error: null });
    onChange({ changed, status: true });
    return saved && journal.sameCore(journal.merge(remote, sent), remote);
  }

  /** True when everything this browser holds (this tab's journal and the stored one) is in the server copy of the last answer. */
  function heldOnServer() {
    if (!confirmed || confirmed.account !== accountNow()) return false;
    return journal.sameCore(journal.merge(confirmed.journal, held()), confirmed.journal);
  }

  /** One sync at a time; a call during a run queues exactly one more run. Resolves true when the last run reached the server. */
  function syncNow(opts = {}) {
    if (!record()) return Promise.resolve(false);
    if (running) { again = { keepalive: !!(opts.keepalive || again?.keepalive) }; return running; }
    running = (async () => {
      let ok = false;
      try {
        let next = opts;
        do { again = null; ok = await once(next); next = again || {}; } while (again);
      } finally { running = null; }
      return ok;
    })();
    return running;
  }

  /**
   * Begin syncing as `account`. When this browser last synced with another
   * account and holds journal data, `onSwitch()` decides first:
   * 'merge' | 'replace' (the local copy is kept aside first) | 'cancel'.
   * "Holds journal data" counts storage too, not only this tab's memory (another tab may have saved). The
   * writes wait while a removal runs in some tab (guardWrite). A replace keeps aside the journal as it is
   * then, read again after the prompt (another tab may have saved during the prompt).
   */
  async function adopt(account, { onSwitch = async () => 'merge' } = {}) {
    const last = get(storage, LAST);
    const choice = hasData(held()) && last && last !== account.id ? await onSwitch() : 'merge';
    if (choice === 'cancel') { await logout(); return false; }
    const failed = await guardWrite(() => {
      if (choice === 'replace') {
        const cur = held();
        if (!snapshot(cur)) return NOT_KEPT;
        // The old journal must leave this browser before the new account is recorded: otherwise the sync
        // below uploads it to the new account.
        if (setJournal({ ...journal.empty(), lastExportAt: cur.lastExportAt ?? null }, { replace: true }) === false) return NOT_ASIDE;
      }
      put(storage, PENDING_LOGOUT, null);
      put(storage, LAST, account.id);
      setRecord({ account: account.id, label: account.label, at: null, error: null });
      loadedFor = account.id;
      return null;
    });
    if (failed) { await logout(); throw new Error(failed); }
    onChange({ status: true });
    await syncNow();
    return true;
  }

  /** On app start: trust the server's session, not localStorage alone. */
  async function check() {
    if (get(storage, PENDING_LOGOUT)) {
      // A sign-out that did not reach the server: finish it, never resume that session.
      await logout();
      if (record()) { setRecord(null); onChange({ signedOut: true }); }
      return;
    }
    // A wipe or a sign-out in another tab while the request is out: the answer is old news. Do not adopt or
    // resume from it (an adopt would bring the journal back, or upload it).
    const wiped0 = get(storage, WIPED);
    const stale = () => get(storage, WIPED) !== wiped0 || !!get(storage, PENDING_LOGOUT);
    let res;
    try { res = await api('GET', '/api/session'); } catch { return; }
    if (!res.ok || stale()) return;
    let account = null;
    try { ({ account } = await res.json()); } catch { return; }
    if (stale()) return;
    const r = record();
    if (!account) { if (r) { setRecord(null); onChange({ signedOut: true, expired: true }); } return; }
    if (!r || r.account !== account.id) {
      // A session this browser's storage forgot (e.g. an installed iPhone app copies
      // cookies, not localStorage). Resume it, unless this browser holds another
      // account's journal: then sign out, and the reader decides at the next sign-in.
      const last = get(storage, LAST);
      if (last && last !== account.id && hasData(held())) {
        await logout();
        setRecord(null);
        onChange({ signedOut: true });
        return;
      }
      await adopt(account);
      return;
    }
    await syncNow();
  }

  /**
   * Sign out of `account`, the account the page showed. With `clearLocal` ("Remove it from this browser"), the
   * journal leaves this browser only after the server confirms it holds everything this browser holds, also
   * what another tab saved since; otherwise this throws and nothing changes. Then WIPED gets a new value, so
   * other tabs reload (onWipedElsewhere), and onChange gets `wiped`, so this tab does too.
   * Runs under the account lock (Web Locks only), so a delete in another tab cannot run at the same time.
   * Every check is made again inside the lock. Ordinary saves are not under the lock; the WIPING marker covers
   * them. After the first sync this writes it, waits 300 ms (other tabs see it, and a save already past its
   * check ends), writes it again with a new time, and syncs again. Meanwhile every other write in every tab
   * waits (guardWrite), and runs after the removal, on the emptied journal: nothing typed is lost. Right before
   * the empty journal is saved, the marker must still be ours and fresh. The marker goes on every path.
   */
  const signOut = op(({ clearLocal = false, account = accountNow() } = {}) => {
    if (clearLocal && !locks?.request) throw new Error(NO_LOCKS);
    return exclusive(async () => {
      // Another tab may have signed out, or in to another account, before the lock was ours.
      if (accountNow() !== account) throw new Error(account && !record() ? ENDED_OUT : SWITCHED_OUT);
      if (clearLocal) {
        const finalSync = async () => {
          if (!(await syncNow())) {
            if (accountNow() !== account) throw new Error(record() ? SWITCHED_OUT : ENDED_OUT);
            if (myWipeId && !mine(get(storage, WIPING))) throw new Error(TOO_SLOW); // another tab's marker: its answer was dropped
            if (lastStatus === 413) throw new Error(TOO_LARGE_OUT);
            // The answer arrived, but this browser could not save it: say so, not "Could not reach".
            if (answered && confirmed?.account === account && !covers(journal.load(storage), confirmed.journal)) throw new Error(NOT_SAVED_OUT);
            throw new Error('Could not reach the server, so the journal stays in this browser. Try again online, or Export first.');
          }
          if (accountNow() !== account) throw new Error(record() ? SWITCHED_OUT : ENDED_OUT);
        };
        await finalSync();
        myWipeId = rand();
        // One value, written once and read back exactly: storage that refuses it (full) cannot hold other writes.
        const mark = () => { const v = `${now()}.${myWipeId}`; put(storage, WIPING, v); return get(storage, WIPING) === v; };
        const ours = () => { const m = get(storage, WIPING); return mine(m) && fresh(m, now()); };
        try {
          if (!mark()) throw new Error(NOT_PREPARED);
          await sleep(300);
          if (!ours()) throw new Error(TOO_SLOW); // the wait took over 10 s (a frozen tab): others wrote meanwhile
          if (!mark()) throw new Error(NOT_PREPARED); // a new time, so a slow second sync does not leave it stale
          await finalSync(); // brings in a save that passed its check before the marker
          if (!heldOnServer()) throw new Error(SAVED_ELSEWHERE);
          if (!ours()) throw new Error(TOO_SLOW);
          // Save the empty journal first: when storage refuses it, nothing has changed yet.
          if (setJournal(journal.empty(), { replace: true }) === false) throw new Error(NOT_REMOVED);
          setRecord(null); // no tab starts a sync from here on
          wipe(); // only this tab removes the extras; the other tabs only reload
          const w = `${now()}.${rand()}`;
          put(storage, WIPED, w);
          handledWiped = w; // this tab handles it below (onChange)
        } finally {
          if (mine(get(storage, WIPING))) put(storage, WIPING, null);
          myWipeId = null;
        }
        onChange({ signedOut: true, changed: true, wiped: true });
        await logout();
        return;
      }
      await logout();
      // A late answer: another tab may have signed in to another account meanwhile. Leave that one alone.
      if (!stillOrNone(account)) return;
      setRecord(null);
      onChange({ signedOut: true });
    });
  });

  /** The server copy, pulled with an empty upload: for a journal too large to upload (413). True when it arrived. */
  async function pull(account) {
    let res;
    try { res = await api('POST', '/api/journal/sync', { account, journal: journal.syncCore(journal.empty()) }); } catch { return false; }
    if (res.status === 401) { if (accountNow() === account) { setRecord(null); onChange({ signedOut: true, expired: true }); } return false; }
    if (!res.ok) return false;
    let remote, rev;
    try { ({ journal: remote, rev } = await res.json()); } catch { return false; }
    if (accountNow() !== account) return false;
    confirmed = { account, journal: remote, rev };
    const changed = await guardWrite(() => {
      const cur = getJournal();
      const merged = journal.merge(cur, remote);
      if (journal.sameCore(merged, cur)) return false;
      setJournal(merged); // checked against storage by the caller
      return true;
    });
    onChange({ changed, status: true });
    return true;
  }

  /**
   * "Delete synced copy" of `account`, the account the page showed. A final sync brings entries from other
   * devices here first (for a journal too large to upload, a pull only). The server copy is deleted only when
   * this browser's STORAGE (not only this tab's memory) holds everything in that answer, and only while the
   * server still has that answer's rev (another device may upload after it). LAST stays: the journal here was
   * that account's, so a later sign-in to another account asks first (merge or keep apart). Runs under the
   * account lock (Web Locks only); every check is made again inside it.
   */
  const deleteAccount = op(({ account = accountNow() } = {}) => {
    if (!locks?.request) throw new Error(NO_LOCKS);
    return exclusive(async () => {
      const gone = () => new Error(record() ? SWITCHED : ENDED);
      if (!account || accountNow() !== account) throw gone();
      if (!(await syncNow())) {
        if (accountNow() !== account) throw gone();
        // The answer arrived, but this browser could not save it: say so, not "Try again online".
        if (answered && confirmed?.account === account && accountNow() === account && !covers(journal.load(storage), confirmed.journal)) {
          throw new Error(NOT_SAVED);
        }
        const pulled = lastStatus === 413 && (await pull(account));
        if (!pulled) {
          if (accountNow() !== account) throw gone();
          throw new Error('Could not sync first, so nothing was deleted. Try again online, or Export first.');
        }
      }
      if (!confirmed || confirmed.account !== account || accountNow() !== account) throw gone();
      const { journal: remote, rev } = confirmed;
      // Memory may hold the answer while storage does not (a save failed on an earlier try): save it again.
      if (!covers(journal.load(storage), remote)) await guardWrite(() => setJournal(journal.merge(getJournal(), remote)));
      if (!covers(journal.load(storage), remote)) throw new Error(NOT_SAVED);
      if (typeof rev !== 'number') throw new Error(NOT_DELETED); // the Worker always sends one
      let res;
      // While the DELETE is out, a sign-in in another tab waits (beforeSignIn): its answer clears the cookie.
      put(storage, DELETING, String(now()));
      try { res = await api('DELETE', '/api/account', { account, rev }); } catch { throw new Error(NOT_DELETED); } // offline: not "Failed to fetch"
      finally { put(storage, DELETING, null); }
      if (res.status === 401) {
        if (accountNow() === account) { setRecord(null); onChange({ signedOut: true }); }
        throw new Error(ENDED);
      }
      if (res.status === 409) {
        let error = null;
        try { ({ error } = await res.json()); } catch {}
        throw new Error(error === 'changed' ? NEWER : SWITCHED);
      }
      if (!res.ok) throw new Error(NOT_DELETED);
      if (!stillOrNone(account)) return; // another tab signed in to another account meanwhile: leave it alone
      setRecord(null);
      onChange({ signedOut: true });
    });
  });

  /**
   * Before the passkey prompt of a sign-in or sign-up. It never waits: a wait can use up the reader's tap on
   * a phone, and then the browser refuses the prompt. It only starts this tab's pending logout (logout()
   * sends none while another tab's is out); beforeSignIn() waits for its answer.
   */
  function beforePrompt() {
    if (get(storage, PENDING_LOGOUT) && !myLogout) logout();
  }

  /**
   * After the passkey prompt, right before the /verify request (the challenge lasts minutes): a late logout
   * or DELETE answer clears the session cookie, and would end the new session. So wait for this tab's
   * logout, then while another tab's logout is out, then send a logout that is still pending, then wait
   * while a DELETE runs. The polls are every 200 ms. All of it ends within 30 s (one timer races every wait).
   */
  async function beforeSignIn() {
    const end = now() + SIGNIN_WAIT_MS;
    const deadline = sleep(SIGNIN_WAIT_MS);
    const within = (p) => Promise.race([p, deadline]);
    const waitWhile = async (test) => { while (test() && now() < end) await within(sleep(200)); };
    if (myLogout) await within(myLogout.done);
    await waitWhile(otherLogout);
    if (get(storage, PENDING_LOGOUT) && now() < end) await within(logout());
    await waitWhile(() => fresh(get(storage, DELETING), now(), SIGNIN_WAIT_MS));
  }

  /**
   * fn() runs in this tab when another tab removed the journal from this browser (signOut with clearLocal),
   * after this tab reloaded its journal: at the storage event, or sooner, when a write or a sync finds WIPED
   * changed (revive). Once per wipe.
   */
  function onWipedElsewhere(fn, target = globalThis) {
    onWiped = fn;
    target.addEventListener?.('storage', (e) => { if (e.key === WIPED) revive(); });
  }

  return {
    record, syncNow, adopt, check, signOut, deleteAccount, onWipedElsewhere, beforePrompt, beforeSignIn,
    wiping, guardWrite, stamp, revive, reloadJournal, busy, idle, api, keys,
    /** The WIPED value now: a draft writer from before a wipe waits for new typing (core/drafts.js). */
    generation: () => get(storage, WIPED),
  };
}

/**
 * The `setJournal` that makeSyncer() needs, for a page that keeps its journal in `state.journal`. A sync
 * result merges with storage (another tab may have saved); only the reader's explicit "Use only this
 * account's journal" or "Remove it from this browser" (`replace`) replaces it. A merge result stays in memory
 * even when storage is full: the syncer checks storage, not memory, before a delete. A replace that cannot be
 * saved changes nothing, so "Nothing changed" is true. Returns false when the save failed.
 * @param {{ journal: object, state: { journal: object }, storage?: Storage, onFail?: (error: string) => void }} o
 */
export function makeSetJournal({ journal, state, storage = globalThis.localStorage, onFail = () => {} }) {
  return (j, { replace = false } = {}) => {
    const next = replace ? j : journal.merge(j, journal.load(storage));
    const r = journal.save(next, storage);
    if (r.ok || !replace) state.journal = next;
    if (!r.ok) onFail(r.error);
    return r.ok;
  };
}

/**
 * The pack's journal saves, for a page that keeps its journal in `state.journal`. change(mutate) goes through
 * `gate` (syncer.guardWrite): while a removal runs in some tab it waits, and then mutate() runs on the
 * journal as it is then. mutate(state.journal) may return a new journal; false or null means it changed
 * nothing (no save, resolves false). Then it merges with storage (another tab may have saved) and saves. A
 * save that fails (storage full) keeps the change in memory, for Export. An editor passes its syncer.stamp()
 * as change(mutate, stamp): the gate refuses it under another account. Resolves true when saved.
 * @param {{ journal: object, state: { journal: object }, gate: (write: () => boolean, stamp?: object | null) => Promise<boolean>,
 *   storage?: Storage, onFail?: (error: string) => void, onSaved?: () => void }} o
 */
export function makeSave({ journal, state, gate, storage = globalThis.localStorage, onFail = () => {}, onSaved = () => {} }) {
  const change = (mutate = () => {}, stamp = null) => gate(() => {
    const next = mutate(state.journal);
    if (next === false || next === null) return false;
    if (next) state.journal = next;
    state.journal = journal.merge(state.journal, journal.load(storage));
    const r = journal.save(state.journal, storage);
    if (r.ok) onSaved(); else onFail(r.error);
    return r.ok;
  }, stamp);
  return { change };
}

// ---- Browser glue: WebAuthn ceremonies ------------------------------------

const toB64url = (buf) => {
  const b = new Uint8Array(buf);
  let s = '';
  for (let i = 0; i < b.length; i++) s += String.fromCharCode(b[i]);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
const fromB64url = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (s.length % 4)) % 4)), (c) => c.charCodeAt(0));

export const available = () => typeof window !== 'undefined' && !!window.PublicKeyCredential && !!navigator.credentials?.create && window.isSecureContext;

function creationOptions(o) {
  return {
    ...o,
    challenge: fromB64url(o.challenge),
    user: { ...o.user, id: fromB64url(o.user.id) },
    excludeCredentials: (o.excludeCredentials || []).map((c) => ({ ...c, id: fromB64url(c.id) })),
  };
}

function requestOptions(o) {
  return { ...o, challenge: fromB64url(o.challenge), allowCredentials: (o.allowCredentials || []).map((c) => ({ ...c, id: fromB64url(c.id) })) };
}

function regJSON(c) {
  const r = c.response;
  return {
    id: c.id, rawId: toB64url(c.rawId), type: c.type,
    authenticatorAttachment: c.authenticatorAttachment ?? undefined,
    clientExtensionResults: c.getClientExtensionResults?.() || {},
    response: {
      clientDataJSON: toB64url(r.clientDataJSON), attestationObject: toB64url(r.attestationObject),
      transports: r.getTransports?.() || [],
    },
  };
}

function authJSON(c) {
  const r = c.response;
  return {
    id: c.id, rawId: toB64url(c.rawId), type: c.type,
    authenticatorAttachment: c.authenticatorAttachment ?? undefined,
    clientExtensionResults: c.getClientExtensionResults?.() || {},
    response: {
      clientDataJSON: toB64url(r.clientDataJSON), authenticatorData: toB64url(r.authenticatorData),
      signature: toB64url(r.signature), userHandle: r.userHandle ? toB64url(r.userHandle) : undefined,
    },
  };
}

/** A failed ceremony as a reader-facing message (null when the reader just cancelled). */
function ceremonyError(e) {
  if (e?.name === 'NotAllowedError' || e?.name === 'AbortError') return null;
  if (e?.name === 'InvalidStateError') return 'This device already has a passkey for this site. Use “Sign in with passkey”.';
  return e?.message || String(e);
}

async function post(syncer, path, body) {
  const res = await syncer.api('POST', path, body);
  let data = {};
  try { data = await res.json(); } catch {}
  return { res, data };
}

const SERVER_MSG = {
  'unknown-passkey': 'This passkey is not known here. Its synced copy may have been deleted. You can remove it from your passwords app.',
  'signups-full': 'Too many new accounts today. Please try again tomorrow.',
  'slow-down': 'Too many tries. Wait a minute and try again.',
};

/** Make a new passkey and account. Returns { ok, message }. */
export async function signUp(syncer, { onSwitch } = {}) {
  syncer.beforePrompt?.(); // no wait before the prompt: the waiting is in beforeSignIn(), before /verify
  const o = await post(syncer, '/api/auth/register/options', {});
  if (!o.res.ok) return { ok: false, message: SERVER_MSG[o.data.error] || 'Sync is not available right now.' };
  let cred;
  try { cred = await navigator.credentials.create({ publicKey: creationOptions(o.data.options) }); } catch (e) { return { ok: false, message: ceremonyError(e) }; }
  await syncer.beforeSignIn?.();
  const v = await post(syncer, '/api/auth/register/verify', { challengeId: o.data.challengeId, response: regJSON(cred) });
  if (!v.res.ok) return { ok: false, message: SERVER_MSG[v.data.error] || 'The passkey could not be checked. Try again.' };
  return { ok: await syncer.adopt(v.data.account, { onSwitch }) };
}

/**
 * Use an existing passkey. Returns { ok, message, none }. `none` means no passkey
 * was chosen: the reader closed the sheet.
 */
export async function signIn(syncer, { onSwitch } = {}) {
  syncer.beforePrompt?.(); // no wait before the prompt: the waiting is in beforeSignIn(), before /verify
  const o = await post(syncer, '/api/auth/login/options', {});
  if (!o.res.ok) return { ok: false, message: SERVER_MSG[o.data.error] || 'Sync is not available right now.' };
  let cred;
  try {
    cred = await navigator.credentials.get({ publicKey: requestOptions(o.data.options) });
  } catch (e) {
    const message = ceremonyError(e);
    return { ok: false, message, none: message === null };
  }
  if (!cred) return { ok: false, message: null, none: true };
  await syncer.beforeSignIn?.();
  const v = await post(syncer, '/api/auth/login/verify', { challengeId: o.data.challengeId, response: authJSON(cred) });
  if (!v.res.ok) {
    return { ok: false, message: SERVER_MSG[v.data.error] || 'The passkey could not be checked. Try again.', none: v.data.error === 'unknown-passkey' };
  }
  return { ok: await syncer.adopt(v.data.account, { onSwitch }) };
}
