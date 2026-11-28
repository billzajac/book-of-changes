// Listen: play a unit's recording and light each character or word as it is spoken. (Core.)
// createPlayer() holds the logic and touches no DOM, so tests can drive it with fakes. listenRow() builds
// the button and the speed buttons and wires the player to the browser. followPage() keeps the spoken line
// on the screen. The pack calls configureListen({ app }) first, and checks with sameSequence() that the
// page shows what was recorded before it shows a row.
import { h, fill } from './ui.js';
import { stopSay, SOUND_EVENT } from './audio.js';
import { sheetOpen } from './sheet.js';
import { track } from './track.js';
import { seqHash } from './markup.js';

/** Sent on window when a row starts (detail: the row's id), so every other row pauses. */
export const LISTEN_EVENT = 'app:listen';

/** Seconds added to currentTime before the lookup. Tune on the phone (speaker, Bluetooth). */
export const LEAD = 0;

let APP = null;
let LANGUAGE = { zh: 'Chinese', en: 'English' };

/**
 * app: the pack's id; each language keeps its own speed under `${app}.listen.rate.<kind>`.
 * languages: the name of each kind ('zh', 'en', ...) for the button, its labels, and the error line.
 */
export function configureListen({ app, languages = { zh: 'Chinese', en: 'English' } }) {
  APP = app;
  LANGUAGE = languages;
}

// One speed per language. Before configureListen() the speed is not kept.
const rateKey = (kind) => (APP ? `${APP}.listen.rate.${kind}` : null);
const RATES = [[0.8, '0.8×'], [1, '1×'], [1.2, '1.2×']];
const LABEL = {
  idle: (l) => 'Listen in ' + l, loading: () => 'Loading…', playing: () => 'Pause', paused: () => 'Resume', error: (l) => 'Listen in ' + l,
};
// U+FE0E asks for the text form of ▶, so Android does not draw an emoji.
const PLAY = '\u25B6\uFE0E ';
const GLYPH = { idle: PLAY, loading: '', playing: '❚❚ ', paused: PLAY, error: PLAY };
const ERROR_TEXT = (l) => l + ' audio did not load. Check the connection and try again.';
const ARIA = {
  idle: (l) => 'Listen to the ' + l, loading: (l) => 'Loading the ' + l + '…', playing: (l) => 'Pause the ' + l + ' reading',
  paused: (l) => 'Resume the ' + l + ' reading', error: (l) => 'Listen to the ' + l,
};

/**
 * What the row shows in a state: button text, button aria-label, the error line (empty
 * unless error), and the speed group's aria-label. All name the language of kind ('zh', 'en', ...).
 */
export function rowView(s, kind = 'zh') {
  const l = LANGUAGE[kind] ?? kind;
  return { text: GLYPH[s] + LABEL[s](l), aria: ARIA[s](l), error: s === 'error' ? ERROR_TEXT(l) : '', speed: l + ' speed' };
}

/** The last i with times[i] <= now, or -1. times is sorted. */
export function indexAt(times, now) {
  let lo = 0, hi = times.length - 1, found = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (times[mid] <= now) { found = mid; lo = mid + 1; } else hi = mid - 1;
  }
  return found;
}

/**
 * Pixels to scroll the window so a line stays in view: at least margin px below the
 * sticky bar (or the visual viewport top, whichever is lower) and above the view bottom.
 * 0 when the line is inside. A line taller than the space keeps its top in view.
 */
export function pageFollowDelta({ top, bottom, barBottom, viewTop, viewBottom, margin }) {
  const upper = Math.max(barBottom, viewTop) + margin;
  const lower = viewBottom - margin;
  if (top < upper) return top - upper;
  if (bottom > lower) return Math.min(bottom - lower, top - upper);
  return 0;
}

/**
 * The page follow, once per spoken cell. line: the cell's line index; last: the line
 * the follow last took; held: true after a manual scroll; visible: the line is on screen
 * (lineOnScreen); gesture: a touch or pointer is down. Scroll only when the line changes.
 * A manual scroll holds the follow until the spoken line is on screen again (or the reader
 * presses the row's button, which the caller handles); there is no timed pull back.
 * Returns the next { scroll, held, last }.
 */
export function pageFollowStep({ line, last, held, visible, gesture }) {
  if (gesture) return { scroll: false, held, last };
  if (held) return visible ? { scroll: false, held: false, last: line } : { scroll: false, held: true, last };
  return line === last ? { scroll: false, held: false, last } : { scroll: true, held: false, last: line };
}

/** True when some part of the line is below the sticky bar (or the view top, whichever is lower) and above the view bottom. */
export function lineOnScreen({ top, bottom, barBottom, viewTop, viewBottom }) {
  return bottom > Math.max(barBottom, viewTop) && top < viewBottom;
}

