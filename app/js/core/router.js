// Hash router and service-worker update flow. (Core.)
import { h, fill, showUpdate, offerReload, toast } from './ui.js';
import { closeAll } from './sheet.js';
import { searchFiles, searchUsed } from './search.js';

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

/**
 * The controllerchange handler. On a first visit (no worker controlled the page at load) the first change is
 * the worker's claim after its install: warm(). Every later change is an update's "Refresh" (skipWaiting):
 * reload(), once, in the tab that tapped it (tapped()). Another tab only offers a reload (offer()): the reader
 * may be writing there.
 */
export function onControllerChange({ hadController, warm, reload, tapped = () => true, offer = () => {} }) {
  let had = hadController;
  let reloading = false;
  return () => {
    if (!had) { had = true; warm(); return; }
    if (reloading) return;
    if (!tapped()) { offer(); return; }
    reloading = true;
    reload();
  };
}

export function registerServiceWorker() {
  if (!('serviceWorker' in navigator) || location.protocol !== 'https:') return;
  const hadController = !!navigator.serviceWorker.controller;
  let tapped = false; // this tab tapped "Refresh"; only it reloads at once
  navigator.serviceWorker.register('sw.js').then((reg) => {
    const offer = (w) => showUpdate(() => { tapped = true; w.postMessage('skipWaiting'); });
    if (reg.waiting && navigator.serviceWorker.controller) offer(reg.waiting);
    reg.addEventListener('updatefound', () => {
      const w = reg.installing;
      w?.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) offer(w); });
    });
  }).catch(() => {});
  // A first visit: the worker takes control (clients.claim) only after its install. What the page fetched
  // before that went past it, so a first visit straight to #/search left the model and index out of the
  // offline copy. When this visit used search, fetch every search file once more now, through the worker,
  // which caches them (from the HTTP cache when it can). Files the page fetches later go through it anyway.
  const warm = () => { for (const url of lazyToWarm(searchUsed(), searchFiles(), document.baseURI)) fetch(url).catch(() => {}); };
  navigator.serviceWorker.addEventListener('controllerchange', onControllerChange({
    hadController, warm, reload: () => location.reload(), tapped: () => tapped, offer: () => offerReload(() => location.reload()),
  }));
  navigator.serviceWorker.addEventListener('message', (e) => { if (e.data === 'incomplete') toast('Offline copy incomplete. It will retry next time.', { warn: true }); });
}
