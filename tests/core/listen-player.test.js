// The Listen player (app/js/core/listen.js): state, highlight, one row at a time, speed, wake lock,
// the page follow (followPage), and the check a page runs before it shows a row (sameSequence).
import { test } from 'node:test';
import assert from 'node:assert/strict';

// listen.js keeps all DOM access inside functions, so it imports cleanly in Node.
const {
  configureListen, LISTEN_EVENT, indexAt, createPlayer, gestureLive, rowView, pageFollowDelta, pageFollowStep, lineOnScreen,
  sameSequence, followPage, recordingFits,
} = await import('../../app/js/core/listen.js');
const { seqHash } = await import('../../app/js/core/markup.js');
const { wordCell } = await import('../../app/js/core/words.js');

configureListen({ app: 'test' });

test('indexAt: empty, before first, exact hit, between, after last', () => {
  assert.equal(indexAt([], 5), -1);
  const t = [0.5, 1.0, 1.5, 2.0];
  assert.equal(indexAt(t, 0.2), -1);
  assert.equal(indexAt(t, 0.5), 0);
  assert.equal(indexAt(t, 1.5), 2);
  assert.equal(indexAt(t, 1.2), 1);
  assert.equal(indexAt(t, 9), 3);
});

// An EventTarget that counts its listeners.
class Target extends EventTarget {
  constructor() { super(); this.count = 0; }
  addEventListener(type, fn, o) { this.count++; super.addEventListener(type, fn, o); }
  removeEventListener(type, fn, o) { this.count--; super.removeEventListener(type, fn, o); }
  fire(type) { this.dispatchEvent(new Event(type)); }
}

class FakeMedia extends Target {
  constructor() {
    super();
    this.paused = true; this.playbackRate = 1; this.defaultPlaybackRate = 1; this.preservesPitch = false;
    this.calls = { play: 0, pause: 0, load: 0, removeSrc: 0 };
  }
  play() { this.calls.play++; this.paused = false; this.fire('play'); return Promise.resolve(); }
  pause() { this.calls.pause++; if (!this.paused) { this.paused = true; this.fire('pause'); } }
  removeAttribute(name) { if (name === 'src') this.calls.removeSrc++; }
  load() { this.calls.load++; }
}

const cell = () => {
  const set = new Set();
  const attrs = new Map();
  return {
    set, attrs,
    classList: { toggle: (c, on) => (on ? set.add(c) : set.delete(c)), remove: (...cs) => cs.forEach((c) => set.delete(c)) },
    setAttribute: (k, v) => attrs.set(k, String(v)),
    removeAttribute: (k) => attrs.delete(k),
  };
};
const current = (cells) => cells.map((c) => c.attrs.get('aria-current') ?? '-');
const classes = (cells) => cells.map((c) => [...c.set].sort().join(' ') || '-');

function setup({ n = 3, store: saved = {}, kind, id = 'row-a', lead, cells: given } = {}) {
  const media = new FakeMedia();
  const cells = given ?? Array.from({ length: n }, cell);
  const frames = [];
  const events = new Target();
  const doc = new Target();
  doc.visibilityState = 'visible';
  const lock = { requests: 0, releases: 0, last: null };
  const log = { stopSay: 0, track: [], states: [], index: [], listen: [], leads: [] };
  // Bypass the count: the stop tests check that the player leaves no listeners of its own.
  EventTarget.prototype.addEventListener.call(events, 'app:listen', (e) => log.listen.push(e.detail));
  const store = new Map(Object.entries(saved));
  let idx = -1;
  let sheet = false;
  const deps = {
    raf: (fn) => frames.push(fn),
    cancelRaf: () => { frames.length = 0; },
    isSheetOpen: () => sheet,
    events, doc,
    wakeLock: {
      request: () => {
        lock.requests++;
        lock.last = { released: false, release() { lock.releases++; this.released = true; return Promise.resolve(); } };
        return Promise.resolve(lock.last);
      },
    },
    stopSay: () => { log.stopSay++; },
    track: (ev, d) => log.track.push([ev, d]),
    storage: { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) },
  };
  const player = createPlayer({
    media, n: 7, cells, deps, kind, id, lead, indexNow: (l) => { log.leads.push(l); return idx; },
    onIndex: (i) => log.index.push(i), onState: (s) => log.states.push(s),
  });
  const step = () => { const q = frames.splice(0); q.forEach((f) => f()); };
  return { media, cells, frames, events, doc, lock, log, store, player, step, at: (i) => { idx = i; }, sheet: (v) => { sheet = v; } };
}
const tick = () => new Promise((r) => setTimeout(r, 0));

