// Draft writers (core/drafts.js): the last writer wins, every write through the gate, a writer from before a
// wipe waits for new typing, and editors keep their typed text when another tab removes the journal.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { draftWriter, openDrafts, gateDrafts, releaseGone, afterWipeDrafts } from '../../app/js/core/drafts.js';

/** One editor: its stored draft (store.v) and its text box (box.value). */
function editor(initial = '') {
  const store = { v: initial };
  const box = { value: initial };
  return { store, box, io: { load: () => store.v, save: (v) => { store.v = v; }, text: () => box.value } };
}

test('a delayed draft write runs once after the delay; flush writes at once and stops the timer', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const e = editor();
  const w = draftWriter(e.io, { delay: 600 });
  e.box.value = 'a';
  w.schedule(); w.schedule();
  t.mock.timers.tick(599);
  assert.equal(e.store.v, '');
  t.mock.timers.tick(1);
  assert.equal(e.store.v, 'a');
  e.box.value = 'ab';
  w.schedule();
  w.flush();
  assert.equal(e.store.v, 'ab');
  e.box.value = 'abc';
  t.mock.timers.tick(1000);
  assert.equal(e.store.v, 'ab', 'the timer stopped at flush: no late write');
  w.release();
});

test('the last writer wins: two editors on one draft both write, and neither stops autosaving', () => {
  const store = { v: '' };
  const io = (box) => ({ load: () => store.v, save: (v) => { store.v = v; }, text: () => box.value });
  const a = { value: '' }, b = { value: '' };
  const wa = draftWriter(io(a)), wb = draftWriter(io(b));
  a.value = 'from tab 1'; wa.schedule();
  b.value = 'from tab 2'; wb.schedule();
  assert.equal(store.v, 'from tab 2');
  a.value = 'from tab 1, more'; wa.schedule();
  assert.equal(store.v, 'from tab 1, more');
  wa.release(); wb.release();
});

test('a write that failed (storage full) does not count: the same text writes once storage has room', () => {
  const e = editor();
  let full = true;
  const w = draftWriter({ ...e.io, save: (v) => { if (full) return false; e.store.v = v; return true; } });
  e.box.value = 'long text'; w.schedule();
  assert.equal(e.store.v, '');
  full = false;
  w.schedule();
  assert.equal(e.store.v, 'long text');
  w.release();
});

test('a writer from before a wipe writes nothing (flush, release, a queued write) until the reader types after the wipe', () => {
  let gen = 'w0';
  const queue = [];
  gateDrafts((write) => { queue.push(write); }, () => gen);
  const run = () => { while (queue.length) queue.shift()(); };
  try {
    const e = editor('old draft');
    const w = draftWriter(e.io);
    e.box.value = 'old draft, typed during the removal';
    w.schedule(); // waits at the gate
    gen = 'w1'; e.store.v = ''; // the removal ran
    run();
    assert.equal(e.store.v, '', 'typed before the wipe: not written');
    e.store.v = 'a newer draft from tab 2';
    assert.equal(afterWipeDrafts(), true);
    w.flush(); run();
    assert.equal(e.store.v, 'a newer draft from tab 2', 'no new typing yet: nothing written');
    e.box.value += '!'; w.schedule(); run(); // the reader types after the wipe
    assert.equal(e.store.v, 'old draft, typed during the removal!');
    w.release(); run();
  } finally { gateDrafts((write) => write()); }
});

test('saved(text) clears the draft only while storage still holds that text', () => {
  const e = editor();
  const w = draftWriter(e.io);
  e.box.value = 'an entry';
  w.schedule();
  w.saved('an entry');
  assert.equal(e.store.v, '');
  e.box.value = 'next';
  w.schedule();
  e.store.v = 'tab 2 wrote this'; // another tab on the same page
  w.saved('next');
  assert.equal(e.store.v, 'tab 2 wrote this', 'not the saved text: left alone');
  w.release();
  e.store.v = 'left the page';
  w.saved('left the page'); // the save waited, and the reader left the page meanwhile
  assert.equal(e.store.v, '', 'cleared after release too');
});

