// The journal browser's component on a small fake DOM: rows that hold typed text or a confirm box are never
// removed, moved to another account's editor, or hidden (an account change, an empty journal, the meaning group,
// a change in another tab), and a row that changed while busy is built again once it is no longer busy.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fakeBrowser } from './helpers/fake-browser.js';

const settle = () => new Promise((r) => setImmediate(r));
const mk = (id, text, rev = 'r1', time = '2026-12-01T10:00:00Z') => ({ id, time, rev, units: [], tags: [], text, meaningText: text, src: null });

let n = 0;
async function setup(meaning = null) {
  const b = fakeBrowser({ hash: '#/journal' });
  const { journalBrowser } = await import('../../app/js/core/journal-browser.js');
  const built = [];
  const renderItem = (x) => { const li = document.createElement('li'); li.append(x.text); built.push(x.id); return li; };
  const jb = journalBrowser({ app: `t${++n}`, noun: { one: 'entry', many: 'entries' }, busy: (li) => !!li.querySelector('textarea'), meaning });
  document.body.append(jb.el);
  const type = (id) => { const li = jb.el.querySelector(`li[data-jb-id="${id}"]`); const ta = document.createElement('textarea'); li.append(ta); return { li, ta }; };
  return { b, jb, renderItem, built, type };
}

test('an account change keeps an open edit, and does not build the old entry with the new account', async () => {
  const { b, jb, renderItem, built, type } = await setup();
  jb.update([mk('a', 'alpha'), mk('b', 'beta')], { renderItem, key: 'acct1' });
  const { li, ta } = type('a');
  built.length = 0;
  jb.update([mk('c', 'gamma')], { renderItem, key: 'acct2' });
  assert.ok(li.isConnected && ta.isConnected, 'the editor stays');
  assert.deepEqual(built, ['c'], 'only the new account\'s entry is built');
  assert.ok(li.classList.contains('jb-kept'));
  ta.remove(); // Cancel
  jb.update([mk('c', 'gamma')], { renderItem, key: 'acct2' });
  assert.equal(li.isConnected, false, 'once closed, the old entry goes');
  b.restore();
});

test('an empty journal (removed in another tab) keeps an open edit, and only that row', async () => {
  const { b, jb, renderItem, type } = await setup();
  jb.update([mk('a', 'alpha'), mk('b', 'beta')], { renderItem, key: 'k' });
  const { li } = type('b');
  jb.update([], { renderItem, key: 'k' });
  assert.ok(li.isConnected);
  assert.deepEqual(jb.el.querySelectorAll('li[data-jb-id]').map((x) => x.dataset.jbId), ['b']);
  b.restore();
});

test('a row edited elsewhere while busy keeps its node; it is built again when the edit closes', async () => {
  const { b, jb, renderItem, built, type } = await setup();
  jb.update([mk('a', 'alpha'), mk('b', 'beta')], { renderItem, key: 'k' });
  const { li, ta } = type('a');
  built.length = 0;
  jb.update([mk('a', 'alpha 2', 'r2'), mk('b', 'beta')], { renderItem, key: 'k' });
  assert.ok(ta.isConnected);
  assert.deepEqual(built, []);
  ta.remove();
  jb.update([mk('a', 'alpha 2', 'r2'), mk('b', 'beta')], { renderItem, key: 'k' });
  assert.equal(li.isConnected, false);
  assert.match(jb.el.querySelector('li[data-jb-id="a"]').textContent, /alpha 2/);
  b.restore();
});

test('a row deleted above a busy row does not move the busy row', async () => {
  const { b, jb, renderItem, type } = await setup();
  jb.update([mk('a', 'alpha', 'r1', '2026-12-03T10:00:00Z'), mk('b', 'beta', 'r1', '2026-12-02T10:00:00Z')], { renderItem, key: 'k' });
  const { li } = type('b');
  const parent = li.parentNode;
  // Moving a node blurs its text box (on a phone, the keyboard closes): count the moves.
  let moves = 0;
  const own = li.remove;
  li.remove = function () { moves++; return own.call(this); };
  jb.update([mk('b', 'beta', 'r1', '2026-12-02T10:00:00Z')], { renderItem, key: 'k' });
  assert.equal(li.parentNode, parent);
  assert.equal(parent.children[0], li);
  assert.equal(moves, 0, 'the busy row was not moved');
  b.restore();
});

test('a busy row in "Close in meaning" stays in that group when the ranking or the query drops it', async () => {
  // Vectors: one dimension per topic word.
  const topics = ['sea', 'grief', 'tree'];
  const vec = (t) => { const v = topics.map((w) => (t.includes(w) ? 1 : 0)); return v.some(Boolean) ? v : null; };
  const meaning = { cached: async () => true, load: async () => ({ embed: vec, knows: (q) => !!vec(q) }) };
  const { b, jb, renderItem, type } = await setup(meaning);
  const items = [mk('a', 'by the sea'), mk('b', 'grief again'), mk('c', 'a tree')];
  jb.update(items, { renderItem, key: 'k' });
  const input = jb.el.querySelector('input');
  input.value = 'grief sorrow'; input.dispatchEvent({ type: 'input' }); b.tick(500);
  for (let i = 0; i < 5; i++) await settle();
  const m = jb.el.querySelector('.jb-meaning').querySelector('li[data-jb-id]');
  assert.ok(m, 'a meaning row is shown');
  const { li, ta } = type(m.dataset.jbId);
  input.value = 'tree'; input.dispatchEvent({ type: 'input' }); b.tick(500);
  for (let i = 0; i < 5; i++) await settle();
  assert.ok(ta.isConnected, 'the edit stays');
  assert.ok(jb.el.querySelector('.jb-meaning').contains(li), 'in the meaning group');
  assert.ok(li.classList.contains('jb-kept'));
  b.restore();
});