test('first toggle stops other sound, tracks once, and plays', async () => {
  const t = setup();
  t.player.toggle();
  assert.equal(t.log.stopSay, 1);
  assert.deepEqual(t.log.track, [['listen', 'zh 7']]);
  assert.equal(t.media.calls.play, 1);
  assert.equal(t.player.state, 'loading');
  t.media.fire('playing');
  assert.equal(t.player.state, 'playing');
  t.player.toggle();
  assert.equal(t.player.state, 'paused');
  t.player.toggle();
  assert.equal(t.media.calls.play, 2);
  assert.equal(t.log.track.length, 1);
});

test('classes follow indexNow, and onIndex fires on change only', () => {
  const t = setup();
  t.player.toggle();
  t.media.fire('playing');
  t.at(0); t.step();
  assert.deepEqual(classes(t.cells), ['now', '-', '-']);
  t.step();
  t.at(2); t.step();
  assert.deepEqual(classes(t.cells), ['done', 'done', 'now']);
  assert.deepEqual(t.log.index, [0, 2]);
  t.at(3); t.step();
  assert.deepEqual(classes(t.cells), ['done', 'done', 'done']);
  assert.deepEqual(t.log.index, [0, 2], 'onIndex is never called past the last cell');
});

test('an unlit row (no cells: the recording reads another text) plays and never calls onIndex', () => {
  const t = setup({ cells: [] });
  t.player.toggle();
  t.media.fire('playing');
  assert.equal(t.player.state, 'playing');
  for (const i of [-1, 0, 5]) { t.at(i); t.step(); } // the end gives cells.length = 0
  assert.deepEqual(t.log.index, []);
  t.media.fire('ended');
  assert.equal(t.player.state, 'idle');
});

test('an open sheet pauses, and later frames do not resume', () => {
  const t = setup();
  t.player.toggle();
  t.media.fire('playing');
  t.at(1); t.step();
  t.sheet(true); t.step();
  assert.equal(t.media.paused, true);
  assert.equal(t.player.state, 'paused');
  t.sheet(false); t.step(); t.step();
  assert.equal(t.media.calls.play, 1);
  assert.equal(t.player.state, 'paused');
});

test('app:sound pauses', () => {
  const t = setup();
  t.player.toggle();
  t.media.fire('playing');
  t.events.fire('app:sound');
  assert.equal(t.media.paused, true);
  assert.equal(t.player.state, 'paused');
});

test('resume after a app:sound pause stops other sound again, but tracks once', () => {
  const t = setup();
  t.player.toggle();
  t.media.fire('playing');
  t.events.fire('app:sound');
  assert.equal(t.player.state, 'paused');
  t.player.toggle();
  assert.equal(t.log.stopSay, 2);
  assert.equal(t.log.track.length, 1);
});

test('retry after an error stops other sound too', () => {
  const t = setup();
  t.player.toggle();
  t.media.fire('error');
  t.player.toggle();
  assert.equal(t.log.stopSay, 2);
  assert.equal(t.media.calls.load, 1);
  assert.equal(t.log.track.length, 1);
});

test('aria-current is on the now cell only', () => {
  const t = setup();
  t.player.toggle();
  t.media.fire('playing');
  t.at(1); t.step();
  assert.deepEqual(current(t.cells), ['-', 'true', '-']);
  t.at(2); t.step();
  assert.deepEqual(current(t.cells), ['-', '-', 'true']);
  t.at(3); t.step();
  assert.deepEqual(current(t.cells), ['-', '-', '-']);
  t.at(0); t.step();
  t.media.fire('ended');
  assert.deepEqual(current(t.cells), ['-', '-', '-']);
});

