// The sync card (the pack offers it after a draw), the Sync section of the Journal page, and the logic that
// restores a journal kept aside by "Use only this account's journal" (the pack draws that box in its own words). (Core.)
import { h, fill, toast } from './ui.js';
import { available, signIn, signUp, SYNC_EVENT } from './sync.js';
import { track } from './track.js';

const PRIVACY = 'Sync is optional. When it is on, your journal is stored on our server so your other devices can get it. It is not end-to-end encrypted. “Delete synced copy” removes it; database backups expire within 30 days.';
// The reader is in the middle of something: typed text, an open confirm box, or a passkey ceremony (a box
// marked aria-busy). (A file input holds nothing typed.)
// The journal browser's own controls (data-jb: its search box) hold no unsaved writing, so they do not count.
const BUSY = 'textarea, input:not([type="file"]):not([data-jb]), .confirm, [aria-busy="true"]';

const KEPT_CHANGED = 'The kept journal changed in another tab. Look again.';
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

function ago(ms) {
  const m = Math.round((Date.now() - ms) / 60000);
  if (m < 1) return 'just now';
  if (m < 60) return `${m} min ago`;
  const hrs = Math.round(m / 60);
  if (hrs < 48) return `${hrs} h ago`;
  return `${Math.round(hrs / 24)} days ago`;
}

/** Ask, inside `box`, what to do with another account's journal. Resolves 'merge' | 'replace' | 'cancel'. */
function switchPrompt(box) {
  return new Promise((resolve) => {
    const done = (v) => { prompt.remove(); resolve(v); };
    const prompt = h('div', { class: 'confirm', role: 'alertdialog', 'aria-label': 'Another journal' },
      h('span', { text: 'This browser holds a journal from another sync account.' }),
      h('button', { class: 'btn primary', type: 'button', text: 'Merge it into this account', onclick: () => done('merge') }),
      h('button', { class: 'btn', type: 'button', text: 'Use only this account’s journal', onclick: () => done('replace') }),
      h('button', { class: 'btn quiet', type: 'button', text: 'Cancel', onclick: () => done('cancel') }));
    box.append(prompt);
    prompt.querySelector('button')?.focus();
  });
}

/**
 * @param {object} o
 * @param {ReturnType<import('./sync.js').makeSyncer>} o.syncer
 * @param {object} [o.journal]  the pack's journal store: with it, the Remove confirm names a kept journal
 * @param {[string, string]} [o.drawWords]  the pack's word for a draw, one and many (e.g. ['cast', 'casts'])
 * @param {Storage} [o.storage]
 */
