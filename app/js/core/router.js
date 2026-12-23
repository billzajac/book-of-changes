// Hash router and service-worker update flow. (Core.)
import { h, fill, toast } from './ui.js';
import { closeAll } from './sheet.js';
import { releaseGone } from './drafts.js';
import { makeReturns, lastTap, waitLeft, bringBack, placeOnLoad, returnPlace, findRecord, blink, focusQuiet } from './trail.js';
import { searchFiles, searchUsed, deepFilesUsed } from './search.js';

/**
 * routes: [[RegExp, (match, { back, live }) => Promise<Node|null>|Node, navKey?]]
 * back: true when the page opens by Back or Forward (history traversal); a view may bring back its own state then.
 * live(): false once a newer route has started. A view that takes something shared as it builds (the draft
 * editors, a window listener, module state) asks after each await, and returns null when it is no longer the newest.
 * nav links carry data-nav="<navKey>"; the matching one gets aria-current.
 */
export function startRouter(routes, { notFound = () => h('p', {}, 'Nothing here. ', h('a', { href: '#/', text: 'Go to the start.' })) } = {}) {
  // Trail: Back or Forward to a page brings back the place the reader left it at (trail.js).
  const returns = makeReturns();
  addEventListener('popstate', (e) => returns.pop(e.state, location.hash));
  let seq = 0; // routes in the order they started; only the newest one shows its page
  let loading = null; // the newest route while its page is not on screen yet: { hash, first, back }
  // The first route: Back from another site brings the link left by (or the noted place); a reload, the place.
  const navType = globalThis.performance?.getEntriesByType?.('navigation')?.[0]?.type;
  let firstPlace = navType === 'back_forward' ? returnPlace(history.state) : placeOnLoad() != null ? { rec: null, y: placeOnLoad() } : null;
  // Back to a page the browser kept whole (back-forward cache): its scroll is kept; the link left by blinks.
  addEventListener('pageshow', (e) => {
    const p = e.persisted ? returnPlace(history.state) : null;
    const el = p?.rec ? findRecord(document.getElementById('view'), p.rec) : null;
    if (el) { blink(el); focusQuiet(el); }
  });
  async function route(e) {
    closeAll({ leaving: true });
    const mine = ++seq;
    // The place to bring back. A route that replaces a loading one for the same page keeps that one's place.
    const kept = loading?.hash === location.hash ? loading : null;
    const first = firstPlace || kept?.first; firstPlace = null;
    const back = returns.take(location.hash, Boolean(e?.oldURL)) || kept?.back; // code that dispatches hashchange sends no oldURL
    loading = { hash: location.hash, first, back };
    // The old page stays a moment, so the link just tapped is seen to blink. Before the view runs: a view's
    // scrollSoon() must find the new page in place.
    const t = lastTap();
    const wait = back ? 0 : waitLeft(t?.at, t?.kb);
    if (wait) await new Promise((r) => setTimeout(r, wait));
    const live = () => mine === seq;
    if (!live()) return;
    if (wait) closeAll({ leaving: true }); // a note tapped on the old page during the wait
    const view = document.getElementById('view');
    const hash = location.hash || '#/';
    let node, nav = null;
    try {
      for (const [re, fn, key] of routes) {
        const m = hash.match(re);
        if (m) { node = await fn(m, { back: !!back, live }); nav = key ?? null; break; }
      }
      if (!node) node = notFound();
    } catch (err) {
      if (!live()) return;
      console.error(err);
      node = h('div', { class: 'pending' }, h('p', { text: 'This page could not load. If you are offline, the offline copy may be incomplete.' }), h('p', { class: 'small', text: String(err.message || err) }));
    }
    if (!live()) return; // a newer route started while this page loaded; its view took no editors (live, above)
    loading = null;
    fill(view, node);
    releaseGone(); // the old page's journal box saved drafts until now
    for (const a of document.querySelectorAll('[data-nav]')) {
      if (a.dataset.nav === nav) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    }
    view.focus({ preventScroll: true });
    if (back) bringBack(back.rec, { root: view, y: back.y }); // scroll, then the tapped link blinks and has focus
    else if (first) bringBack(first.rec, { root: view, y: first.y }); // a reload or a return from another site
    else window.scrollTo(0, 0);
  }
  addEventListener('hashchange', route);
  route();
  return route;
}

/**
 * The search files to fetch again once the worker controls the page: every known one (`files`, relative to
 * `base`) when this visit used search, also one whose download is still under way; else none.
 */
export function lazyToWarm(used, files, base) {
  return used ? files.map((f) => new URL(f, base).href) : [];
}

// A first visit directly to Search may fetch files before the worker controls it. Fetch those
// again on the first claim so the worker can store them for offline search.
export function registerServiceWorker(sw = navigator.serviceWorker) {
  if (!sw || location.protocol !== 'https:') return;
  // A cached entry can still run under the previous HTML, which has no early update script.
  if (!document.querySelector('script[src="js/core/sw-update.js"]')) {
    sw.register('sw.js', { updateViaCache: 'none' }).catch(() => {});
  }
  if (!sw.controller) sw.addEventListener('controllerchange', () => {
    for (const url of lazyToWarm(searchUsed(), [...searchFiles(), ...deepFilesUsed()], document.baseURI)) fetch(url).catch(() => {});
  }, { once: true });
  sw.addEventListener('message', (event) => {
    if (event.data === 'incomplete') toast('Offline copy incomplete. It will retry next time.', { warn: true });
  });
}