test('wake lock: a lock the browser released while loading is asked for again on playing', async () => {
  const t = setup();
  t.player.toggle();
  t.media.fire('playing');
  await tick();
  assert.equal(t.lock.requests, 1);
  t.media.fire('waiting'); // loading; then the page hides and the browser drops the lock
  t.lock.last.released = true;
  t.doc.fire('visibilitychange'); // visible again, still loading
  await tick();
  t.media.fire('playing');
  await tick();
  assert.equal(t.lock.requests, 2);
});

test('rowView: labels with a text-style play glyph, language-named text and aria, error text only in error', () => {
  const speed = 'Chinese speed';
  assert.deepEqual(rowView('idle'), { text: '▶︎ Listen in Chinese', aria: 'Listen to the Chinese', error: '', speed });
  assert.deepEqual(rowView('loading'), { text: 'Loading…', aria: 'Loading the Chinese…', error: '', speed });
  assert.deepEqual(rowView('playing'), { text: '❚❚ Pause', aria: 'Pause the Chinese reading', error: '', speed });
  assert.deepEqual(rowView('paused'), { text: '▶︎ Resume', aria: 'Resume the Chinese reading', error: '', speed });
  assert.deepEqual(rowView('error'), { text: '▶︎ Listen in Chinese', aria: 'Listen to the Chinese', error: 'Chinese audio did not load. Check the connection and try again.', speed });
  assert.deepEqual(rowView('idle', 'zh'), rowView('idle'));
});

test('rowView en: the text, aria, error line, and speed group name the English', () => {
  assert.deepEqual(rowView('idle', 'en'), { text: '▶︎ Listen in English', aria: 'Listen to the English', error: '', speed: 'English speed' });
  assert.equal(rowView('playing', 'en').aria, 'Pause the English reading');
  assert.equal(rowView('paused', 'en').aria, 'Resume the English reading');
  assert.equal(rowView('error', 'en').aria, 'Listen to the English');
  assert.equal(rowView('error', 'en').text, '▶︎ Listen in English');
  assert.equal(rowView('error', 'en').error, 'English audio did not load. Check the connection and try again.');
  assert.equal(rowView('playing', 'en').text, '❚❚ Pause');
  assert.equal(rowView('paused', 'en').text, '▶︎ Resume');
  assert.deepEqual(rowView('loading', 'en'), { text: 'Loading…', aria: 'Loading the English…', error: '', speed: 'English speed' });
});

test('wake lock: requested on playing, released on pause, asked again when visible', async () => {
  const t = setup();
  t.player.toggle();
  t.media.fire('playing');
  await tick();
  assert.equal(t.lock.requests, 1);
  t.player.toggle();
  assert.equal(t.lock.releases, 1);
  t.player.toggle();
  t.media.fire('playing');
  await tick();
  assert.equal(t.lock.requests, 2);
  t.doc.fire('visibilitychange');
  await tick();
  assert.equal(t.lock.requests, 2, 'a held lock is not asked for again');
});

test('hashchange stops: pause, src removed, load, release, no listeners left', async () => {
  const t = setup();
  t.player.toggle();
  t.media.fire('playing');
  await tick();
  t.at(1); t.step();
  t.events.fire('hashchange');
  assert.equal(t.media.paused, true);
  assert.equal(t.media.calls.removeSrc, 1);
  assert.equal(t.media.calls.load, 1);
  assert.equal(t.lock.releases, 1);
  assert.equal(t.events.count, 0);
  assert.equal(t.doc.count, 0);
  assert.equal(t.media.count, 0);
  assert.equal(t.frames.length, 0);
  assert.deepEqual(classes(t.cells), ['-', '-', '-']);
});

test('pagehide stops too', () => {
  const t = setup();
  t.player.toggle();
  t.events.fire('pagehide');
  assert.equal(t.media.calls.load, 1);
  assert.equal(t.events.count, 0);
});

