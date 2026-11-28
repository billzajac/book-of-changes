// Journal store: localStorage, merge-safe export/import. (Core: the text pack says what a "unit" is.)
// Merge rules: last writer wins by time, tie-break by text; deletions are tombstones. Every device merges the same way,
// and so does the sync server (worker/sync.js runs this merge on the pack's own journal store).

export function uuid() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  const b = globalThis.crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40; b[8] = (b[8] & 0x3f) | 0x80;
  const x = [...b].map((v) => v.toString(16).padStart(2, '0')).join('');
  return `${x.slice(0, 8)}-${x.slice(8, 12)}-${x.slice(12, 16)}-${x.slice(16, 20)}-${x.slice(20)}`;
}

const isStr = (x) => typeof x === 'string' && x.length > 0;
const isTime = (x) => isStr(x) && !Number.isNaN(Date.parse(x));
const t = (x) => Date.parse(x);
const byTime = (key) => (a, b) => t(a[key]) - t(b[key]) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

// A change must beat the version it changes, even when this device's clock is behind.
function after(prev, now) {
  const p = Date.parse(prev);
  return Number.isNaN(p) || Date.parse(now) > p ? now : new Date(p + 1).toISOString();
}

/**
 * @param {object} o
 * @param {string} o.app       storage prefix and export file name, e.g. "myapp"
 * @param {(n:number)=>boolean} o.isUnit  is n a valid unit number (a passage, a section, a figure)?
 * @param {(d:object)=>object} [o.sanitizeDraw]  drop draw fields the text pack cannot trust (an imported file may hold anything)
 */
