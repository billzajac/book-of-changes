// Hash router and service-worker update flow. (Core.)
import { h, fill, showUpdate, toast } from './ui.js';
import { closeAll } from './sheet.js';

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

export function registerServiceWorker() {
  if (!('serviceWorker' in navigator) || location.protocol !== 'https:') return;
  const hadController = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.register('sw.js').then((reg) => {
    const offer = (w) => showUpdate(() => w.postMessage('skipWaiting'));
    if (reg.waiting && navigator.serviceWorker.controller) offer(reg.waiting);
    reg.addEventListener('updatefound', () => {
      const w = reg.installing;
      w?.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) offer(w); });
    });
  }).catch(() => {});
  let reloading = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (reloading || !hadController) return; reloading = true; location.reload(); });
  navigator.serviceWorker.addEventListener('message', (e) => { if (e.data === 'incomplete') toast('Offline copy incomplete. It will retry next time.', { warn: true }); });
}