test('ended clears the highlight and resets to idle', () => {
  const t = setup();
  t.player.toggle();
  t.media.fire('playing');
  t.at(1); t.step();
  t.media.paused = true;
  t.media.fire('pause');
  t.media.fire('ended');
  assert.deepEqual(classes(t.cells), ['-', '-', '-']);
  assert.equal(t.player.state, 'idle');
  assert.equal(t.log.states.at(-1), 'idle');
});

test('error state', () => {
  const t = setup();
  t.player.toggle();
  t.media.fire('error');
  assert.equal(t.player.state, 'error');
});

test('speed comes from storage and setRate keeps it, one key per language', () => {
  const t = setup({ store: { 'test.listen.rate.zh': '1.2' } });
  assert.equal(t.media.playbackRate, 1.2);
  assert.equal(t.media.preservesPitch, true);
  t.player.setRate(0.8);
  assert.equal(t.media.playbackRate, 0.8);
  assert.equal(t.media.defaultPlaybackRate, 0.8);
  assert.equal(t.store.get('test.listen.rate.zh'), '0.8');
  assert.equal(t.store.has('test.listen.rate.en'), false);
  assert.equal(setup({ store: { 'test.listen.rate.zh': 'junk' } }).media.playbackRate, 1);
});

test('speed: each language has its own key', () => {
  const en = setup({ kind: 'en', store: { 'test.listen.rate.zh': '1.2' } });
  assert.equal(en.media.playbackRate, 1); // the Chinese speed is not the English one
  en.player.setRate(0.8);
  assert.equal(en.store.get('test.listen.rate.en'), '0.8');
  assert.equal(en.store.get('test.listen.rate.zh'), '1.2'); // unchanged
  assert.equal(setup({ kind: 'en', store: { 'test.listen.rate.en': '0.8' } }).media.playbackRate, 0.8);
});

test('the speed key carries the app id', () => {
  configureListen({ app: 'other' });
  try {
    const t = setup({ store: { 'test.listen.rate.zh': '1.2' } });
    assert.equal(t.media.playbackRate, 1); // another app's key is not read
    t.player.setRate(0.8);
    assert.deepEqual([...t.store.keys()].sort(), ['other.listen.rate.zh', 'test.listen.rate.zh']);
  } finally { configureListen({ app: 'test' }); }
});

const view = { barBottom: 60, viewTop: 0, viewBottom: 800, margin: 40 };

test('pageFollowDelta: a line inside [barBottom + margin, viewBottom - margin] needs no scroll', () => {
  assert.equal(pageFollowDelta({ ...view, top: 300, bottom: 330 }), 0);
  assert.equal(pageFollowDelta({ ...view, top: 100, bottom: 760 }), 0); // exactly at both limits
});

test('pageFollowDelta: a line above the limit scrolls up to barBottom + margin', () => {
  assert.equal(pageFollowDelta({ ...view, top: -200, bottom: -170 }), -300);
});

test('pageFollowDelta: a line below the limit scrolls down to viewBottom - margin', () => {
  assert.equal(pageFollowDelta({ ...view, top: 900, bottom: 930 }), 170);
});

test('pageFollowDelta: a line under the sticky bar counts as above', () => {
  // visible in the viewport (top 20 > viewTop 0), but the bar covers it
  assert.equal(pageFollowDelta({ ...view, top: 20, bottom: 50 }), -80);
});

test('pageFollowDelta: a pinch-zoomed visual viewport below the bar uses its own top', () => {
  assert.equal(pageFollowDelta({ ...view, viewTop: 200, top: 210, bottom: 240 }), -30);
});

test('pageFollowDelta: a line taller than the space keeps its top in view', () => {
  assert.equal(pageFollowDelta({ ...view, top: 500, bottom: 1400 }), 400);
});

test('pageFollowStep: scrolls only when the spoken line changes', () => {
  const base = { held: false, visible: true, gesture: false };
  assert.deepEqual(pageFollowStep({ ...base, line: 0, last: -1 }), { scroll: true, held: false, last: 0 });
  assert.deepEqual(pageFollowStep({ ...base, line: 0, last: 0 }), { scroll: false, held: false, last: 0 }); // the next word, same line
  assert.deepEqual(pageFollowStep({ ...base, line: 1, last: 0 }), { scroll: true, held: false, last: 1 });
});

