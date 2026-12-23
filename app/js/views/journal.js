// The journal: entries and casts, the Sync section, export, and merge-safe import.
import { h, fill, fmtDate, toast } from '../core/ui.js';
import { track } from '../core/track.js';
import { keptJournal } from '../core/sync-ui.js';
import { getText } from '../text/data.js';
import { castFigure, hexFigure } from '../text/figure.js';
import { journalStore } from '../text/pack.js';
import { state, syncer, syncUi } from '../app.js';
import { brushMark } from '../core/brush.js';
import { PAGE_BRUSH } from '../text/calligraphy.js';
import { picture } from './picture.js';
import { JOURNAL_ART } from '../text/art.js';
import { journalBrowser, journalVisit } from '../core/journal-browser.js';
import { toItems, hexUnits, KINDS } from '../text/journal-items.js';
import { journalMeaning } from './search-data.js';

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

/** @param {{ restore?: boolean }} o  restore: Back to this page brings back the search and the filters */
export async function journalView({ restore = false, live = () => true } = {}) {
  const visit = journalVisit(); // before the await: the reader may leave meanwhile
  const text = await getText();
  if (!live()) return null;
  const root = h('section', { class: 'journal' });
  const top = h('div', {});
  const below = h('div', {});
  const mark = brushMark(PAGE_BRUSH.journal); // kept across renders: it writes once
  const art = picture(JOURNAL_ART, { cls: 'journal-art' });
  // The browser is made once per view, between the two parts render() fills: its search box keeps focus and its
  // rows live on through every render. (Entry rows have no confirm box today: Remove has Undo. The busy rule is
  // there for one, as in the other apps.)
  const sent = new Set();
  const jb = journalBrowser({
    app: 'journal',
    noun: { one: 'entry', many: 'entries' },
    // Each button: the app's own figure of the hexagram (as on every other page) over its number.
    units: { one: 'hexagram', many: 'hexagrams', layout: 'grid', sortable: true, list: hexUnits(text),
      render: (u) => h('span', { class: 'jb-hex' }, hexFigure(u.id, { size: 24 }), h('span', { class: 'jb-hex-n', text: String(u.id) })) },
    kinds: KINDS,
    meaning: journalMeaning,
    busy: (li) => !!li.querySelector('.confirm'),
    empty: () => h('p', { class: 'muted', text: 'Nothing written yet. Each hexagram page has a journal box at the end.' }),
    // Each event and detail once per visit: a reader who taps through filters stays under the events limit.
    onEvent: (name, detail) => { const k = `${name}:${detail}`; if (!sent.has(k)) { sent.add(k); track(name === 'search' ? 'journal-search' : 'journal-filter', detail); } },
    restore,
    visit,
  });
  const render = () => {
    const j = state.journal;
    const file = h('input', { type: 'file', accept: 'application/json,.json', hidden: true, onchange: () => importFile(file, render) });
    const exportBtn = h('button', { class: 'btn quiet', type: 'button', text: 'Export', onclick: exportIt });
    // Wang Xizhi at the water: a wide band at the top once the page holds writing, the whole painting while it is empty.
    art.classList.toggle('band', j.entries.length > 0 || j.draws.length > 0);
    const local = !syncer.record(); // sync is off: the export is the only copy, so Export stays in view (About says to export often)
    fill(top,
      h('h1', { text: 'Journal' }),
      mark,
      art,
      local ? h('p', { class: 'muted small', text: 'The journal lives in this browser. Export it now and then, or turn on sync. Import merges a file with what is here; nothing is lost.' }) : null,
      local ? h('div', { class: 'row' }, exportBtn) : null,
      restoreBox(render));
    // The entries, newest first, with search and filters. The key names the account of this moment: a change of
    // account drops the view.
    jb.update(toItems(j, text), { renderItem: (x) => entryRow(x.src, text, render), key: JSON.stringify(syncer.stamp()) });
    // Below the entries: the Sync section (a setting, once it is on) and the casts.
    fill(below,
      syncUi.syncSection(render, { more: [
        local ? null : exportBtn,
        h('button', { class: 'btn quiet', type: 'button', text: 'Import', onclick: () => file.click() }),
        file,
      ] }),
      j.draws.length ? h('div', { class: 'casts' }, h('h2', { text: 'Casts' }), h('ul', {}, [...j.draws].reverse().map((d) => castItem(d, text, render)))) : null);
  };
  fill(root, top, jb.el, below);
  render();
  // A status-only sync must not close an open confirm box. A save in another tab re-renders the page.
  syncUi.onSyncNews(root, render, { onlyWhenChanged: true, journalKey: journalStore.KEY });
  return root;
}

