// Entry: app state, optional passkey sync, and routes for the Book of Changes.
import { toast, scrollSoon } from './core/ui.js';
import { startRouter, registerServiceWorker } from './core/router.js';
import { startTrail } from './core/trail.js';
import { showBuild } from './core/build-stamp.js';
import { trackView, track } from './core/track.js';
import { mountShareMenu } from './core/share-menu.js';
import { h } from './core/ui.js';
import { makeSyncer, makeSetJournal, makeSave, available as passkeysAvailable, SYNC_EVENT } from './core/sync.js';
import { makeSyncUi } from './core/sync-ui.js';
import { gateDrafts, afterWipeDrafts } from './core/drafts.js';
import { PACK, journalStore } from './text/pack.js';
import { castView } from './views/cast.js';
import { hexagramView, openLegge } from './views/hexagram.js';
import { browseView } from './views/browse.js';
import { trigramsView } from './views/trigrams.js';
import { journalView } from './views/journal.js';
import { aboutView } from './views/about.js';
import { howView } from './views/how.js';
import { focusOn, placeOn } from './text/page-place.js';
import { openLinkedChar, openLinkedWhy } from './views/linked-sheet.js';
import { searchView } from './views/search.js';
import { wireSkipLink } from './views/skip-link.js';

registerServiceWorker();
// Trail: taps blink, and Back brings the reader to the place they left (core/trail.js). The router scrolls on
// a return, so the browser does not.
startTrail();
showBuild(); // the commit in the footer
if ('scrollRestoration' in history) history.scrollRestoration = 'manual';

/**
 * The journal in memory. change(mutate) changes it and saves (makeSave in core/sync.js); it resolves false when
 * nothing was saved. An editor passes the syncer.stamp() of the time it opened: a save under another account
 * is refused (guardWrite). While "Remove it from this browser" runs in some tab, the change waits, and then runs on
 * the journal as it is (the caller keeps its text on screen meanwhile).
 */
export const state = {
  journal: journalStore.load(),
  change: (mutate, stamp) => saver.change(mutate, stamp),
};

// Optional passkey sync. A sync saves straight to storage (not state.change), so it never triggers itself.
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
  // false: "Delete synced copy" and "Remove it from this browser" must not go on
  setJournal: makeSetJournal({
    journal: journalStore, state, storage: lsProxy,
    onFail: (error) => toast(`Could not save: ${error}. Export your journal now.`, { warn: true, ms: 8000 }),
  }),
  reload: () => { state.journal = journalStore.load(); },
  snapshot: (j) => journalStore.snapshot(j),
  // "Remove it from this browser" also removes the kept copy and unsent drafts. Only the tab that runs it calls this.
  wipe: () => journalStore.wipeLocal(),
  locks: navigator.locks, // one sign-out or delete at a time across tabs (without them, no remove or delete)
  onChange: (detail) => {
    if (detail.expired) toast('Signed out of sync. Sign in again on the Journal page.', { warn: true, ms: 6000 });
    if (detail.wiped) afterWipe({ here: true });
    dispatchEvent(new CustomEvent(SYNC_EVENT, { detail }));
  },
  onDefer: () => toast('Another tab is removing the journal from this browser. This will be saved when it is done.', { warn: true, ms: 8000 }),
  onRefused: () => toast('Not saved: another account is signed in here now. Copy your text if you need it.', { warn: true, ms: 12000 }),
  // A write waits in the queue: closing or reloading the tab now would lose it, so the browser asks first.
  onPending: (waiting) => { if (waiting) addEventListener('beforeunload', holdUnload); else removeEventListener('beforeunload', holdUnload); },
});
// Every journal save and draft write goes through the syncer's gate: it waits while a removal runs.
const saver = makeSave({
  journal: journalStore, state, storage: lsProxy, gate: (write, stamp) => syncer.guardWrite(write, stamp),
  onFail: (error) => toast(`Could not save: ${error}. Export your journal now.`, { warn: true, ms: 8000 }),
  onSaved: () => { askPersistentStorage(); syncer.syncNow(); },
});
gateDrafts((write) => syncer.guardWrite(write), () => syncer.generation());
export const syncUi = makeSyncUi({ syncer, journal: journalStore, drawWords: ['cast', 'casts'] });

/**
 * "Remove it from this browser", in this tab or another. The journal in memory is already the emptied one
 * (the syncer reloaded it). An editor with typed text keeps it, and the page is not built again: Save keeps
 * the text. With no typed text, the router builds the page again, so no removed entry stays on screen (the
 * hashchange event also stops a playing Listen row). Storage is never removed here: only the tab that ran
 * the wipe removes it (the syncer calls `wipe`).
 */