test('pageFollowStep: after a manual scroll, off until the spoken line is on screen again', () => {
  const held = { held: true, gesture: false, last: 2 };
  // Off screen: no scroll, however long ago the scroll was (no 4 s pull back), also on a new line.
  assert.deepEqual(pageFollowStep({ ...held, line: 2, visible: false }), { scroll: false, held: true, last: 2 });
  assert.deepEqual(pageFollowStep({ ...held, line: 3, visible: false }), { scroll: false, held: true, last: 2 });
  // On screen again: the follow is back, and this line needs no scroll; the next line scrolls.
  const back = pageFollowStep({ ...held, line: 3, visible: true });
  assert.deepEqual(back, { scroll: false, held: false, last: 3 });
  assert.deepEqual(pageFollowStep({ ...back, line: 4, visible: true, gesture: false }), { scroll: true, held: false, last: 4 });
});

test('pageFollowStep: never during a gesture', () => {
  assert.deepEqual(pageFollowStep({ line: 1, last: 0, held: false, visible: true, gesture: true }), { scroll: false, held: false, last: 0 });
  assert.deepEqual(pageFollowStep({ line: 1, last: 0, held: true, visible: true, gesture: true }), { scroll: false, held: true, last: 0 });
});

test('lineOnScreen: some part of the line is between the bar (or the view top) and the view bottom', () => {
  const v = { barBottom: 60, viewTop: 0, viewBottom: 800 };
  assert.equal(lineOnScreen({ ...v, top: 300, bottom: 330 }), true);
  assert.equal(lineOnScreen({ ...v, top: 40, bottom: 70 }), true); // partly under the bar
  assert.equal(lineOnScreen({ ...v, top: 20, bottom: 60 }), false); // all under the bar
  assert.equal(lineOnScreen({ ...v, top: 800, bottom: 830 }), false); // below the view
  assert.equal(lineOnScreen({ ...v, top: -200, bottom: -170 }), false);
  assert.equal(lineOnScreen({ ...v, viewTop: 200, top: 150, bottom: 190 }), false); // above a pinch-zoomed view
});

test('gestureLive: down and younger than 10 s', () => {
  assert.equal(gestureLive(19900, true, 10000), true);
  assert.equal(gestureLive(20000, true, 10000), false);
  assert.equal(gestureLive(10500, false, 10000), false);
});

const listenEvent = (id) => new CustomEvent('app:listen', { detail: id });

test("another row's app:listen pauses a playing player", () => {
  const t = setup();
  t.player.toggle();
  t.media.fire('playing');
  t.events.dispatchEvent(listenEvent('row-b'));
  assert.equal(t.media.paused, true);
  assert.equal(t.player.state, 'paused');
});

test("another row's app:listen pauses a loading player", () => {
  const t = setup();
  t.player.toggle();
  assert.equal(t.player.state, 'loading');
  t.events.dispatchEvent(listenEvent('row-b'));
  assert.equal(t.media.calls.pause, 1);
  assert.equal(t.player.state, 'paused');
});

test('its own app:listen does not pause it', () => {
  const t = setup();
  t.player.toggle();
  assert.deepEqual(t.log.listen, ['row-a'], 'start dispatches app:listen with its id');
  t.media.fire('playing');
  t.events.dispatchEvent(listenEvent('row-a'));
  assert.equal(t.player.state, 'playing');
  assert.equal(t.media.calls.pause, 0);
});

test('app:listen from another row leaves an idle or paused player alone', () => {
  const t = setup();
  t.events.dispatchEvent(listenEvent('row-b'));
  assert.equal(t.media.calls.pause, 0);
  assert.equal(t.player.state, 'idle');
});

test("another row's start clears the lit cell of a playing row, and no later frame lights it again", () => {
  const t = setup();
  t.player.toggle();
  t.media.fire('playing');
  t.at(1); t.step();
  assert.deepEqual(classes(t.cells), ['done', 'now', '-']);
  // A browser fires 'pause' later, not inside pause(): a frame may run before it.
  t.media.pause = function () { this.calls.pause++; this.paused = true; };
  t.events.dispatchEvent(listenEvent('row-b'));
  assert.deepEqual(classes(t.cells), ['-', '-', '-']);
  assert.deepEqual(current(t.cells), ['-', '-', '-']);
  t.step(); t.step();
  assert.deepEqual(classes(t.cells), ['-', '-', '-'], 'the loop stopped with the clear');
});

