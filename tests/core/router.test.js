// The service-worker glue in core/router.js: the search files to warm after the worker takes control, and the
// controllerchange handler.
import { test } from 'node:test';
import { fakeBrowser } from './helpers/fake-browser.js';
import assert from 'node:assert/strict';
import { lazyToWarm, registerServiceWorker, startRouter } from '../../app/js/core/router.js';
import { draftWriter, openDrafts } from '../../app/js/core/drafts.js';
import { makeSearchData, searchFiles, searchUsed } from '../../app/js/core/search.js';

test('lazyToWarm: every known search file when this visit used search (a download under way too), else none', () => {
  const base = 'https://app.example/#/search?q=x';
  const files = ['data/search/index.json', 'data/search/vecs.bin', 'model/m.json', 'model/m.bin'];
  assert.deepEqual(lazyToWarm(false, files, base), [], 'no search this visit: nothing to fetch');
  assert.deepEqual(lazyToWarm(true, files, base), [
    'https://app.example/data/search/index.json', 'https://app.example/data/search/vecs.bin',
    'https://app.example/model/m.json', 'https://app.example/model/m.bin',
  ]);
});

test('searchFiles lists the model and the index; searchUsed() turns true when the page starts loading either', async () => {
  assert.deepEqual(searchFiles({ model: 'm' }), ['data/search/index.json', 'data/search/vecs.bin', 'model/m.json', 'model/m.bin']);
  assert.equal(searchUsed(), false);
  const data = makeSearchData({ model: 'm', fetchFn: () => new Promise(() => {}) }); // never answers: still under way
  assert.equal(searchUsed(), false, 'made, not used');
  data.fetchModel();
  assert.equal(searchUsed(), true);
});

test('only a first claim warms search downloads that started before the worker controlled this visit', (t) => {
  const urls = [];
  t.mock.method(globalThis, 'fetch', async (url) => { urls.push(url); });
  const browser = fakeBrowser();
  t.after(browser.restore);
  browser.location.protocol = 'https:';
  browser.document.baseURI = 'https://app.example/';
  makeSearchData({ model: 'm', fetchFn: () => new Promise(() => {}) }).fetchModel();
  for (const controller of [null, {}]) {
    const sw = Object.assign(new EventTarget(), { controller, register: async () => {} });
    registerServiceWorker(sw);
    sw.dispatchEvent(new Event('controllerchange'));
    sw.dispatchEvent(new Event('controllerchange'));
  }
  assert.deepEqual(urls, searchFiles().map((f) => new URL(f, 'https://app.example/').href));
});

// Two pages: '#/slow' ends its load only when the test says so; '#/' and '#/two' are ready at once.
function twoPages(t) {
  const heard = {}; // the window's listeners by event type
  const browser = fakeBrowser();
  t.after(browser.restore);
  globalThis.window = globalThis;
  t.after(() => { delete globalThis.window; });
  for (const k of ['addEventListener', 'scrollTo']) { // the window's; Node has neither
    const had = globalThis[k];
    globalThis[k] = (type, fn) => { if (typeof fn === 'function') (heard[type] ||= []).push(fn); };
    t.after(() => { if (had) globalThis[k] = had; else delete globalThis[k]; });
  }
  const view = browser.document.createElement('div');
  view.setAttribute('id', 'view');
  browser.document.body.append(view);
  const el = (text) => { const n = browser.document.createElement('p'); n.textContent = text; return n; };
  const built = [];
  const ends = [];
  const asked = []; // for each start of the slow page: was it a Back?
  const settle = async () => { for (let i = 0; i < 20; i++) await Promise.resolve(); };
  const route = startRouter([
    [/^#?\/?$/, () => { built.push('home'); return el('home'); }],
    [/^#\/two$/, () => { built.push('two'); return el('two'); }],
    [/^#\/slow$/, async (m, { live, back }) => {
      asked.push(back);
      await new Promise((resolve, reject) => ends.push({ resolve, reject }));
      if (!live()) return null;
      built.push('slow');
      return el('slow');
    }],
  ]);
  const go = async (hash, e) => { browser.location.hash = hash; route(e); await settle(); };
  const backTo = async (hash) => { // the browser's Back: popstate with the entry's state, then a real hashchange
    browser.location.hash = hash;
    for (const fn of heard.popstate) fn({ state: { here: 700, hereAt: 1 } });
    route({ oldURL: 'x' });
    await settle();
  };
  return { browser, view, built, ends, asked, settle, go, backTo };
}

test('a page that ends its load after the reader left builds nothing, and the page on screen stays', async (t) => {
  const p = twoPages(t);
  await p.settle();
  await p.go('#/slow');
  await p.go('#/two');
  const shown = p.view.firstChild;
  assert.equal(shown.textContent, 'two');
  p.ends[0].resolve();
  await p.settle();
  assert.equal(p.view.firstChild, shown, 'the same node: a draw or typed text in it lives on');
  assert.deepEqual(p.built, ['home', 'two']);
});

test('a page that fails after the reader left shows no error', async (t) => {
  const p = twoPages(t);
  t.mock.method(console, 'error', () => {});
  await p.settle();
  await p.go('#/slow');
  await p.go('#/two');
  p.ends[0].reject(new Error('offline'));
  await p.settle();
  assert.equal(p.view.textContent, 'two');
});

test('the same page asked for again while it loads shows once', async (t) => {
  const p = twoPages(t);
  await p.settle();
  await p.go('#/slow');
  await p.go('#/slow');
  p.ends[0].resolve();
  await p.settle();
  assert.equal(p.view.textContent, 'home');
  p.ends[1].resolve();
  await p.settle();
  assert.equal(p.view.textContent, 'slow');
  assert.deepEqual(p.built, ['home', 'slow']);
});

test('a second route for a page that is still loading keeps the place Back asked for; another page drops it', async (t) => {
  const p = twoPages(t);
  await p.settle();
  await p.backTo('#/slow');
  await p.go('#/slow'); // code asks for the page again (a journal removed in another tab)
  assert.deepEqual(p.asked, [true, true]);
  await p.go('#/two');
  await p.go('#/slow');
  assert.deepEqual(p.asked, [true, true, false]);
});

test('a box on the old page saves its draft until the next page shows; then its writer ends', async (t) => {
  const p = twoPages(t);
  await p.settle();
  const store = { v: '' };
  let text = '';
  const w = draftWriter({ load: () => store.v, save: (v) => { store.v = v; }, text: () => text, el: p.view.firstChild });
  const open = openDrafts();
  await p.go('#/slow');
  text = 'typed while it loads'; w.schedule();
  assert.equal(store.v, 'typed while it loads');
  assert.equal(openDrafts(), open);
  p.ends[0].resolve();
  await p.settle();
  assert.equal(openDrafts(), open - 1);
});
