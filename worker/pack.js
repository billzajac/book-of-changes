// The Wrangler entry (pack): the core Worker with this app's values.
import { makeWorker } from './index.js';
import { journalStore } from '../app/js/text/identity.js';

// Every event name the pages send (tests/events.test.js checks the pages against this list).
export const EVENTS = ['view', 'cast', 'search', 'listen', 'say', 'journal-save', 'journal-export', 'journal-import', 'sync-on', 'sync-signin', 'sync-off', 'sync-delete'];

// Passkey sync: the name a passkey sheet shows, the account and passkey label, the session cookie.
export const SYNC = { rpName: 'Book of Changes · 易經', accountLabel: 'Book of Changes journal', cookie: '__Host-changes_s' };

export default makeWorker({ events: EVENTS, journal: journalStore, ...SYNC });