test("another row's start clears the lit cell of a paused row and leaves it paused", () => {
  const t = setup();
  t.player.toggle();
  t.media.fire('playing');
  t.at(2); t.step();
  t.player.toggle(); // pause
  assert.deepEqual(classes(t.cells), ['done', 'done', 'now'], 'a pause alone keeps the lit cell');
  const pauses = t.media.calls.pause;
  t.events.dispatchEvent(listenEvent('row-b'));
  assert.deepEqual(classes(t.cells), ['-', '-', '-']);
  assert.equal(t.media.calls.pause, pauses, 'a paused row is not paused again');
  assert.equal(t.player.state, 'paused');
  t.player.toggle(); // resume: the lit cell comes back where the audio is
  t.media.fire('playing');
  t.step();
  assert.deepEqual(classes(t.cells), ['done', 'done', 'now']);
});

test('app:sound (a character reading) pauses but keeps the lit cell', () => {
  const t = setup();
  t.player.toggle();
  t.media.fire('playing');
  t.at(1); t.step();
  t.events.fire('app:sound');
  assert.deepEqual(classes(t.cells), ['done', 'now', '-']);
});

test('resume and retry dispatch app:listen before play', () => {
  const t = setup();
  const playsAtListen = [];
  EventTarget.prototype.addEventListener.call(t.events, 'app:listen', () => playsAtListen.push(t.media.calls.play));
  t.player.toggle();
  t.media.fire('playing');
  t.player.toggle(); // pause
  t.player.toggle(); // resume
  assert.deepEqual(t.log.listen, ['row-a', 'row-a']);
  t.media.fire('error');
  t.player.toggle(); // retry
  assert.deepEqual(t.log.listen, ['row-a', 'row-a', 'row-a']);
  assert.deepEqual(playsAtListen, [0, 1, 2], 'each dispatch comes before its media.play()');
  assert.equal(t.log.stopSay, 3, 'stopSay still runs on every start');
});

test("kind 'en' tracks en N once", () => {
  const t = setup({ kind: 'en' });
  t.player.toggle();
  t.media.fire('playing');
  t.player.toggle();
  t.player.toggle();
  assert.deepEqual(t.log.track, [['listen', 'en 7']]);
});

test('indexNow gets lead (0 by default)', () => {
  const a = setup();
  a.player.toggle(); a.media.fire('playing'); a.step();
  assert.deepEqual(a.log.leads, [0]);
  const b = setup({ lead: 0.15 });
  b.player.toggle(); b.media.fire('playing'); b.step();
  assert.deepEqual(b.log.leads, [0.15]);
});

// A span fake with a real class set and attributes, for wordCell.
const span = () => {
  const set = new Set();
  const attrs = new Map();
  return {
    set, attrs,
    classList: {
      add: (...cs) => cs.forEach((c) => set.add(c)),
      remove: (...cs) => cs.forEach((c) => set.delete(c)),
      toggle: (c, on) => (on ? set.add(c) : set.delete(c)),
    },
    setAttribute: (k, v) => attrs.set(k, String(v)),
    removeAttribute: (k) => attrs.delete(k),
    getBoundingClientRect: () => ({ left: 0, right: 0 }),
  };
};

function wordSetup() {
  const spans = [[span(), span()], [span()]]; // word 0 is split over two spans
  return { spans, t: setup({ kind: 'en', cells: spans.map(wordCell) }) };
}
const spanClasses = (spans) => spans.flat().map((s) => [...s.set].sort().join(' ') || '-');