export function makeJournal({ app, isUnit, sanitizeDraw = null }) {
  const KEY = `${app}.journal.v1`;
  const SNAPSHOT_KEY = `${app}.journal.snapshot`; // the journal set aside by "Use only this account's journal"
  const DRAFT = (n) => `${app}.draft.${n}`;
  const ls = () => globalThis.localStorage;
  const empty = () => ({ version: 1, app, lastExportAt: null, entries: [], draws: [], tombstones: [] });

  function validate(obj) {
    const fail = (reason) => ({ ok: false, reason });
    if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return fail('Not a journal file.');
    if (obj.version !== 1) return fail(`Unsupported journal version: ${obj.version}`);
    if (obj.app && obj.app !== app) return fail(`This journal belongs to another app (${obj.app}).`);
    if (!Array.isArray(obj.entries)) return fail('Missing entries list.');
    const draws = obj.draws ?? [];
    const tombstones = obj.tombstones ?? [];
    if (!Array.isArray(draws) || !Array.isArray(tombstones)) return fail('Bad draws or tombstones.');
    for (const e of obj.entries) if (!e || !isStr(e.id) || !isUnit(e.unit) || typeof e.text !== 'string' || !isTime(e.createdAt) || !isTime(e.updatedAt)) return fail('An entry is malformed.');
    for (const d of draws) if (!d || !isStr(d.id) || !isUnit(d.unit) || !isTime(d.at)) return fail('A draw is malformed.');
    for (const x of tombstones) if (!x || !isStr(x.id) || !isTime(x.deletedAt)) return fail('A deletion record is malformed.');
    return {
      ok: true,
      journal: {
        version: 1, app,
        lastExportAt: isTime(obj.lastExportAt) ? obj.lastExportAt : null,
        entries: obj.entries.map((e) => {
          const out = { ...e, text: String(e.text) };
          if (!(e.q && isStr(e.q.id) && isStr(e.q.claim))) delete out.q;
          return out;
        }),
        draws: draws.map((d) => sanitizeDraw ? sanitizeDraw({ ...d }) : { ...d }),
        tombstones: tombstones.map((x) => ({ ...x })),
      },
    };
  }

  function load(storage = ls()) {
    try {
      const raw = storage.getItem(KEY);
      if (!raw) return empty();
      const r = validate(JSON.parse(raw));
      return r.ok ? r.journal : empty();
    } catch { return empty(); }
  }

  function save(j, storage = ls()) {
    try { storage.setItem(KEY, JSON.stringify(j)); return { ok: true }; } catch (error) { return { ok: false, error: `${error?.name || 'Error'}: ${error?.message || error}` }; }
  }

  function addEntry(j, { unit, text, drawId, q }, now = new Date().toISOString()) {
    const e = { id: uuid(), createdAt: now, updatedAt: now, unit, text };
    if (drawId) e.drawId = drawId;
    if (q?.id && q?.claim) e.q = { id: String(q.id), claim: String(q.claim) };
    j.entries.push(e);
    return e;
  }

  function updateEntry(j, id, text, now = new Date().toISOString()) {
    const e = j.entries.find((x) => x.id === id);
    if (e) { e.text = text; e.updatedAt = after(e.updatedAt, now); }
    return e;
  }

  function remove(j, id, now = new Date().toISOString()) {
    const e = j.entries.find((x) => x.id === id);
    j.entries = j.entries.filter((x) => x.id !== id);
    j.draws = j.draws.filter((x) => x.id !== id);
    j.tombstones = j.tombstones.filter((x) => x.id !== id);
    j.tombstones.push({ id, deletedAt: e ? after(e.updatedAt, now) : now });
  }

  /**
   * Undo a remove(): the entry comes back stamped after its tombstone, so it wins a merge with a copy that
   * still holds the tombstone (storage, the server), even when this device's clock is behind.
   * Returns null when the entry is here already (a newer edit from another device brought it back).
   */
  function putBack(j, entry, now = new Date().toISOString()) {
    if (j.entries.some((x) => x.id === entry.id)) return null;
    const tomb = j.tombstones.find((x) => x.id === entry.id);
    j.tombstones = j.tombstones.filter((x) => x.id !== entry.id);
    const e = { ...entry, updatedAt: after(tomb?.deletedAt ?? entry.updatedAt, now) };
    j.entries.push(e);
    return e;
  }

  /**
   * Undo a remove() of a draw. A draw has no edit time to beat its tombstone, so it comes back under a new id
   * (the old id stays removed everywhere) at its old place in time.
   */
  function putBackDraw(j, draw, now = new Date().toISOString()) {
    const { id, at, ...detail } = draw;
    const d = recordDraw(j, detail, now);
    d.at = at;
    j.draws.sort(byTime('at'));
    return d;
  }

  /** A draw record; `detail` is whatever the text pack's draw produced (lines, values, method…). */
  function recordDraw(j, { unit, ...detail }, now = new Date().toISOString()) {
    const d = { id: uuid(), at: now, unit, ...detail };
    j.draws.push(d);
    return d;
  }

  function merge(local, incoming) {
    const entries = new Map();
    for (const e of [...local.entries, ...incoming.entries]) {
      const cur = entries.get(e.id);
      if (!cur || t(e.updatedAt) > t(cur.updatedAt) || (t(e.updatedAt) === t(cur.updatedAt) && e.text > cur.text)) entries.set(e.id, { ...e });
    }
    const tombs = new Map();
    for (const x of [...local.tombstones, ...incoming.tombstones]) {
      const cur = tombs.get(x.id);
      if (!cur || t(x.deletedAt) > t(cur.deletedAt)) tombs.set(x.id, { ...x });
    }
    for (const [id, tomb] of tombs) {
      const e = entries.get(id);
      if (e && t(tomb.deletedAt) >= t(e.updatedAt)) entries.delete(id);
      else if (e) tombs.delete(id); // a newer edit revives the entry
    }
    const draws = new Map();
    for (const d of [...local.draws, ...incoming.draws]) if (!draws.has(d.id) && !tombs.has(d.id)) draws.set(d.id, { ...d });
    return {
      version: 1, app,
      lastExportAt: local.lastExportAt ?? incoming.lastExportAt ?? null,
      entries: [...entries.values()].sort(byTime('createdAt')),
      draws: [...draws.values()].sort(byTime('at')),
      tombstones: [...tombs.values()].sort(byTime('deletedAt')),
    };
  }

  /** The part of a journal that syncs: all but this device's lastExportAt. It keeps app, so a stored copy names its app. */
  const syncCore = (j) => ({ version: 1, app, entries: j.entries, draws: j.draws, tombstones: j.tombstones });
  const sameCore = (a, b) => JSON.stringify(syncCore(a)) === JSON.stringify(syncCore(b));

  /** Keep a copy of a journal before sync replaces it here. False when storage is full. */
  function snapshot(j, storage = ls()) {
    try { storage.setItem(SNAPSHOT_KEY, JSON.stringify(j)); return true; } catch { return false; }
  }
  /** "Remove it from this browser": the kept copy and every draft go too. */
  function wipeLocal(storage = ls()) {
    try {
      storage.removeItem(SNAPSHOT_KEY);
      const drafts = [];
      for (let i = 0; i < storage.length; i++) { const k = storage.key(i); if (k?.startsWith(`${app}.draft.`)) drafts.push(k); }
      for (const k of drafts) storage.removeItem(k);
    } catch { /* storage blocked: nothing to remove */ }
  }

  const toExport = (j) => JSON.stringify(j, null, 2);
  function exportFilename(d = new Date()) {
    const p = (x) => String(x).padStart(2, '0');
    return `${app}-journal-${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}.json`;
  }
  const saveDraft = (n, text, storage = ls()) => { try { if (text) storage.setItem(DRAFT(n), text); else storage.removeItem(DRAFT(n)); } catch { /* best effort */ } };
  const loadDraft = (n, storage = ls()) => { try { return storage.getItem(DRAFT(n)) || ''; } catch { return ''; } };

  return {
    KEY, SNAPSHOT_KEY, empty, validate, load, save, addEntry, updateEntry, remove, putBack, putBackDraw, recordDraw, merge,
    syncCore, sameCore, snapshot, wipeLocal, toExport, exportFilename, saveDraft, loadDraft,
  };
}