function afterWipe({ here = false } = {}) {
  if (afterWipeDrafts()) {
    if (!here) toast('The journal was removed from this browser in another tab. Your unsaved text is still here; Save keeps it.', { warn: true, ms: 10000 });
    return;
  }
  dispatchEvent(new HashChangeEvent('hashchange'));
}
syncer.onWipedElsewhere(() => afterWipe());

function holdUnload(e) { e.preventDefault(); e.returnValue = ''; }

let asked = false;
function askPersistentStorage() {
  if (asked || !navigator.storage?.persist) return;
  asked = true;
  navigator.storage.persisted().then((p) => p || navigator.storage.persist()).catch(() => {});
}

// Every load of the journal from storage goes through the syncer: it notes the account the journal is for.
addEventListener('storage', (e) => { if (e.key === journalStore.KEY) syncer.reloadJournal(); });
// Back from the back-forward cache: storage events were missed. Reload only when WIPED or the account changed
// (revive): memory may hold an entry that storage refused, kept for Export.
addEventListener('pageshow', (e) => { if (e.persisted) syncer.revive(); });

const safeDecode = (s) => { try { return decodeURIComponent(s); } catch { return s; } };

// The routes: [pattern, view, nav key]. Analytics sends the route of a matching fragment (never its query),
// and "unknown" for any other fragment, so no path part takes free text.
const ROUTES = [
  [/^#?\/?$/, (m, { live }) => castView({ live }), 'cast'],
  // ?d= a cast from the journal; ?l= a line to scroll to; ?c= a character whose story opens; ?t=legge his translation,
  // unfolded (search results).
  [/^#\/h\/(\d{1,2})(?:\?(?:d=([\w-]+)|l=([1-7])|c=([^&]+)|t=(legge)))?$/, async (m, { live }) => {
    const node = await hexagramView(Number(m[1]), m[2], m[3] ? Number(m[3]) : null, { live });
    if (node && m[4]) openLinkedChar(node, safeDecode(m[4]), live);
    if (node && m[5]) openLegge(node);
    return node;
  }, null],
  [/^#\/search(?:\?q=([^&]*))?$/, (m) => searchView(m[1] ? safeDecode(m[1]) : ''), 'search'],
  [/^#\/browse(?:\?v=(\w+))?$/, (m) => browseView(m[1]), 'browse'],
  [/^#\/trigrams$/, () => trigramsView(), 'browse'],
  [/^#\/journal$/, (m, { back, live }) => journalView({ restore: back, live }), 'journal'], // Back brings back the search and filters
  [/^#\/about(?:\?(?:s=([\w-]+)|why=([\w-]+)))?$/, async (m, { live }) => {
    const node = await aboutView(m[1], { live });
    if (node && m[2]) openLinkedWhy(node, m[2], live);
    return node;
  }, 'about'],
  // ?s= a section to scroll to, as on About (a "Read more" from a why? sheet); ?why= a why? sheet (a search result).
  [/^#\/how(?:\?(?:s=([\w-]+)|why=([\w-]+)))?$/, async (m, { live }) => {
    const node = await howView(m[1]);
    if (m[1]) scrollSoon(() => (node.isConnected ? focusOn(placeOn(node, m[1])) : null));
    if (m[2]) openLinkedWhy(node, m[2], live);
    return node;
  }, 'about'],
];
wireSkipLink();
startRouter(ROUTES);
trackView(location.hash, ROUTES);
// The Share button at the top right: Share this page, and Add to Home Screen (share-menu.js, as in the Library).
mountShareMenu(document.getElementById('share-slot'), {
  url: () => { // a shared link drops the private cast id (#/h/12?d=…)
    const u = new URL(location.href);
    const [path, query = ''] = u.hash.split('?');
    const q = new URLSearchParams(query);
    q.delete('d');
    u.hash = q.size ? `${path}?${q}` : path;
    return !path || path === '#/' ? `${u.origin}${u.pathname}` : u.href;
  },
  after: () => h('p', { text: 'The icon opens the Yi Jing full screen, and it works offline. It keeps its own journal: turn on sync on the Journal page to share it with your other devices.' }),
  onEvent: (name, detail) => track(name, detail),
});
addEventListener('hashchange', () => trackView(location.hash, ROUTES));

if (passkeysAvailable() || syncer.record()) {
  syncer.check();
  document.addEventListener('visibilitychange', () => syncer.syncNow({ keepalive: document.visibilityState === 'hidden' }));
  addEventListener('online', () => syncer.syncNow());
}