test('wordCell cells: both spans of a split word light, and ended clears both', () => {
  const { spans, t } = wordSetup();
  t.player.toggle();
  t.media.fire('playing');
  t.at(0); t.step();
  assert.deepEqual(spanClasses(spans), ['now', 'now', '-']);
  assert.equal(spans[0][0].attrs.get('aria-current'), 'true');
  t.at(1); t.step();
  assert.deepEqual(spanClasses(spans), ['done', 'done', 'now']);
  t.media.fire('ended');
  assert.deepEqual(spanClasses(spans), ['-', '-', '-']);
  assert.equal(spans.flat().some((s) => s.attrs.has('aria-current')), false);
});

test('wordCell cells: stop() clears both spans', () => {
  const { spans, t } = wordSetup();
  t.player.toggle();
  t.media.fire('playing');
  t.at(0); t.step();
  assert.deepEqual(spanClasses(spans), ['now', 'now', '-']);
  t.player.stop();
  assert.deepEqual(spanClasses(spans), ['-', '-', '-']);
  assert.equal(spans.flat().some((s) => s.attrs.has('aria-current')), false);
});

test('stop() removes the app:listen listener too', () => {
  const t = setup();
  const before = t.events.count;
  t.player.stop();
  assert.equal(t.events.count, before - 4, 'app:sound, app:listen, hashchange, pagehide');
});

test('the in-page event name is fixed', () => {
  assert.equal(LISTEN_EVENT, 'app:listen');
});

test('configureListen names the languages of the rows', () => {
  configureListen({ app: 'test', languages: { zh: 'Chinese', grc: 'Greek' } });
  try {
    assert.equal(rowView('idle', 'grc').text, '▶︎ Listen in Greek');
    assert.equal(rowView('error', 'grc').error, 'Greek audio did not load. Check the connection and try again.');
  } finally { configureListen({ app: 'test' }); }
  assert.equal(rowView('idle', 'en').text, '▶︎ Listen in English'); // the default names come back
});

test('seqHash: 8 hex digits, the same for the same list, different for any change', () => {
  const a = seqHash(['潛', '龍', '勿', '用']);
  assert.match(a, /^[0-9a-f]{8}$/);
  assert.equal(seqHash(['潛', '龍', '勿', '用']), a);
  for (const b of [['潛', '龍', '用', '勿'], ['潛', '龍', '勿'], ['見', '龍', '勿', '用'], []]) assert.notEqual(seqHash(b), a, b.join(''));
  assert.notEqual(seqHash(['ab', 'c']), seqHash(['a', 'bc']), 'the items stay apart');
  assert.notEqual(seqHash(['Dragon']), seqHash(['dragon']), 'case counts');
});

test('recordingFits: light when the page holds what was recorded; play unlit when only the hash differs', () => {
  const page = ['a', 'b', 'c'];
  const rec = { n: 3, t: [0, 1, 2], seq: seqHash(page) };
  assert.equal(recordingFits(rec, page, page), 'lit');
  // The same count, other characters: the recording is of another text. Play it, light nothing.
  assert.equal(recordingFits({ ...rec, seq: seqHash(['a', 'b', 'x']) }, page, page), 'unlit');
  assert.equal(recordingFits({ ...rec, seq: undefined }, page, page), 'unlit', 'a recording with no hash cannot be checked');
  // The page differs from its text, or the counts differ: no row (as before).
  assert.equal(recordingFits(rec, ['a', 'b', 'x'], page), null);
  assert.equal(recordingFits({ ...rec, n: 2, t: [0, 1] }, page, page), null);
  assert.equal(recordingFits({ ...rec, t: [0, 1] }, page, page), null);
});

test('sameSequence: equal lists only', () => {
  assert.equal(sameSequence(['a', 'b'], ['a', 'b']), true);
  assert.equal(sameSequence(['a', 'b'], ['a', 'c']), false);
  assert.equal(sameSequence(['a'], ['a', 'b']), false);
  assert.equal(sameSequence([], []), true);
});

// ---- followPage: the page follow, with the window, the scroll, and the viewport injected ----

// An element at a fixed place on the screen.
const at = (top, bottom) => ({ getBoundingClientRect: () => ({ top, bottom }) });