/** A gesture older than this counts as ended (ms): a lost end event must not stop the follow for good. */
const GESTURE_STALE = 10000;

/** True while a gesture is down and younger than 10 s (gestureStart: when it began). */
export function gestureLive(now, gestureActive, gestureStart) {
  return gestureActive && now - gestureStart < GESTURE_STALE;
}

function savedRate(storage, kind) {
  const key = rateKey(kind);
  try {
    const r = key ? storage?.getItem(key) : null;
    return r != null && RATES.some(([x]) => x === Number(r)) ? Number(r) : 1;
  } catch { return 1; }
}

/**
 * The playback controller. deps: { raf, cancelRaf, isSheetOpen, events, doc, wakeLock, stopSay, track, storage }.
 * events gets SOUND_EVENT, LISTEN_EVENT, hashchange, pagehide; doc gets visibilitychange.
 * kind ('zh', 'en', ...) names the track detail; id names this row in LISTEN_EVENT, so one row plays at a time.
 * indexNow(lead) returns the cell index; lead is the seconds to add to currentTime.
 */
export function createPlayer({
  media, n, indexNow, cells, deps, kind = 'zh', id, lead = 0, onIndex = () => {}, onState = () => {},
}) {
  let state = 'idle';
  let tracked = false;
  let stopped = false;
  let frame = null;
  let last = -1;
  let rate = savedRate(deps.storage, kind);
  let lock = null, lockPending = false, lockWanted = false;
  const added = [];

  const on = (target, type, fn) => { target.addEventListener(type, fn); added.push([target, type, fn]); };
  const set = (s) => { if (s !== state) { state = s; onState(s); } };

  function applyRate() {
    media.defaultPlaybackRate = rate; // load() resets playbackRate to this
    media.playbackRate = rate;
    media.preservesPitch = true;
  }

  function mark(i) {
    if (i === last) return;
    last = i;
    cells.forEach((c, j) => {
      c.classList.toggle('now', j === i);
      c.classList.toggle('done', j < i);
      if (j === i) c.setAttribute('aria-current', 'true'); else c.removeAttribute('aria-current');
    });
    if (i >= 0 && i < cells.length) onIndex(i); // past the end: all done, no current cell
  }
  function clearMarks() {
    last = -1;
    for (const c of cells) { c.classList.remove('now', 'done'); c.removeAttribute('aria-current'); }
  }

  function loop() {
    frame = null;
    if (deps.isSheetOpen()) { media.pause(); return; } // a note opened: pause, never resume by itself
    mark(indexNow(lead));
    frame = deps.raf(loop);
  }
  function startLoop() { if (frame == null) frame = deps.raf(loop); }
  function stopLoop() { if (frame != null) deps.cancelRaf(frame); frame = null; }

  function holdLock() {
    lockWanted = true;
    if (lock?.released) lock = null; // the browser drops the lock when the page hides
    if (!deps.wakeLock || lock || lockPending) return;
    lockPending = true;
    Promise.resolve().then(() => deps.wakeLock.request('screen')).then((l) => {
      lockPending = false;
      if (lockWanted && !stopped) lock = l; else l?.release?.()?.catch?.(() => {});
    }, () => { lockPending = false; }); // no lock: play anyway
  }
  function dropLock() {
    lockWanted = false;
    const l = lock;
    lock = null;
    try { l?.release?.()?.catch?.(() => {}); } catch { /* already released */ }
  }

  function play() {
    deps.events.dispatchEvent(new CustomEvent(LISTEN_EVENT, { detail: id })); // other rows pause
    Promise.resolve(media.play()).catch((e) => { if (e?.name !== 'AbortError' && !stopped) set('error'); });
  }

  on(media, 'play', () => { if (state !== 'playing') set('loading'); });
  on(media, 'waiting', () => set('loading'));
  on(media, 'playing', () => { set('playing'); holdLock(); startLoop(); });
  on(media, 'pause', () => { set('paused'); dropLock(); stopLoop(); });
  on(media, 'ended', () => { stopLoop(); dropLock(); clearMarks(); set('idle'); });
  on(media, 'error', () => { stopLoop(); dropLock(); set('error'); });
  const pauseIfActive = () => { if (state === 'playing' || state === 'loading') media.pause(); };
  on(deps.events, SOUND_EVENT, pauseIfActive);
  // Another row started: pause and clear the lit cell, so only one cell is lit on the page. Stop the loop
  // now: the browser fires 'pause' later, and a frame before it would light the cell again. Resume relights it.
  on(deps.events, LISTEN_EVENT, (e) => { if (e.detail !== id) { pauseIfActive(); stopLoop(); clearMarks(); } });
  on(deps.events, 'hashchange', stop);
  on(deps.events, 'pagehide', stop);
  on(deps.doc, 'visibilitychange', () => {
    if (deps.doc.visibilityState !== 'visible' || state !== 'playing') return;
    holdLock();
  });
  applyRate();

  function toggle() {
    if (stopped) return;
    if (state === 'playing' || state === 'loading') { media.pause(); return; }
    deps.stopSay(); // every start: from idle, on resume, and on retry
    if (state === 'idle' && !tracked) { tracked = true; deps.track('listen', kind + ' ' + n); }
    if (state === 'error') { media.load(); applyRate(); }
    set('loading');
    play();
  }

  function setRate(r) {
    rate = r;
    applyRate();
    const key = rateKey(kind);
    try { if (key) deps.storage?.setItem(key, String(r)); } catch { /* private mode */ }
  }

  function stop() {
    if (stopped) return;
    stopped = true;
    for (const [t, type, fn] of added.splice(0)) t.removeEventListener(type, fn);
    media.pause();
    media.removeAttribute('src');
    media.load();
    dropLock();
    stopLoop();
    clearMarks();
    set('idle');
  }

  return {
    toggle, setRate, stop,
    get state() { return state; },
    get rate() { return rate; },
    get stopped() { return stopped; },
  };
}

