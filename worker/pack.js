// The Wrangler entry (pack): the core Worker with this app's values.
import { makeWorker } from './index.js';

// Every event name the pages send (tests/events.test.js checks the pages against this list).
export const EVENTS = ['view', 'cast', 'search', 'listen', 'say', 'journal-save', 'journal-export', 'journal-import', 'sync-on', 'sync-signin', 'sync-off', 'sync-delete'];

export default makeWorker({ events: EVENTS });