export function makeSyncUi({ syncer, journal = null, drawWords = ['draw', 'draws'], storage = globalThis.localStorage }) {
  const { DISMISSED, LAST } = syncer.keys;
  const held = new Set(); // re-renders that a passkey ceremony held back (onSyncNews): they run when it ends
  const dismissed = () => { try { return storage.getItem(DISMISSED) === '1'; } catch { return false; } };
  const syncedHereBefore = () => { try { return !!storage.getItem(LAST); } catch { return false; } };

  /**
   * The passkey buttons. A browser that synced before gets "Sign in with passkey".
   * Otherwise "Turn on sync" opens a choice: create a passkey, or sign in with one
   * made on another device. Nothing opens a passkey sheet until the reader picks.
   * Returns { row, msg, note }; `extra` are buttons kept at the end of the row.
   */
  function passkeyFlow(box, after, extra = []) {
    const msg = h('p', { class: 'muted small', 'aria-live': 'polite' });
    const note = h('p', { class: 'muted small', text: PRIVACY, hidden: true });
    const row = h('div', { class: 'row' });
    const onSwitch = () => switchPrompt(box);
    const busy = (on) => { for (const b of row.querySelectorAll('button')) b.disabled = on; };
    const done = () => { toast('Sync is on.'); after(); };
    // While the ceremony runs, the box is aria-busy: no sync news or save in another tab re-renders the page
    // under it (onSyncNews), and this section is not built again (syncSection). A re-render held back
    // meanwhile runs when it ends. An error (adopt() may throw) comes back as the message.
    const attempt = async (fn) => {
      busy(true);
      box.setAttribute('aria-busy', 'true');
      msg.textContent = '';
      try { return await fn(); } catch (e) { return { ok: false, message: e?.message || String(e) }; } finally {
        busy(false);
        box.removeAttribute('aria-busy');
        for (const f of [...held]) { held.delete(f); f(); }
      }
    };
    const signInBtn = (primary) => h('button', { class: primary ? 'btn primary' : 'btn', type: 'button', text: 'Sign in with passkey', onclick: async () => {
      const r = await attempt(() => signIn(syncer, { onSwitch }));
      if (r.ok) { track('sync-signin'); return done(); }
      msg.textContent = r.message || 'No passkey was chosen. If it is on your phone, choose the option to use a phone or another device.';
      if (!row.querySelector('.create')) fill(row, signInBtn(true), createBtn(), ...extra); // e.g. its account was deleted
    } });
    const createBtn = () => h('button', { class: 'btn create', type: 'button', text: 'Create a passkey', onclick: async () => {
      const r = await attempt(() => signUp(syncer, { onSwitch }));
      if (r.ok) { track('sync-on'); return done(); }
      msg.textContent = r.message || 'No passkey was made.';
    } });
    const showChoice = () => {
      fill(row, signInBtn(true), createBtn(), ...extra);
      msg.textContent = 'Made a passkey on another device? Sign in with it. New here? Create one.';
      note.hidden = false;
      row.querySelector('button')?.focus();
    };
    if (syncedHereBefore()) fill(row, signInBtn(true), ...extra);
    else fill(row, h('button', { class: 'btn primary', type: 'button', text: 'Turn on sync', onclick: showChoice }), ...extra);
    return { row, msg, note };
  }

  /** Offered after a draw until the reader turns sync on or says "Not now". */
  function syncCard() {
    if (!available() || syncer.record() || dismissed()) return null;
    const card = h('aside', { class: 'sync-card', 'aria-label': 'Sync' });
    const notNow = h('button', { class: 'btn quiet', type: 'button', text: 'Not now', onclick: () => { try { storage.setItem(DISMISSED, '1'); } catch {} card.remove(); } });
    const { row, msg, note } = passkeyFlow(card, () => card.remove(), [notNow]);
    fill(card,
      h('p', { class: 'sync-lead', text: 'Keep this journal on all your devices.' }),
      h('p', { class: 'muted small', text: 'A passkey signs you in: no email, no password.' }),
      row,
      msg,
      note);
    return card;
  }

  /**
   * The Sync section of the Journal page. Outside "More": the status and one action
   * (Turn on sync / Sign in, or Sign out). `more` holds the page's other controls
   * (Export, Import); Sync now and Delete synced copy join them there.
   */
  function syncSection(render, { more = [], moreOpen = false } = {}) {
    const box = h('section', { class: 'sync-box', 'aria-label': 'Sync' });
    const area = h('div', {});
    const moreBox = (...items) => h('details', { class: 'more', open: moreOpen || null },
      h('summary', { text: 'More' }), h('div', { class: 'row' }, ...items.filter(Boolean)));
    const r = syncer.record();
    const shown = r?.account ?? null; // the account this section shows: its confirm boxes act on it only
    // Only while on the page: built off the page, the new section would take `more` out of the live one.
    const refresh = () => { if (box.isConnected) box.replaceWith(syncSection(render, { more, moreOpen: !!box.querySelector('details.more')?.open })); };
    const stop = () => { removeEventListener(SYNC_EVENT, onNews); removeEventListener('storage', onStorage); removeEventListener('hashchange', stop); };
    const onNews = () => {
      if (!box.isConnected) { stop(); return; }
      const changed = (syncer.record()?.account ?? null) !== shown;
      // An open confirm or a passkey ceremony waits for the reader, unless the account changed (here or in
      // another tab): then its words and its action are about an account this browser has left.
      if ((box.querySelector('.confirm') || box.getAttribute('aria-busy') === 'true') && !changed) return;
      stop();
      // A sign-in or sign-out changes more than this section (the page's Export button and note, say):
      // build the whole page again. A render that does not rebuild this section leaves it to refresh().
      if (changed) render();
      refresh();
    };
    const onStorage = (e) => { if (e.key === syncer.keys.REC) onNews(); }; // another tab signed in or out
    addEventListener(SYNC_EVENT, onNews);
    addEventListener('storage', onStorage);
    addEventListener('hashchange', stop); // the page leaves

    if (!r) {
      if (!available()) {
        return fill(box,
          h('h2', { text: 'Sync' }),
          h('p', { class: 'muted small', text: 'Passkeys are not available in this browser, so sync is off here. Export keeps a full copy.' }),
          moreBox(...more));
      }
      const { row, msg, note } = passkeyFlow(box, render);
      return fill(box,
        h('h2', { text: 'Sync' }),
        h('p', { text: 'Use a passkey to see this journal on your other devices.' }),
        row, msg, note, area,
        moreBox(...more));
    }

    const status = r.error === 'too-large'
      ? h('p', { class: 'sync-warn', text: 'The journal is too large to sync. Export keeps a full copy.' })
      : h('p', { class: 'muted small', text: `Sync is on · ${r.label} · ${r.at ? `synced ${ago(r.at)}` : 'not synced yet'}` });
    // While a sign-out or a delete runs, its confirm buttons, the openers, and "Sync now" stay disabled: a
    // second tap must not start another, and no new confirm opens. The syncer holds that state (busy()), so a
    // section built again meanwhile starts disabled too.
    const busy = () => !!syncer.busy?.();
    const openers = [];
    const running = (on) => { for (const b of [...area.querySelectorAll('button'), ...openers]) b.disabled = on; };
    // The reader may have left the page while the request ran: then render() would build a page that is not
    // shown, with window listeners that nothing removes.
    const renderIfShown = () => { if (box.isConnected) render(); };
    // A message in this section, or a toast when the section was built again meanwhile.
    const warn = (text) => { if (box.isConnected) fill(area, h('p', { class: 'sync-warn', text })); else toast(text, { warn: true }); };
    const out = async (clearLocal) => {
      if (busy()) return;
      const run = syncer.signOut({ clearLocal, account: shown });
      running(true);
      try { await run; } catch (e) { running(false); warn(e.message); return; }
      track('sync-off');
      toast(clearLocal ? 'Signed out. The journal is on the server, not in this browser.' : 'Signed out. The journal stays in this browser.');
      renderIfShown();
    };
    // A confirm box in `area`: focus goes to its first button (to Cancel with `focusCancel`, for one that cannot
    // be undone), and Cancel gives it back to the button that opened it.
    const ask = (opener, label, text, buttons, after = [], { focusCancel = false } = {}) => {
      if (busy()) return;
      const cancel = h('button', { class: 'btn quiet', type: 'button', text: 'Cancel', onclick: () => { fill(area); opener.focus(); } });
      fill(area, h('div', { class: 'confirm', role: 'alertdialog', 'aria-label': label }, h('span', { text }), ...buttons, ...after, cancel));
      (focusCancel ? cancel : buttons[0]).focus();
    };
    // "Remove it from this browser" also removes the journal kept aside by "Use only this account's journal":
    // say so, with its counts.
    const keptLine = () => {
      const kept = journal ? keptJournal({ journal, state: null, storage }) : null;
      if (!kept) return null;
      const what = [kept.entries ? plural(kept.entries, 'entry', 'entries') : null,
        kept.draws ? plural(kept.draws, ...drawWords) : null].filter(Boolean).join(', ');
      return h('span', { class: 'small', text: `Removing also deletes the journal kept from before you chose “Use only this account’s journal” (${what}). To keep it, restore it into this journal first, then Export.` });
    };
    const signOutBtn = h('button', { class: 'btn', type: 'button', text: 'Sign out', onclick: () => ask(signOutBtn, 'Sign out',
      'Sign out of sync on this browser. Keep the journal here too?', [
        h('button', { class: 'btn', type: 'button', text: 'Keep it here', onclick: () => out(false) }),
        h('button', { class: 'btn danger', type: 'button', text: 'Remove it from this browser', onclick: () => out(true) }),
      ], [h('span', { class: 'muted small', text: 'Removing also deletes unsaved drafts here.' }), keptLine()].filter(Boolean)) });
    const deleteBtn = h('button', { class: 'btn quiet', type: 'button', text: 'Delete synced copy', onclick: () => ask(deleteBtn, 'Delete synced copy',
      'Delete the synced copy from the server? This browser keeps its journal. Your other devices stop syncing.', [
        h('button', { class: 'btn danger', type: 'button', text: 'Delete synced copy', onclick: async () => {
          if (busy()) return;
          const run = syncer.deleteAccount({ account: shown });
          running(true);
          try {
            await run;
            track('sync-delete');
            toast(`Deleted. You can also remove the passkey “${r.label}” from your passwords app.`, { ms: 8000 });
            renderIfShown();
          } catch (e) { toast(e.message, { warn: true }); running(false); renderIfShown(); }
        } }),
      ], [], { focusCancel: true }) });
    // "Sync now" waits too: a sync in the middle of a sign-out or a delete would change what it checks. It
    // stays disabled while its own request runs.
    const syncNowBtn = h('button', { class: 'btn', type: 'button', text: 'Sync now', onclick: async () => {
      if (busy() || syncNowBtn.disabled) return;
      syncNowBtn.disabled = true;
      try { await syncer.syncNow(); } finally { syncNowBtn.disabled = false; }
      refresh();
    } });
    openers.push(signOutBtn, deleteBtn, syncNowBtn);
    if (busy()) { running(true); syncer.idle().then(refresh); } // built while this tab's sign-out or delete runs
    return fill(box,
      h('h2', { text: 'Sync' }),
      status,
      h('div', { class: 'row' }, signOutBtn),
      area,
      moreBox(
        syncNowBtn,
        ...more,
        deleteBtn));
  }

  /**
   * Re-render on sync news while `root` is on screen. Never while the reader is in
   * the middle of something (typed text, a confirm box, a passkey ceremony): the save or cancel that
   * ends it re-renders anyway, from the merged journal. With `journalKey` (the pack's journal storage key),
   * a save in another tab re-renders too, by the same rule. The page's own storage listener (in app.js)
   * reloads the journal first: it was added before any page. A re-render held back by a passkey ceremony
   * runs when the ceremony ends, also when the reader cancels it.
   */
  function onSyncNews(root, render, { onlyWhenChanged = false, journalKey = null } = {}) {
    const stop = () => { held.delete(maybe); removeEventListener(SYNC_EVENT, handler); removeEventListener('storage', onStorage); removeEventListener('hashchange', stop); };
    const maybe = () => {
      if (!root.isConnected) { stop(); return; }
      if (root.querySelector('[aria-busy="true"]')) { held.add(maybe); return; }
      if (root.querySelector(BUSY)) return;
      render();
    };
    const handler = (e) => {
      if (onlyWhenChanged && !e.detail?.changed && !e.detail?.signedOut) { if (!root.isConnected) stop(); return; }
      maybe();
    };
    const onStorage = (e) => { if (journalKey && e.key === journalKey) maybe(); };
    addEventListener(SYNC_EVENT, handler);
    if (journalKey) addEventListener('storage', onStorage);
    addEventListener('hashchange', stop); // the page leaves (or is built again): its listeners go now
  }

  return { syncCard, syncSection, onSyncNews };
}

