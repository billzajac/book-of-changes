// Writers of unsaved drafts (the pack's journal boxes). (Core.) Every write goes through one gate (the syncer's
// guardWrite), so it waits while "Remove it from this browser" runs in some tab. No writer drops typed text.

const open = new Set();
let gate = (write) => write();
let generation = () => null;

/**
 * Every draft write goes through fn(write). gen() is the wipe generation now (the syncer's WIPED value). The
 * pack passes syncer.guardWrite and syncer.generation.
 */
export function gateDrafts(fn, gen = () => null) { gate = fn; generation = gen; }

/**
 * A draft writer for one open editor. io.load() reads the stored draft ('' when none); io.save(text) writes it
 * ('' removes it) and returns false when storage refused it; io.text() is the editor's text now. The last
 * writer wins. Two rules only: (1) a writer from before the latest wipe writes nothing until the reader types
 * again (schedule()) after it; (2) saved(text) clears the draft only while it still holds that text. A write
 * that waits at the gate is queued once, and it reads the text when it runs.
 * schedule(): the reader typed: write after `delay` ms (at once when 0). flush(): write now. release(): the
 * editor closed; a write still waiting (timer or gate) runs first (rule 1 still applies), then the writer ends.
 * io.el: the editor's text box. The router ends the writer once the box has left the page (releaseGone); without
 * it, the pack calls release().
 * @param {{ load: () => string, save: (text: string) => (boolean | void), text: () => string, el?: Element }} io
 * @param {{ delay?: number }} [o]
 */
export function draftWriter({ load, save, text, el }, { delay = 0 } = {}) {
  let last = load();
  let gen = generation();
  let timer = null;
  let live = true;
  let queued = false;
  let ending = false;
  const stop = () => { clearTimeout(timer); timer = null; };
  const end = () => { live = false; stop(); open.delete(w); };
  // A failed write (storage full) does not move `last`: the same text tries again at the next write.
  const write = (value) => { if (generation() !== gen || value === last) return; if (save(value) !== false) last = value; };
  const put = () => {
    if (!live || queued) return;
    queued = true;
    let ran = false;
    const done = () => { queued = false; if (ending) end(); };
    const p = gate(() => { ran = true; if (live) write(text()); done(); });
    // The gate may refuse a write that waited (another account signed in meanwhile): it never runs, and the next may.
    p?.then?.(() => { if (!ran) done(); }, () => { if (!ran) done(); });
  };
  const w = {
    gone: () => Boolean(el) && !el.isConnected,
    schedule() {
      if (!live) return;
      gen = generation(); // typed now: after any wipe this tab knows of
      if (!delay) { put(); return; }
      stop();
      timer = setTimeout(() => { timer = null; put(); }, delay);
    },
    flush() { stop(); put(); },
    // Also after release: a save that waited may end after the reader left the page.
    saved(t) { gate(() => { if (load() === t) { save(''); last = ''; } }); },
    release() {
      if (!live || ending) return;
      ending = true;
      if (timer) { stop(); put(); }
      if (!queued) end();
    },
    /** A wipe removed every draft: true when this editor holds text. It writes again when the reader types (rule 1). */
    afterWipe() {
      last = '';
      return Boolean(text().trim());
    },
  };
  open.add(w);
  return w;
}

/**
 * After a wipe (in this tab or another): an editor keeps its text, and writes again when the reader types. Also an
 * empty one: its page may stay for a moment while the router builds the next. True when an editor holds text.
 */
export function afterWipeDrafts() {
  let kept = false;
  for (const w of [...open]) if (w.afterWipe()) kept = true;
  return kept;
}

/**
 * The router showed a page: end the writers whose text box is no longer in the document. Not at hashchange: the
 * old page stays, and takes typing, until the new one has loaded.
 */
export function releaseGone() { for (const w of [...open]) if (w.gone()) w.release(); }

/** How many writers are open (for tests). */
export const openDrafts = () => open.size;
