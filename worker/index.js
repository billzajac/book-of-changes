// The core Worker: POST /api/e (anonymous events, worker/analytics.js), the optional passkey journal sync
// (worker/sync.js), then the static files of ./app (assets binding). The pack's Wrangler entry,
// worker/pack.js, calls makeWorker() with its own values.
import { recordEvents } from './analytics.js';
import { makeSyncApi } from './sync.js';

const json = (body, status) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });

/**
 * @param {object} cfg
 * @param {string[]} cfg.events  every event name the client may send
 * @param {object} [cfg.journal]  the pack's journal store: with it, the Worker answers the sync routes
 * @param {string} [cfg.rpName]  @param {string} [cfg.accountLabel]  @param {string} [cfg.cookie]  see makeSyncApi()
 * @param {object} [cfg.lib]  the WebAuthn library (tests pass a stub)
 * @param {RegExp} [cfg.route]  the shape of every route path the client sends (default ROUTE_PATH in analytics.js)
 */
export function makeWorker({ events, journal, rpName, accountLabel, cookie, lib, route }) {
  const allowed = new Set(events);
  const syncApi = journal ? makeSyncApi({ journal, rpName, accountLabel, cookie, lib }) : null;
  return {
    async fetch(request, env) {
      const url = new URL(request.url);
      if (url.pathname === '/api/e') {
        if (request.method !== 'POST') return new Response(null, { status: 405, headers: { allow: 'POST' } });
        // Analytics never fails a page: any error is a silent 204.
        try { return await recordEvents(request, env, { events: allowed, route }); } catch { return new Response(null, { status: 204 }); }
      }
      if (syncApi) {
        const res = await syncApi(request, env);
        if (res) return res;
      }
      // Any other API path answers JSON, never a page from the assets.
      if (url.pathname.startsWith('/api/')) return json({ error: 'not-found' }, 404);
      return env.ASSETS.fetch(request);
    },
  };
}