/** One entry as a row of the journal browser: the words in [data-jb-text] get the search highlight. */
function entryRow(e, text, render) {
  return h('li', { class: 'entry' },
    h('a', { href: `#/h/${e.unit}`, class: 'entry-hex' }, hexFigure(e.unit, { size: 22 }), h('span', { lang: 'zh-Hant', text: `${e.unit} ${text[e.unit - 1].name}` })),
    e.q ? h('p', { class: 'muted small', 'data-jb-text': '', text: e.q.claim }) : null,
    h('p', { class: 'entry-text', 'data-jb-text': '', text: e.text }),
    h('p', { class: 'row' }, h('span', { class: 'muted small', text: fmtDate(e.createdAt) }),
      h('button', { class: 'link-btn small', type: 'button', text: 'Remove', onclick: () => removeEntry(e.id, render) })));
}

/** The journal that "Use only this account's journal" kept aside here, with a button to merge it back (none when it is empty: keptJournal). */
function restoreBox(render) {
  const kept = keptJournal({ journal: journalStore, state });
  if (!kept) return null;
  const what = [kept.entries ? plural(kept.entries, 'entry', 'entries') : null, kept.draws ? plural(kept.draws, 'cast', 'casts') : null].filter(Boolean).join(', ');
  return h('p', { class: 'sync-warn' }, `This browser kept the journal it held before you chose “Use only this account’s journal” (${what}). `,
    h('button', { class: 'btn quiet', type: 'button', text: 'Restore it (merge)', onclick: async () => {
      const r = await kept.restore();
      if (r.message) { toast(r.message, { warn: true }); render(); return; } // the kept copy changed: show it as it is now
      if (!r.ok) return;
      toast('Restored and merged.');
      render();
    } }));
}

// Each action below changes the page only when its save worked (state.change resolves true); otherwise the
// page stays as it was, and the save's own message says why. A save may wait while another tab removes the
// journal.
async function removeEntry(id, render) {
  const entry = state.journal.entries.find((e) => e.id === id);
  if (!entry) return;
  const copy = { ...entry };
  const stamp = syncer.stamp(); // Undo puts the copy back only under the account it came from
  if (!(await state.change((j) => { journalStore.remove(j, id); }))) return;
  render();
  // Undo: put the entry back stamped after its tombstone, so it also wins on a device whose clock is behind.
  toast('Entry removed.', { action: 'Undo', onAction: async () => {
    if (await state.change((j) => { journalStore.putBack(j, copy); }, stamp)) render();
  }, ms: 6000 });
}

/** One cast, with Remove: a confirm box first, as in the Tao app (a removed cast cannot come back). */
function castItem(d, text, render) {
  const li = h('li', {});
  const label = `${d.unit} ${text[d.unit - 1].name}${d.relating ? ` → ${d.relating} ${text[d.relating - 1].name}` : ''}`;
  const view = () => fill(li,
    h('a', { href: `#/h/${d.unit}?d=${d.id}` }, d.values ? castFigure(d.values, { size: 22 }) : hexFigure(d.unit, { size: 22 }),
      h('span', { lang: 'zh-Hant', text: label }),
      h('span', { class: 'muted small', text: fmtDate(d.at) })),
    h('button', { class: 'link-btn small', type: 'button', text: 'Remove', 'aria-label': `Remove the cast of ${fmtDate(d.at)} from the history`, onclick: ask }));
  const ask = () => {
    const keep = h('button', { class: 'btn quiet small', type: 'button', text: 'Keep', onclick: () => {
      // While the box was open, a save in another tab did not redraw the page (a confirm box holds it): draw it all now.
      render();
      document.querySelector(`.casts button[aria-label="${CSS.escape(`Remove the cast of ${fmtDate(d.at)} from the history`)}"]`)?.focus();
    } });
    fill(li, h('div', { class: 'confirm', role: 'alertdialog', 'aria-label': 'Remove a cast' },
      h('span', { text: 'Remove this cast from the history?' }),
      h('button', { class: 'btn primary small', type: 'button', text: 'Remove', onclick: async () => {
        if (await state.change((j) => { journalStore.remove(j, d.id); })) render();
      } }),
      keep));
    keep.focus();
  };
  view();
  return li;
}

async function importFile(file, render) {
  const f = file.files?.[0];
  if (!f) return;
  try {
    const r = journalStore.validate(JSON.parse(await f.text()));
    if (!r.ok) { toast(r.reason, { warn: true }); return; }
    if (!(await state.change((j) => journalStore.merge(j, r.journal)))) return;
    render();
    toast('Imported and merged.');
    track('journal-import');
  } catch { toast('That file could not be read as a journal.', { warn: true }); } finally { file.value = ''; }
}

function exportIt() {
  const at = new Date().toISOString();
  state.change((j) => { j.lastExportAt = at; }); // may wait for a removal in another tab; the file goes now
  const url = URL.createObjectURL(new Blob([journalStore.toExport({ ...state.journal, lastExportAt: at })], { type: 'application/json' }));
  const a = h('a', { href: url, download: journalStore.exportFilename() });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  track('journal-export');
}
