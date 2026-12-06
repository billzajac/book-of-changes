// Hash router and service-worker update flow. (Core.)
import { h, fill, toast } from './ui.js';
import { closeAll } from './sheet.js';
import { makeReturns, lastTap, waitLeft, bringBack, placeOnLoad, returnPlace, findRecord, blink, focusQuiet } from './trail.js';
import { searchFiles, searchUsed, deepFilesUsed } from './search.js';

/**
 * routes: [[RegExp, (match, { back }) => Promise<Node>|Node, navKey?]]
 * back: true when the page opens by Back or Forward (history traversal); a view may bring back its own state then.
 * nav links carry data-nav="<navKey>"; the matching one gets aria-current.
 */
export function startRouter(routes, { notFound = () => h('p', {}, 'Nothing here. ', h('a', { href: '#/', text: 'Go to the start.' })) } = {}) {
  // Trail: Back or Forward to a page brings back the place the reader left it at (trail.js).
  const returns = makeReturns();
  addEventListener('popstate', (e) => returns.pop(e.state, location.hash));
  let seq = 0, filled = 0; // routes in the order they started; the newest one shown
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
    const first = firstPlace; firstPlace = null;
    const back = returns.take(location.hash, Boolean(e?.oldURL)); // code that dispatches hashchange sends no oldURL
    // The old page stays a moment, so the link just tapped is seen to blink. Before the view runs: a view's
    // scrollSoon() must find the new page in place.
    const t = lastTap();
    const wait = back ? 0 : waitLeft(t?.at, t?.kb);
    if (wait) await new Promise((r) => setTimeout(r, wait));
    if (mine !== seq) return;
    if (wait) closeAll({ leaving: true }); // a note tapped on the old page during the wait
    const view = document.getElementById('view');
    const hash = location.hash || '#/';
    let node, nav = null;
    try {
      for (const [re, fn, key] of routes) {
        const m = hash.match(re);
        if (m) { node = await fn(m, { back: !!back }); nav = key ?? null; break; }
      }
      if (!node) node = notFound();
    } catch (err) {
      console.error(err);
      node = h('div', { class: 'pending' }, h('p', { text: 'This page could not load. If you are offline, the offline copy may be incomplete.' }), h('p', { class: 'small', text: String(err.message || err) }));
    }
    // A route that ends after a newer one was shown: its view took the page's editors (journal drafts) as it was
    // built, so the newest page is built again (and gets them back) in place of showing this one.
    if (mine < filled) { route(); return; }
    filled = mine;
    fill(view, node);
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