// Three lines: one in view, two below it. Cells 0-1 are on line 0, 2-3 on line 1, 4 on line 2.
// The view: bar bottom 60, viewport 0..800, margin 40, so a line is inside when it lies in 100..760.
function followSetup({ rowTop = 2000, reduced = false, lines = [[100, 130], [900, 930], [1000, 1030]] } = {}) {
  const events = new Target();
  const scrolls = [];
  let clock = 0;
  const f = followPage({
    lineEls: lines.map(([a, b]) => at(a, b)), lineOf: [0, 0, 1, 1, 2], row: () => at(rowTop, rowTop + 40),
    events, scrollBy: (o) => scrolls.push(o), viewport: () => ({ top: 0, bottom: 800 }), barBottom: () => 60, margin: () => 40,
    reducedMotion: () => reduced, now: () => clock,
  });
  const key = (k, onButton = false) => {
    const e = new Event('keydown');
    e.key = k;
    events.closest = onButton ? () => ({}) : undefined; // the event's target is the fake window
    events.dispatchEvent(e);
  };
  return { f, events, scrolls, key, setClock: (v) => { clock = v; } };
}

test('followPage scrolls when the spoken line changes, and only then', () => {
  const t = followSetup();
  t.f.follow(0); // line 0 is in view: nothing to scroll
  t.f.follow(1);
  t.f.follow(2); // line 1 is below the view
  t.f.follow(3); // the same line again
  assert.deepEqual(t.scrolls, [{ top: 170, behavior: 'smooth' }]);
});

test('followPage: a manual scroll holds the follow; a press of the button brings it back', () => {
  const t = followSetup();
  t.f.follow(0);
  t.events.fire('touchstart');
  t.events.fire('scroll');
  t.events.fire('touchend');
  t.f.follow(2); // line 1 is off screen and the reader scrolled away: hold
  assert.deepEqual(t.scrolls, []);
  t.f.press();
  t.f.follow(3); // the next word, same line: the follow is back and scrolls to it
  assert.deepEqual(t.scrolls, [{ top: 170, behavior: 'smooth' }]);
});

test('followPage: a wheel turn or a scroll key holds the follow at once; Enter or Space on a button does not', () => {
  for (const hold of [(t) => t.events.fire('wheel'), (t) => t.key('ArrowDown'), (t) => t.key(' ')]) {
    const t = followSetup();
    t.f.follow(0);
    hold(t);
    t.f.follow(2);
    assert.deepEqual(t.scrolls, []);
  }
  const t = followSetup();
  t.f.follow(0);
  t.key('Enter', true);
  t.key(' ', true);
  t.f.follow(2);
  assert.equal(t.scrolls.length, 1);
});

test('followPage: a tap (a gesture with no scroll) and a scroll outside a gesture do not hold it', () => {
  const t = followSetup();
  t.f.follow(0);
  t.events.fire('pointerdown');
  t.events.fire('pointerup');
  t.events.fire('scroll'); // the follow's own smooth scroll, after the tap
  t.f.follow(2);
  assert.equal(t.scrolls.length, 1);
});

test('followPage: no scroll during a gesture; a gesture whose end was lost expires after 10 s', () => {
  const t = followSetup();
  t.f.follow(0);
  t.events.fire('touchstart'); // no touchend ever comes
  t.setClock(5000);
  t.f.follow(2);
  assert.deepEqual(t.scrolls, []);
  t.setClock(10000);
  t.f.follow(3);
  assert.equal(t.scrolls.length, 1);
});

test('followPage: the stuck row hides what is under it', () => {
  const t = followSetup({ rowTop: 500, lines: [[100, 130], [480, 510]] });
  t.f.follow(0);
  t.f.follow(2); // line 1 is above the viewport bottom but under the row (its top is 500)
  assert.deepEqual(t.scrolls, [{ top: 50, behavior: 'smooth' }]);
});

test('followPage: under reduced motion the scroll is not animated', () => {
  const t = followSetup({ reduced: true });
  t.f.follow(0);
  t.f.follow(2);
  assert.deepEqual(t.scrolls, [{ top: 170, behavior: 'auto' }]);
});

test('followPage removes every listener it added on hashchange', () => {
  const t = followSetup();
  assert.ok(t.events.count > 0);
  t.events.fire('hashchange');
  assert.equal(t.events.count, 0);
});
