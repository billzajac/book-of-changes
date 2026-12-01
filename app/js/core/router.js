// Hash router and service-worker update flow. (Core.)
import { h, fill, toast } from './ui.js';
import { closeAll } from './sheet.js';
import { searchFiles, searchUsed, deepFilesUsed } from './search.js';

/**
 * routes: [[RegExp, (match) => Promise<Node>|Node, navKey?]]
 * nav links carry data-nav="<navKey>"; the matching one gets aria-current.
 */
export function startRouter(routes, { notFound = () => h('p', {}, 'Nothing here. ', h('a', { href: '#/', text: 'Go to the start.' })) } = {}) {
  async function route() {
    closeAll();
    const view = document.getElementById('view');
    const hash = location.hash || '#/';
    let node, nav = null;
    try {
      for (const [re, fn, key] of routes) {
        const m = hash.match(re);
        if (m) { node = await fn(m); nav = key ?? null; break; }
      }
      if (!node) node = notFound();
    } catch (e) {
      console.error(e);
      node = h('div', { class: 'pending' }, h('p', { text: 'This page could not load. If you are offline, the offline copy may be incomplete.' }), h('p', { class: 'small', text: String(e.message || e) }));
    }
    fill(view, node);
    for (const a of document.querySelectorAll('[data-nav]')) {
      if (a.dataset.nav === nav) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    }
    window.scrollTo(0, 0);
    view.focus({ preventScroll: true });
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
