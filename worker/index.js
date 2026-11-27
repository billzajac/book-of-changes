// The core Worker: POST /api/e (anonymous events, worker/analytics.js), then the static files of ./app
// (assets binding). The pack's Wrangler entry, worker/pack.js, calls makeWorker() with its own values.
import { recordEvents } from './analytics.js';

const json = (body, status) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

/** @param {{events: string[]}} cfg  every event name the client may send */
export function makeWorker({ events }) {
  const allowed = new Set(events);
  return {
    async fetch(request, env) {
      const url = new URL(request.url);
      if (url.pathname === '/api/e') {
        if (request.method !== 'POST') return new Response(null, { status: 405, headers: { allow: 'POST' } });
        // Analytics never fails a page: any error is a silent 204.
        try { return await recordEvents(request, env, { events: allowed }); } catch { return new Response(null, { status: 204 }); }
      }
      // No other API yet: answer JSON, never a page from the assets.
      if (url.pathname.startsWith('/api/')) return json({ error: 'not-found' }, 404);
      return env.ASSETS.fetch(request);
    },
  };
}
