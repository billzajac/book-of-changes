// The journal: entries and casts, with export and merge-safe import.
import { h, fill, fmtDate, toast } from '../core/ui.js';
import { track } from '../core/track.js';
import { getText } from '../text/data.js';
import { castFigure, hexFigure } from '../text/figure.js';
import { journalStore } from '../text/pack.js';
import { state } from '../app.js';

export async function journalView() {
  const text = await getText();
  const root = h('section', { class: 'journal' }, h('h1', { text: 'Journal' }));
  const body = h('div', {});
  const draw = () => {
    const j = state.journal;
    const byDay = new Map();
    for (const e of [...j.entries].reverse()) {
      const day = new Date(e.createdAt).toDateString();
      if (!byDay.has(day)) byDay.set(day, []);
      byDay.get(day).push(e);
    }
    fill(body,
      j.entries.length ? null : h('p', { class: 'muted', text: 'Nothing written yet. Each hexagram page has a journal box at the end.' }),
      [...byDay].map(([day, list]) => h('div', { class: 'day' }, h('h2', { class: 'small muted', text: day }),
        list.map((e) => h('div', { class: 'entry' },
          h('a', { href: `#/h/${e.unit}`, class: 'entry-hex' }, hexFigure(e.unit, { size: 22 }), h('span', { lang: 'zh-Hant', text: `${e.unit} ${text[e.unit - 1].name}` })),
          e.q ? h('p', { class: 'muted small', text: e.q.claim }) : null,
          h('p', { class: 'entry-text', text: e.text }),
          h('p', { class: 'row' }, h('span', { class: 'muted small', text: fmtDate(e.createdAt) }),
            h('button', { class: 'link-btn small', type: 'button', text: 'Remove', onclick: () => removeEntry(e.id) })))))),
      j.draws.length ? h('div', { class: 'casts' }, h('h2', { text: 'Casts' }), h('ul', {}, [...j.draws].reverse().map((d) => h('li', {},
        h('a', { href: `#/h/${d.unit}?d=${d.id}` }, d.values ? castFigure(d.values, { size: 22 }) : hexFigure(d.unit, { size: 22 }),
          h('span', { lang: 'zh-Hant', text: `${d.unit} ${text[d.unit - 1].name}${d.relating ? ` → ${d.relating} ${text[d.relating - 1].name}` : ''}` }),
          h('span', { class: 'muted small', text: fmtDate(d.at) })))))) : null);
  };
  const removeEntry = (id) => {
    const entry = state.journal.entries.find((e) => e.id === id);
    if (!entry) return;
    const copy = { ...entry };
    journalStore.remove(state.journal, id);
    state.persist(); draw();
    // Undo: drop the tombstone and put the entry back as a newer edit, then merge-save like any change.
    toast('Entry removed.', { action: 'Undo', onAction: () => {
      state.journal.tombstones = state.journal.tombstones.filter((t) => t.id !== id);
      state.journal.entries.push(copy);
      journalStore.updateEntry(state.journal, id, copy.text);
      state.persist(); draw();
    }, ms: 6000 });
  };
  draw();

  const file = h('input', { type: 'file', id: 'import-file', accept: 'application/json,.json', hidden: true });
  file.addEventListener('change', async () => {
    const f = file.files?.[0];
    if (!f) return;
    try {
      const r = journalStore.validate(JSON.parse(await f.text()));
      if (!r.ok) { toast(r.reason, { warn: true }); return; }
      state.journal = journalStore.merge(state.journal, r.journal);
      state.persist(); draw();
      toast('Imported and merged.');
      track('journal-import');
    } catch { toast('That file could not be read as a journal.', { warn: true }); } finally { file.value = ''; }
  });
  const exportIt = () => {
    state.journal.lastExportAt = new Date().toISOString();
    state.persist();
    const url = URL.createObjectURL(new Blob([journalStore.toExport(state.journal)], { type: 'application/json' }));
    const a = h('a', { href: url, download: journalStore.exportFilename() });
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    track('journal-export');
  };
  root.append(body, h('section', { class: 'backup' }, h('h2', { text: 'Keep it safe' }),
    h('p', { class: 'muted small', text: 'The journal lives only in this browser. Export it now and then. Import merges a file with what is here; nothing is lost.' }),
    h('div', { class: 'row' }, h('button', { class: 'btn quiet', type: 'button', text: 'Export', onclick: exportIt }),
      h('button', { class: 'btn quiet', type: 'button', text: 'Import', onclick: () => file.click() }), file)));
  return root;
}
