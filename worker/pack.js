// The Wrangler entry (pack): the core Worker with this app's values.
import { makeWorker } from './index.js';
import { journalStore } from '../app/js/text/identity.js';

// Every event name the pages send (tests/events.test.js checks the pages against this list).
export const EVENTS = ['view', 'cast', 'search', 'listen', 'say', 'journal-save', 'journal-export', 'journal-import', 'journal-search', 'journal-filter', 'sync-on', 'sync-signin', 'sync-off', 'sync-delete', 'share', 'install'];

// Passkey sync: the name a passkey sheet shows, the account and passkey label, the session cookie.
export const SYNC = { rpName: 'Book of Changes · 易經', accountLabel: 'Book of Changes journal', cookie: '__Host-changes_s' };

// Every route path the pages send (the routes in app/js/app.js, without the query): '/', '/h/N' for N 1-64,
// and the named pages. Analytics stores any other path as 'unknown'.
export const ROUTE = /^\/(?:h\/(?:[1-9]|[1-5]\d|6[0-4])|search|browse|trigrams|journal|about|how)?$/;

const worker = makeWorker({ events: EVENTS, journal: journalStore, ...SYNC, route: ROUTE });

export default {
  fetch(request, env) {
    if (new URL(request.url).origin !== env.ORIGIN) return new Response(null, { status: 403 });
    return worker.fetch(request, env);
  },
};
