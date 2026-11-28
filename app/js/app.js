// Entry: app state, optional passkey sync, and routes for the Book of Changes.
import { toast } from './core/ui.js';
import { startRouter, registerServiceWorker } from './core/router.js';
import { trackView } from './core/track.js';
import { makeSyncer, available as passkeysAvailable, SYNC_EVENT } from './core/sync.js';
import { makeSyncUi } from './core/sync-ui.js';
import { PACK, journalStore } from './text/pack.js';
import { castView } from './views/cast.js';
import { hexagramView } from './views/hexagram.js';
import { browseView } from './views/browse.js';
import { trigramsView } from './views/trigrams.js';
import { journalView } from './views/journal.js';
import { aboutView } from './views/about.js';
import { howView } from './views/how.js';
import { searchView } from './views/search.js';

export const state = {
  journal: journalStore.load(),
  persist() {
    // Merge with storage first: another tab may have saved since this tab loaded.
    state.journal = journalStore.merge(state.journal, journalStore.load());
    const r = journalStore.save(state.journal);
    if (!r.ok) toast(`Could not save: ${r.error}. Export your journal now.`, { warn: true, ms: 8000 });
    else { askPersistentStorage(); syncer.syncNow(); }
    return r.ok;
  },
};

// Optional passkey sync. A sync saves straight to storage (not persist), so it never triggers itself.
const lsProxy = {
  getItem: (k) => localStorage.getItem(k),
  setItem: (k, v) => localStorage.setItem(k, v),
  removeItem: (k) => localStorage.removeItem(k),
};
export const syncer = makeSyncer({
  app: PACK.app,
  journal: journalStore,
  fetch: (...a) => fetch(...a),
  storage: lsProxy,
  getJournal: () => state.journal,
  setJournal: (j, { replace = false } = {}) => {
    // A sync result merges with storage (another tab may have saved); only the reader's explicit
    // "Use only this account's journal" or "Remove it from this browser" replaces it.
    state.journal = replace ? j : journalStore.merge(j, journalStore.load());
    const r = journalStore.save(state.journal);
    if (!r.ok) toast(`Could not save: ${r.error}. Export your journal now.`, { warn: true, ms: 8000 });
    return r.ok; // false: "Delete synced copy" must not go on
  },
  snapshot: (j) => journalStore.snapshot(j),
  wipe: () => journalStore.wipeLocal(), // "Remove it from this browser" also removes the kept copy and unsent drafts
  onChange: (detail) => {
    if (detail.expired) toast('Signed out of sync. Sign in again on the Journal page.', { warn: true, ms: 6000 });
    if (detail.wiped) afterWipe();
    dispatchEvent(new CustomEvent(SYNC_EVENT, { detail }));
  },
});
export const syncUi = makeSyncUi({ syncer });

/**
 * "Remove it from this browser", in this tab or another: build the page again from the emptied journal, so no
 * entry or unsaved draft stays on screen and no open text box saves one back. A draft that a box saved after
 * the wipe goes too. The hashchange event rebuilds the page through the router and stops a playing Listen row.
 */
function afterWipe() {
  journalStore.wipeLocal();
  state.journal = journalStore.load();
  dispatchEvent(new HashChangeEvent('hashchange'));
}
syncer.onWipedElsewhere(afterWipe);

let asked = false;
function askPersistentStorage() {
  if (asked || !navigator.storage?.persist) return;
  asked = true;
  navigator.storage.persisted().then((p) => p || navigator.storage.persist()).catch(() => {});
}

addEventListener('storage', (e) => { if (e.key === journalStore.KEY) state.journal = journalStore.load(); });

const safeDecode = (s) => { try { return decodeURIComponent(s); } catch { return s; } };

// The routes: [pattern, view, nav key]. Analytics sends the route of a matching fragment (never its query),
// and "unknown" for any other fragment, so no path part takes free text.
const ROUTES = [
  [/^#?\/?$/, () => castView(), 'cast'],
  // ?d= a cast from the journal; ?l= a line to scroll to (a search result).
  [/^#\/h\/(\d{1,2})(?:\?(?:d=([\w-]+)|l=([1-7])))?$/, (m) => hexagramView(Number(m[1]), m[2], m[3] ? Number(m[3]) : null), null],
  [/^#\/search(?:\?q=([^&]*))?$/, (m) => searchView(m[1] ? safeDecode(m[1]) : ''), 'search'],
  [/^#\/browse(?:\?v=(\w+))?$/, (m) => browseView(m[1]), 'browse'],
  [/^#\/trigrams$/, () => trigramsView(), 'browse'],
  [/^#\/journal$/, () => journalView(), 'journal'],
  [/^#\/about(?:\?s=([\w-]+))?$/, (m) => aboutView(m[1]), 'about'],
  [/^#\/how$/, () => howView(), 'about'],
];
startRouter(ROUTES);
trackView(location.hash, ROUTES);
addEventListener('hashchange', () => trackView(location.hash, ROUTES));

if (passkeysAvailable() || syncer.record()) {
  syncer.check();
  document.addEventListener('visibilitychange', () => syncer.syncNow({ keepalive: document.visibilityState === 'hidden' }));
  addEventListener('online', () => syncer.syncNow());
}

registerServiceWorker();
