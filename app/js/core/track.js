// Anonymous usage events: which pages and features are used, and the paths people take. (Core.)
// Sends a random visitor id and session id, the route, and short action names. Never journal
// text, search words, or anything typed. Skipped when the browser asks not to be tracked.
// The pack calls configureTrack({ app }) once; before that, nothing is sent.

let cfg = null;
let off = true;
let path = null;
let prev = null;

/** True when nothing may be sent: Global Privacy Control, Do Not Track, or a page that is not https. */
export const isOff = ({ gpc, dnt, protocol } = {}) => gpc === true || dnt === '1' || protocol !== 'https:';

/** The route of a hash, without its query: '#/search?q=…' → '/search'. A query can hold typed text. */
export const routeOf = (hash) => (String(hash).replace(/^#/, '').split('?')[0]) || '/';

function browserEnv() {
  let env;
  try { env = { gpc: navigator.globalPrivacyControl === true, dnt: navigator.doNotTrack, protocol: location.protocol }; } catch { env = { gpc: true }; } // cannot tell: send nothing
  try { env.standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true; } catch { env.standalone = false; }
  return env;
}

function beacon(body) {
  if (!navigator.sendBeacon?.('/api/e', new Blob([body], { type: 'text/plain' }))) {
    fetch('/api/e', { method: 'POST', body, keepalive: true }).catch(() => {});
  }
}

const rid = () => (globalThis.crypto?.randomUUID?.() || `${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`);
function id(storage, key) {
  try {
    const store = storage(); // reading localStorage itself throws when the browser blocks it
    let v = store.getItem(key);
    if (!v) { v = rid(); store.setItem(key, v); }
    return v;
  } catch { return null; }
}

/**
 * @param {object} o
 * @param {string} o.app  storage prefix: the ids live under `${app}.vid` (localStorage) and `${app}.sid` (sessionStorage)
 * @param {{gpc?: boolean, dnt?: string|null, protocol?: string, standalone?: boolean}} [o.env]  from the browser when left out
 * @param {(body: string) => void} [o.transport]  sendBeacon to /api/e, else fetch with keepalive
 * @param {Storage} [o.local]  @param {Storage} [o.session]
 */
export function configureTrack({ app, env, transport, local, session }) {
  const e = env ?? browserEnv();
  cfg = {
    app, transport: transport ?? beacon, standalone: e.standalone === true,
    local: local ? () => local : () => globalThis.localStorage,
    session: session ? () => session : () => globalThis.sessionStorage,
  };
  off = isOff(e);
  path = null;
  prev = null;
}

function send(ev, detail) {
  if (!cfg || off) return;
  const body = JSON.stringify({
    ev, path, prev, detail: detail == null ? null : String(detail).slice(0, 64),
    vid: id(cfg.local, `${cfg.app}.vid`), sid: id(cfg.session, `${cfg.app}.sid`), standalone: cfg.standalone,
  });
  try { cfg.transport(body); } catch { /* never break the app for analytics */ }
}

/** The path sent for a fragment that matches none of the pack's routes: its text may be anything. */
export const UNKNOWN_ROUTE = 'unknown';

/**
 * Call on every route change with location.hash and the router's routes ([pattern, …] entries or patterns).
 * The path is the route without its query, or UNKNOWN_ROUTE when no route matches. A route pattern must not
 * take free text into the path part (the query is always dropped). A view is sent only when the path changes.
 */
export function trackView(hash, routes = []) {
  const h = String(hash || '#/'); // as the router reads it
  const known = routes.some((r) => (r instanceof RegExp ? r : r[0]).test(h));
  const next = known ? routeOf(h) : UNKNOWN_ROUTE;
  if (next === path) return;
  prev = path;
  path = next;
  send('view');
}

/** A named action with a short detail, e.g. track('cast', 'a 14'). Never pass typed text. */
export function track(ev, detail) { send(ev, detail); }