test('an older browser of the same app, off the page, does not overwrite the view a Back returns to', async () => {
  const { b, jb: old, renderItem } = await setup();
  const app = `t${n}`;
  const { journalBrowser } = await import('../../app/js/core/journal-browser.js');
  const items = [mk('a', 'alpha'), mk('b', 'beta')];
  old.update(items, { renderItem, key: 'k' });
  old.el.remove();
  const now = journalBrowser({ app, noun: { one: 'entry', many: 'entries' }, restore: false });
  document.body.append(now.el);
  now.update(items, { renderItem, key: 'k' });
  const input = now.el.querySelector('input');
  input.value = 'alpha'; input.dispatchEvent({ type: 'input' }); b.tick(500);
  old.el.querySelector('input').value = 'stale'; old.el.querySelector('input').dispatchEvent({ type: 'blur' }); // the old box loses focus late
  now.el.remove();
  const back = journalBrowser({ app, noun: { one: 'entry', many: 'entries' }, restore: true });
  assert.equal(back.state().q, 'alpha');
  b.restore();
});

test('Back brings each journal visit its own view: the visit id lives in the history entry, not the URL', async () => {
  const { b, jb: first, renderItem } = await setup();
  const app = `t${n}`;
  const { journalBrowser } = await import('../../app/js/core/journal-browser.js');
  const items = [mk('a', 'quiet day'), mk('b', 'travel plans')];
  const search = (jb, q) => { const input = jb.el.querySelector('input'); input.value = q; input.dispatchEvent({ type: 'input' }); b.tick(500); };
  const visitA = history.state;
  assert.equal(typeof visitA?.jbVisit, 'string');
  first.update(items, { renderItem, key: 'k' });
  search(first, 'quiet');
  first.el.remove();
  history.state = { trail: { y: 0 } }; // a new journal visit (a new history entry, with another field)
  const second = journalBrowser({ app, noun: { one: 'entry', many: 'entries' }, restore: false });
  assert.deepEqual(Object.keys(history.state).sort(), ['jbVisit', 'trail']); // the other field stays
  document.body.append(second.el);
  second.update(items, { renderItem, key: 'k' });
  search(second, 'travel');
  second.el.remove();
  const visitB = history.state;
  history.state = visitA; // Back to the first visit
  assert.equal(journalBrowser({ app, noun: { one: 'entry', many: 'entries' }, restore: true }).state().q, 'quiet');
  history.state = visitB;
  assert.equal(journalBrowser({ app, noun: { one: 'entry', many: 'entries' }, restore: true }).state().q, 'travel');
  history.state = null; // an entry another script cleared: the latest view, as before
  assert.equal(journalBrowser({ app, noun: { one: 'entry', many: 'entries' }, restore: true }).state().q, 'travel');
  // The id read when the route started stays with the journal's entry, though the reader left before the browser was made.
  const { journalVisit } = await import('../../app/js/core/journal-browser.js');
  history.state = null;
  const v = journalVisit();
  const journalEntry = history.state;
  history.state = { trail: { y: 9 } }; // the next page's entry
  journalBrowser({ app, noun: { one: 'entry', many: 'entries' }, visit: v });
  assert.deepEqual(history.state, { trail: { y: 9 } });
  assert.equal(journalEntry.jbVisit, v.id);
  b.restore();
});

test('a row kept while busy goes once its box closes (a click), when the view leaves it out', async () => {
  const { b, jb, renderItem, type } = await setup();
  jb.update([mk('a', 'alpha'), mk('b', 'beta')], { renderItem, key: 'k' });
  const { li, ta } = type('a');
  const input = jb.el.querySelector('input');
  input.value = 'beta'; input.dispatchEvent({ type: 'input' }); b.tick(500);
  assert.ok(li.isConnected && li.classList.contains('jb-kept'));
  ta.remove(); // Keep / Cancel closes the box
  jb.el.dispatchEvent({ type: 'click' }); b.tick(1);
  assert.equal(li.isConnected, false);
  b.restore();
});

test("'groups' shows only the units with entries, and all of them on request", async () => {
  const b = fakeBrowser({ hash: '#/journal' });
  const { journalBrowser } = await import('../../app/js/core/journal-browser.js');
  const list = [{ id: 1, short: 'One', label: 'One', group: 'A' }, { id: 2, short: 'Two', label: 'Two', group: 'A' }, { id: 3, short: 'Three', label: 'Three', group: 'B' }];
  const jb = journalBrowser({ app: `g${++n}`, noun: { one: 'entry', many: 'entries' }, units: { one: 'unit', many: 'units', layout: 'groups', list } });
  document.body.append(jb.el);
  jb.update([{ ...mk('a', 'alpha'), units: [1] }], { renderItem: (x) => { const li = document.createElement('li'); li.append(x.text); return li; }, key: 'k' });
  const btns = jb.el.querySelectorAll('.jb-unit');
  assert.deepEqual(btns.map((x) => !!x.hidden), [false, true, true]);
  assert.deepEqual(jb.el.querySelectorAll('.jb-unit-group').map((g) => !!g.hidden), [false, true]);
  const all = jb.el.querySelector('.jb-all');
  assert.equal(all.textContent, 'Show all 3 units');
  all.click();
  assert.deepEqual(btns.map((x) => !!x.hidden), [false, false, false]);
  assert.equal(all.textContent, 'Show only units with entries');
  b.restore();
});