test('release ends a writer: it leaves the open set and writes nothing more', () => {
  const e = editor();
  const before = openDrafts();
  const w = draftWriter(e.io);
  assert.equal(openDrafts(), before + 1);
  w.release();
  assert.equal(openDrafts(), before);
  e.box.value = 'late';
  w.schedule(); w.flush();
  assert.equal(e.store.v, '');
});

test('releaseGone ends a writer only once its box has left the page; words typed until then are kept', () => {
  const e = editor();
  const el = { isConnected: true };
  const before = openDrafts();
  const w = draftWriter({ ...e.io, el });
  const other = draftWriter(editor().io); // no el: its owner releases it
  releaseGone(); // another page showed, and this box is in it
  e.box.value = 'typed while the next page loads';
  w.schedule();
  assert.equal(e.store.v, 'typed while the next page loads');
  el.isConnected = false;
  releaseGone();
  e.box.value = 'late';
  w.schedule(); w.flush();
  assert.equal(e.store.v, 'typed while the next page loads');
  assert.equal(openDrafts(), before + 1);
  other.release();
});

test('every write goes through the gate; a write waiting there is queued once, reads the text when it runs, and release waits for it', () => {
  const queue = [];
  gateDrafts((write) => { queue.push(write); });
  try {
    const e = editor();
    const before = openDrafts();
    const w = draftWriter(e.io);
    e.box.value = 'a'; w.schedule();
    e.box.value = 'ab'; w.schedule();
    assert.equal(queue.length, 1, 'queued once');
    assert.equal(e.store.v, '', 'nothing written while the gate holds it');
    w.release(); // the reader left the page during the removal
    assert.equal(openDrafts(), before + 1, 'still open until its write runs');
    e.box.value = 'abc';
    queue.shift()();
    assert.equal(e.store.v, 'abc', 'the text at the time it runs: nothing typed is lost');
    assert.equal(openDrafts(), before, 'it ends after its write');
  } finally { gateDrafts((write) => write()); }
});

test('a write the gate refused does not block the next one, and does not keep a released writer open', async () => {
  let refuse;
  gateDrafts(() => new Promise((resolve) => { refuse = () => resolve(false); }));
  try {
    const e = editor();
    const before = openDrafts();
    const w = draftWriter(e.io);
    e.box.value = 'a'; w.schedule();
    refuse();
    await Promise.resolve(); await Promise.resolve();
    gateDrafts((write) => write());
    e.box.value = 'ab'; w.schedule();
    assert.equal(e.store.v, 'ab');
    gateDrafts(() => new Promise((resolve) => { refuse = () => resolve(false); }));
    e.box.value = 'abc'; w.schedule();
    w.release();
    refuse();
    await Promise.resolve(); await Promise.resolve();
    assert.equal(openDrafts(), before);
  } finally { gateDrafts((write) => write()); }
});

test('after a wipe: every writer stays and writes when the reader types; true only when an editor holds text', () => {
  let gen = 'w0';
  gateDrafts((write) => write(), () => gen);
  try {
    const a = editor('draft a');
    const wa = draftWriter(a.io);
    const b = editor('');
    const wb = draftWriter(b.io);
    a.box.value = 'draft a, and more';
    gen = 'w1'; a.store.v = ''; // the wipe removed every draft
    assert.equal(afterWipeDrafts(), true, 'an editor holds text');
    wa.schedule();
    assert.equal(a.store.v, 'draft a, and more');
    b.box.value = 'late';
    wb.schedule();
    assert.equal(b.store.v, 'late', 'an empty box on a page about to be built again keeps what is typed');
    wa.release(); wb.release();
    assert.equal(afterWipeDrafts(), false);
  } finally { gateDrafts((write) => write()); }
});

test('journal saveDraft says whether storage took it', async () => {
  const { J } = await import('./helpers/journal.js');
  const m = new Map();
  const ok = { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: (k) => m.delete(k) };
  assert.equal(J.saveDraft(1, 'a', ok), true);
  assert.equal(J.saveDraft(1, 'a', { ...ok, setItem: () => { throw new Error('QuotaExceededError'); } }), false);
});