let rowCount = 0;

/**
 * While a row plays or is paused, it sticks to the bottom of the screen (class active), so
 * Pause stays in reach. Only the row that started last sticks: two stuck rows would cover each other.
 */
let stuckRow = null;
function stick(row, s) {
  if (s === 'loading' || s === 'playing') {
    if (stuckRow && stuckRow !== row) stuckRow.classList.remove('active');
    stuckRow = row;
  } else if (s !== 'paused' && stuckRow === row) stuckRow = null;
  row.classList.toggle('active', stuckRow === row);
}

/**
 * The Listen button and speed buttons, or null when the timings do not match the cells.
 * kind names the language ('zh', 'en', ...); cells may be wordCell objects (one per word).
 * onIndex(i) runs when cell i starts (pass followPage().follow); onPress runs on every press of the
 * button, before the player acts (pass followPage().press).
 */
export function listenRow({ kind = 'zh', n, file, times, end, cells, onIndex, onStart, onStop, onPress, lead = LEAD }) {
  if (!Array.isArray(times) || times.length !== cells.length) return null;
  const id = 'listen-' + ++rowCount;
  let player = null;
  let started = false;

  const btn = h('button', { type: 'button', class: 'btn listen-btn', onclick: press });
  const speeds = h('div', { class: 'filters', role: 'group', 'aria-label': rowView('idle', kind).speed });
  // Always present and empty unless there is an error: screen readers announce a text change.
  const err = h('p', { class: 'small listen-error', role: 'status' });
  speeds.hidden = true;

  function label(s) {
    const v = rowView(s, kind);
    btn.textContent = v.text;
    btn.setAttribute('aria-label', v.aria);
    err.textContent = v.error;
  }
  function drawSpeeds() {
    fill(speeds, h('span', { class: 'small listen-speed', 'aria-hidden': 'true', text: 'Speed' }), ...RATES.map(([r, text]) => h('button', {
      type: 'button', class: 'pill', 'aria-pressed': String(player?.rate === r), text,
      onclick: () => { player?.setRate(r); drawSpeeds(); },
    })));
  }
  function finish() {
    if (started) { started = false; onStop?.(); }
  }

  function press() {
    onPress?.();
    if (!player || player.stopped) {
      const media = new Audio();
      media.preload = 'none';
      media.src = file;
      player = createPlayer({
        media, n, cells, kind, id, lead,
        indexNow: (ahead) => {
          const t = media.currentTime + ahead;
          return Number.isFinite(end) && t >= end ? cells.length : indexAt(times, t);
        },
        deps: {
          raf: (fn) => requestAnimationFrame(fn),
          cancelRaf: (id) => cancelAnimationFrame(id),
          isSheetOpen: sheetOpen,
          events: window,
          doc: document,
          wakeLock: navigator.wakeLock ?? null,
          stopSay, track,
          storage: (() => { try { return localStorage; } catch { return null; } })(),
        },
        onIndex,
        onState: (s) => {
          label(s);
          stick(row, s);
          if (s === 'playing' && !started) { started = true; onStart?.(); }
          if (s === 'idle') {
            finish();
            if (player?.stopped) { player = null; speeds.hidden = true; } // a later press starts fresh
          }
        },
      });
      drawSpeeds();
      speeds.hidden = false;
    }
    player.toggle();
  }

  const row = h('div', { class: 'listen-row' }, btn, speeds, err);
  label('idle');
  return row;
}

/** True when a and b hold the same strings in the same order (the page's cells against what was recorded). */
/**
 * How a row may use a recording rec ({ n, t, seq }) on a page whose cells read `actual`, where `expected` is
 * what the text says the page shows. null: no row (the page and its text differ, or the counts differ from
 * the recording). 'unlit': play, light nothing (the same count, but seq, the hash of what was recorded, is
 * missing or differs: the recording is of another text, and its times would light the wrong cells). 'lit'.
 */