/**
 * The journal that "Use only this account's journal" kept aside on this device, or null (also when it is empty).
 * restore() merges it into the current journal and saves (state.change), then removes the copy. It acts only
 * on the copy the reader saw (its text when this was built): the save may wait for a removal in some tab, so it
 * reads the copy again when it runs, and stops when the text differs (a removal deleted it, or another tab
 * kept a newer one). It removes the copy only while it is still that text. Resolves { ok, message }.
 * @param {{ journal: object, state: { journal: object, change(mutate: (j: object) => object | false | void): Promise<boolean> }, storage?: Storage }} o
 * @returns {{ entries: number, draws: number, restore(): Promise<{ ok: boolean, message?: string }> } | null}
 */
export function keptJournal({ journal, state, storage = globalThis.localStorage }) {
  const text = () => { try { return storage.getItem(journal.SNAPSHOT_KEY); } catch { return null; } };
  const seen = text();
  let snap = null;
  try {
    const v = journal.validate(JSON.parse(seen || 'null'));
    if (v.ok && (v.journal.entries.length || v.journal.draws.length)) snap = v.journal; // empty: nothing to restore
  } catch { /* not a journal */ }
  if (!snap) return null;
  return {
    entries: snap.entries.length,
    draws: snap.draws.length,
    async restore() {
      let changed = false;
      const ok = await state.change((j) => {
        if (text() !== seen) { changed = true; return false; }
        return journal.merge(j, snap);
      });
      if (changed) return { ok: false, message: KEPT_CHANGED };
      if (!ok) return { ok: false };
      try { if (text() === seen) storage.removeItem(journal.SNAPSHOT_KEY); } catch { /* the copy stays; restoring it again changes nothing */ }
      return { ok: true };
    },
  };
}
