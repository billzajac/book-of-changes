// The journal: entries and casts, the Sync section, export, and merge-safe import.
import { h, fill, fmtDate, toast } from '../core/ui.js';
import { track } from '../core/track.js';
import { keptJournal } from '../core/sync-ui.js';
import { getText } from '../text/data.js';
import { castFigure, hexFigure } from '../text/figure.js';
import { journalStore } from '../text/pack.js';
import { state, syncer, syncUi } from '../app.js';

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

export async function journalView() {
  const text = await getText();
  const root = h('section', { class: 'journal' });
  const render = () => {
    const j = state.journal;
    const byDay = new Map();
    for (const e of [...j.entries].reverse()) {
      const day = new Date(e.createdAt).toDateString();
      if (!byDay.has(day)) byDay.set(day, []);
      byDay.get(day).push(e);
    }
    const file = h('input', { type: 'file', accept: 'application/json,.json', hidden: true, onchange: () => importFile(file, render) });
    const exportBtn = h('button', { class: 'btn quiet', type: 'button', text: 'Export', onclick: exportIt });
    const local = !syncer.record(); // sync is off: the export is the only copy, so Export stays in view (About says to export often)
    fill(root,
      h('h1', { text: 'Journal' }),
      local ? h('p', { class: 'muted small', text: 'The journal lives in this browser. Export it now and then, or turn on sync. Import merges a file with what is here; nothing is lost.' }) : null,
      local ? h('div', { class: 'row' }, exportBtn) : null,
      syncUi.syncSection(render, { more: [
        local ? null : exportBtn,
        h('button', { class: 'btn quiet', type: 'button', text: 'Import', onclick: () => file.click() }),
        file,
      ] }),
      restoreBox(render),
      j.entries.length ? null : h('p', { class: 'muted', text: 'Nothing written yet. Each hexagram page has a journal box at the end.' }),
      [...byDay].map(([day, list]) => h('div', { class: 'day' }, h('h2', { class: 'small muted', text: day }),
        list.map((e) => h('div', { class: 'entry' },
          h('a', { href: `#/h/${e.unit}`, class: 'entry-hex' }, hexFigure(e.unit, { size: 22 }), h('span', { lang: 'zh-Hant', text: `${e.unit} ${text[e.unit - 1].name}` })),
          e.q ? h('p', { class: 'muted small', text: e.q.claim }) : null,
          h('p', { class: 'entry-text', text: e.text }),
          h('p', { class: 'row' }, h('span', { class: 'muted small', text: fmtDate(e.createdAt) }),
            h('button', { class: 'link-btn small', type: 'button', text: 'Remove', onclick: () => removeEntry(e.id, render) })))))),
      j.draws.length ? h('div', { class: 'casts' }, h('h2', { text: 'Casts' }), h('ul', {}, [...j.draws].reverse().map((d) => castItem(d, text, render)))) : null);
  };
  render();
  syncUi.onSyncNews(root, render, { onlyWhenChanged: true }); // a status-only sync must not close an open confirm box
  return root;
}

/** The journal that "Use only this account's journal" kept aside here, with a button to merge it back (none when it is empty: keptJournal). */
function restoreBox(render) {
  const kept = keptJournal({ journal: journalStore, state });
  if (!kept) return null;
  const what = [kept.entries ? plural(kept.entries, 'entry', 'entries') : null, kept.draws ? plural(kept.draws, 'cast', 'casts') : null].filter(Boolean).join(', ');
  return h('p', { class: 'sync-warn' }, `This browser kept the journal it held before you chose “Use only this account’s journal” (${what}). `,
    h('button', { class: 'btn quiet', type: 'button', text: 'Restore it (merge)', onclick: () => {
      if (kept.restore()) toast('Restored and merged.');
      render();
    } }));
}

function removeEntry(id, render) {
  const entry = state.journal.entries.find((e) => e.id === id);
  if (!entry) return;
  const copy = { ...entry };
  journalStore.remove(state.journal, id);
  state.persist(); render();
  // Undo: put the entry back stamped after its tombstone, so it also wins on a device whose clock is behind.
  toast('Entry removed.', { action: 'Undo', onAction: () => {
    journalStore.putBack(state.journal, copy);
    state.persist(); render();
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
    const keep = h('button', { class: 'btn quiet small', type: 'button', text: 'Keep', onclick: () => { view(); li.querySelector('.link-btn')?.focus(); } });
    fill(li, h('div', { class: 'confirm', role: 'alertdialog', 'aria-label': 'Remove a cast' },
      h('span', { text: 'Remove this cast from the history?' }),
      h('button', { class: 'btn primary small', type: 'button', text: 'Remove', onclick: () => {
        journalStore.remove(state.journal, d.id);
        state.persist(); render();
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
    state.journal = journalStore.merge(state.journal, r.journal);
    state.persist(); render();
    toast('Imported and merged.');
    track('journal-import');
  } catch { toast('That file could not be read as a journal.', { warn: true }); } finally { file.value = ''; }
}

function exportIt() {
  state.journal.lastExportAt = new Date().toISOString();
  state.persist();
  const url = URL.createObjectURL(new Blob([journalStore.toExport(state.journal)], { type: 'application/json' }));
  const a = h('a', { href: url, download: journalStore.exportFilename() });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  track('journal-export');
}