export function recordingFits(rec, expected, actual) {
  if (!sameSequence(expected, actual) || rec.n !== actual.length || rec.t?.length !== actual.length) return null;
  return rec.seq === seqHash(actual) ? 'lit' : 'unlit';
}

export function sameSequence(a, b) {
  return a.length === b.length && a.every((x, i) => x === b[i]);
}

/**
 * The page follow for one Listen row: keep the spoken line below the sticky bar and above the view
 * bottom. The row sticks to the screen bottom while it plays, so the lines under it are hidden: the view
 * bottom is the higher of the visual viewport bottom and the row's top. It scrolls only when the spoken
 * line changes. A manual scroll holds it until the spoken line is on screen again, or the reader presses the
 * row's button (press). A scroll counts as manual only during a touch or pointer gesture (a plain tap
 * scrolls nothing; momentum after the lift still counts); a wheel turn or a scroll key counts at once.
 * Touch and pointer are tracked apart. The window listeners go on hashchange.
 * lineEls: the line elements; lineOf[i]: the index in lineEls of cell i; row(): the row element.
 * The rest default to the browser (tests pass fakes): events (window), scrollBy, viewport() → { top, bottom }
 * of the visual viewport, barBottom() (the sticky top bar), margin() in px (2.5 rem), reducedMotion(), now().
 * Returns { follow(i), press() } for listenRow's onIndex and onPress.
 */
export function followPage({ lineEls, lineOf, row, events, scrollBy, viewport, barBottom, margin, reducedMotion, now = () => Date.now() }) {
  const win = events ?? globalThis;
  const scroll = scrollBy ?? ((o) => globalThis.scrollBy(o));
  const view = viewport ?? (() => {
    const vv = globalThis.visualViewport;
    return vv ? { top: vv.offsetTop, bottom: vv.offsetTop + vv.height } : { top: 0, bottom: globalThis.innerHeight };
  });
  const bar = barBottom ?? (() => globalThis.document?.querySelector('.bar')?.getBoundingClientRect().bottom ?? 0);
  const px = margin ?? (() => 2.5 * (parseFloat(getComputedStyle(document.documentElement).fontSize) || 16));
  const reduced = reducedMotion ?? (() => globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true);
  let pointerDown = false, touchDown = false, gestureStart = 0, scrolled = false;
  let step = { held: false, last: -1 };
  const gestureActive = () => gestureLive(now(), pointerDown || touchDown, gestureStart);
  const hold = () => { step = { ...step, held: true }; };
  const begin = () => { gestureStart = now(); scrolled = false; };
  const endGesture = () => { if (scrolled) hold(); scrolled = false; }; // momentum runs on after the lift
  const listeners = [
    ['pointerdown', () => { pointerDown = true; begin(); }],
    ['touchstart', () => { touchDown = true; begin(); }],
    ['pointerup', () => { if (pointerDown) { pointerDown = false; endGesture(); } }],
    ['pointercancel', () => { if (pointerDown) { pointerDown = false; endGesture(); } }],
    ['touchend', () => { if (touchDown) { touchDown = false; endGesture(); } }],
    ['touchcancel', () => { if (touchDown) { touchDown = false; endGesture(); } }],
    ['wheel', hold],
    // Enter or Space on a button presses it (Listen, a note); that is not a scroll.
    ['keydown', (e) => { if (!((e.key === ' ' || e.key === 'Enter') && e.target?.closest?.('button'))) hold(); }],
    ['scroll', () => { if (gestureActive()) { scrolled = true; hold(); } }],
  ];
  const off = () => {
    for (const [type, fn] of listeners) win.removeEventListener(type, fn, { passive: true });
    win.removeEventListener('hashchange', off);
  };
  for (const [type, fn] of listeners) win.addEventListener(type, fn, { passive: true });
  win.addEventListener('hashchange', off);

  function follow(i) {
    const line = lineEls[lineOf[i]].getBoundingClientRect();
    const v = view();
    const box = { top: line.top, bottom: line.bottom, barBottom: bar(), viewTop: v.top, viewBottom: Math.min(v.bottom, row().getBoundingClientRect().top) };
    const next = pageFollowStep({ line: lineOf[i], ...step, visible: lineOnScreen(box), gesture: gestureActive() });
    step = { held: next.held, last: next.last };
    if (!next.scroll) return;
    const d = pageFollowDelta({ ...box, margin: px() });
    if (d) scroll({ top: d, behavior: reduced() ? 'auto' : 'smooth' });
  }
  // A press of the button brings the follow back, and the next cell scrolls to its line.
  return { follow, press: () => { step = { held: false, last: -1 }; } };
}
