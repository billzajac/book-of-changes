# The template: one core, many texts

This app is the second text built on the engine of the Daodejing app (Tao Te Ching, in the older spelling)
(tao.tensor.group). It splits the code in two, so that the next text
(Meditations is next; the full list is in `docs/TODO.md`) needs a new
**text pack**, not a new app.

## The split

| Part | Where | Changes per text? |
|---|---|---|
| **Core** | `app/js/core/`, `app/css/core.css`, `app/css/journal-browser.css`, `app/sw.js`, `scripts/build-precache.mjs`, `scripts/check-core.mjs`, `scripts/core/`, `worker/index.js`, `worker/sync.js`, `worker/analytics.js`, `worker/body.js`, `worker/*.sql`, `tests/core/` | No. Copy it as it is. |
| **Text pack** | `app/js/text/`, `app/js/views/`, `app/js/app.js`, `app/css/app.css`, `app/data/`, `sources/`, `scripts/` (other), `worker/pack.js`, `wrangler.jsonc`, `tests/` (other), `docs/translation-style.md`, `docs/creation-brief.md` | Yes. |

`node scripts/check-core.mjs` scans every core file in the table, and every
file under `app/js/`. It fails when a core file imports a file that is not
core, names a text or a name left over from the Tao app, or quotes the app id
from `<html data-app>`. It also fails when a file under `app/js/` uses
`innerHTML`. Keep it that way: when a core file needs to know something about
the text, pass it in (see `configureNotes()` and `makeJournal()`). The core
reads the app id at run time: `build-precache.mjs` writes it into the
generated block of `sw.js`, so cache names start with it. Core tests in
`tests/core/` use a test app (`app: 'test'`), so they travel with the core.

## What the core gives you

- `core/ui.js`: `h()` (text only through `textContent`), `fill()` (skips null), toasts, `keepAboveKeyboard()`,
  `scrollSoon(find)`. A view that scrolls to a part of its page calls `scrollSoon()` after its last await: its
  timer runs after the router puts the page in and scrolls to the top, and any reader input first (touch,
  wheel, key) cancels it for good.
- `core/router.js`: `startRouter(routes)` and `registerServiceWorker()`. The head script `core/sw-update.js`
  registers the worker. On a first visit the worker takes
  control only after its install. When the visit used search (`searchUsed()` in `core/search.js`), the page
  then fetches every search file (`searchFiles()`: model and index; `lazyToWarm()`) once more through the
  worker, which caches them; a download still under way counts. On open or reload, a ready update can
  refresh the new page automatically. If the reader has started interacting or the download takes longer,
  the current page stays in place and the new edition opens on the next visit.
- `core/sheet.js`: the bottom sheet with a back stack, breadcrumbs, browser-history steps, pull-down and swipe-back. Pass a `key`; opening a key that is already open does not nest (the sheet blinks and says so), and a key deeper in the trail jumps back to it.
- `core/markup.js` + `core/notes.js`: `[[visible text|noteId]]` marks, tappable Han characters with occurrence glosses, note and character sheets. Configure with `configureNotes({ kindLabel, getLexicon, charLinks, charHead })`; `charHead(c, entry)` returns a node for the character sheet, right under the big character (this app: the pronunciation buttons), or null.
- `core/journal.js`: `makeJournal({ app, isUnit })`: entries, draws, tombstones, a merge that every device agrees on, export and import, `putBack()` (the Undo of `remove()`, stamped after the tombstone), and the parts sync uses (`syncCore`, `sameCore`, `snapshot`, `wipeLocal`).
- `core/journal-browser.js` + `css/journal-browser.css`: the Journal page's search box, filters (units, dates, kinds),
  sort, month groups, and a "Close in meaning" group from the static model. No imports: the Tao app and Windup Tarot
  hold byte copies (their drift tests compare them). The pack passes an adapter: items (`{ id, time, rev, units,
  tags, text, meaningText, src }`, built by a pure `toItems()`), units, kinds, `renderItem` (the pack's own `<li>`;
  text to highlight carries `data-jb-text`), `busy(li)`, and `meaning: { load, cached, size }`. Make it once per
  view, in a node the page's render never replaces, and call `update()` after each change. `restore` comes from the
  router's `back` (the second argument of every route function). Its controls carry `data-jb`, so the sync guard
  (`BUSY`) does not count its search box as writing. Map the `--jb-*` properties to the pack's tokens in its CSS.
- `core/theme.js`: light / dark / follows-the-phone, keyed by `<html data-app>`.
- `sw.js` + `build-precache.mjs`: offline copy and the update flow.
- `worker/index.js`: `makeWorker(cfg)`, the core Worker. It answers `POST /api/e`, the sync routes when the
  pack gives a `journal`, a JSON 404 for other `/api/` paths, and serves the static files. The pack's
  `worker/pack.js` is the Wrangler `main`.
- `core/track.js` + `worker/analytics.js`: anonymous usage counts. The client sends the route (never its
  query) and a few named actions, with a random visitor id and session id. It never sends typed text, and
  it is off under Do Not Track, Global Privacy Control, and on a page that is not https. The Worker stores
  only the names in the pack's event list, clips every field, and keeps no IP and no user-agent string. It
  stores nothing (204) for a request with `DNT: 1` or `Sec-GPC: 1`, an `Origin` other than `ORIGIN`, or one
  over the per-IP limit `EVENTS_LIMIT` (without that binding it stores: analytics fails open). It stores a
  `path` or `prev` only in route shape (`ROUTE_PATH`: one lowercase word and an optional number of one or
  two digits; a pack passes its exact routes as `route` to `makeWorker()`, so a path such as `/diary` is
  stored as `unknown`), and any other text as `unknown`. The pack
  supplies: `configureTrack({ app })` (`text/pack.js`); `trackView(location.hash, routes)` on every route
  change, with the router's own routes (`app.js`): a fragment that matches none is sent as `unknown`, so a
  route pattern must not take free text into its path part; `track('<name>', detail)` in its views;
  `EVENTS` in `worker/pack.js`; a D1 database bound as `ANALYTICS_DB` (schema
  `worker/analytics-schema.sql`); the `EVENTS_LIMIT` rate limit; and `scripts/analytics.sh`, which sources
  `scripts/core/analytics-lib.sh`.
- `worker/sync.js`: the optional passkey journal sync server (`makeSyncApi()`). Routes: `/api/auth/*`,
  `/api/session`, `/api/journal/sync`, `/api/account`. The server merges with the pack's own journal store,
  so it runs the same `validate()` and `merge()` as the pages, and a journal of another app is refused.
  The session cookie is `__Host-` (HttpOnly, Secure, SameSite=Strict) and only a hash of its token is
  stored; a write needs the site's Origin; every answer is `no-store`; no answer echoes a request body.
  A sync and a delete name the account they are for, and the Worker refuses another account's session
  (409 `account-changed`): tabs share one sign-in. A delete also names the `rev` of the server copy that
  the browser's storage holds: the Worker deletes, in one batch, only while the copy still has that rev
  (else 409 `changed`), and it refuses a body that is empty, not JSON, or has no numeric `rev` (400) or is
  over the cap (413). A login gets a session only when a moving passkey counter goes up; a counter-0 login
  only while the stored counter is still 0 (one atomic UPDATE). Only `POST /api/auth/logout` and a delete
  that worked clear the cookie: a late 401 must not end a newer session. Only `GET /api/session` (the
  check at start) slides the session and sends a new cookie; a sync or delete answer sets no cookie, so a
  late one cannot bring back a cookie that a logout ended.
  The pack supplies: `text/identity.js` (`PACK`, `isUnit`, `sanitizeDraw`, `journalStore`, with no DOM, so
  the Worker can import it); `SYNC` in `worker/pack.js` (`rpName`, `accountLabel`, and `cookie`, which must
  start with `__Host-`); a D1 database bound as `SYNC_DB` (schema `worker/sync-schema.sql`); the vars
  `RP_ID` and `ORIGIN` (the live host; without them no passkey route runs); three rate limits
  (`AUTH_LIMIT`, `SYNC_LIMIT`, `SIGNUP_LIMIT`) with namespace ids that no other Worker on the Cloudflare
  account uses (a missing one fails closed: those routes answer 503, except when `RP_ID` is `localhost`);
  and a `.dev.vars` file (not committed) with `RP_ID=localhost` and
  `ORIGIN=http://localhost:8787` for `npm run dev`.
- `core/sync.js` + `core/sync-ui.js`: the sync client and its UI. `makeSyncer()` runs one sync at a time
  (a trigger during a run queues one more), merges the answer into the current journal, and never sends
  `lastExportAt`. An answer is used only while the account it was sent for is still signed in.
  `deleteAccount({ account })` deletes the account the page showed, only after a final sync that worked
  (a journal too large to upload pulls instead), and only when the browser's storage, not only memory,
  holds the server's answer; the browser keeps that account as the owner of its journal, so a later
  sign-in to another account asks first. `signOut({ clearLocal, account })` signs out of the account the
  page showed; a late answer never signs out an account that another tab signed in to since. With
  `clearLocal` it removes the journal only when the server holds all that this browser holds and the empty
  journal could be saved, then marks the wipe so other tabs hear of it. Before the wipe it writes the
  `WIPING` marker (`<app>.sync.wiping`, `<ts>.<id>`): one string, written once and read back exactly
  (storage full: it stops). It waits 300 ms, writes the marker again (a new time), and syncs and checks
  again. After the wait and right before it saves the empty journal, the marker must still be its own and
  fresh (under 10 s old); if not, it stops ("The removal took too long"). The marker goes on every path.
  Every journal, draft, and kept-copy write in every tab goes through one gate, `syncer.guardWrite(write)`:
  the pack's saves (`makeSave()`), draft writers (`gateDrafts()`), `adopt()`, `pull()`, and the save before
  a DELETE. Only the wipe steps of the removing tab do not. Under a fresh marker (any tab's, also this
  tab's own) the write waits in a queue, `onDefer()` tells the reader once, and the queue tries again every
  500 ms. When the marker is gone, the queued writes run in order on the journal as it is then. A queued
  write keeps its account and the `WIPED` value of its time (`syncer.stamp()`). An editor (a journal box,
  a cast, an Undo) takes `syncer.stamp()` when it opens and passes it, `state.change(mutate, stamp)`; that
  stamp is checked at once too. One check, `refuses()`: another account is signed in now, and the journal
  was removed meanwhile or the stamp has an account. Then the write is not made: it resolves false, the text
  stays on screen, and `onRefused()` tells the reader. A stamp from signed out is still saved after a sign-in
  without a removal (that journal stayed on this device). Every other write is made. While the queue holds a write,
  `onPending(true)`: the pack adds a `beforeunload` handler, so the browser asks before the tab closes.
  A sync answer is not queued: under another tab's fresh marker `once()` drops it.
  Each tab keeps the `WIPED` value it handled and the account its journal was loaded for. Before a write,
  and before `once()` builds its body, `revive()` reloads the journal when either changed, and runs
  the wipe news (`onWipedElsewhere`) for a wipe: memory from before a wipe, or from another account, never
  goes up. Every load from storage goes through `syncer.reloadJournal()`, which also notes the account; the
  pack calls it on the journal's `storage` event. On `pageshow` from the back-forward cache the pack calls
  only `syncer.revive()`: memory may hold an entry that storage refused, kept for Export. `adopt()` and
  `check()` count storage too, not only memory, when they decide whether the browser holds a journal.
  Remove and delete run one at a time
  across tabs under a Web Lock (`locks`, the pack passes `navigator.locks`); the lock cannot be lost while
  the tab lives. A browser without Web Locks cannot remove or delete ("This browser cannot do this safely");
  a sync and a plain sign-out still work. While a logout is out, `<app>.sync.logging-out` holds its marker,
  and no other tab sends a logout; while a DELETE is out, `<app>.sync.deleting` holds its time. A sign-in or sign-up never waits
  before the passkey prompt (a wait can use up the reader's tap on a phone): `syncer.beforePrompt()` only
  starts this tab's pending logout. Right before `/verify`, `syncer.beforeSignIn()` waits for that logout,
  for another tab's logout (no second request meanwhile), sends a logout that is still pending, and waits
  while a DELETE runs (all of it within 30 s: one timer races every wait). A late answer from another tab
  can still sign this tab out (a cookie race): the reader signs in again, and no journal text is lost.
  `syncer.busy()` is true while a sign-out or a delete runs in this tab (`idle()` resolves after).
  `makeSave({ journal, state, gate, storage, onFail, onSaved })` gives the pack's `change(mutate)`, which
  goes through the gate and resolves true when saved. A `mutate` that returns false or null changed
  nothing: no save, and `change` resolves false (the page shows no success). A failed save (storage full)
  keeps the change in memory, for Export.
  `makeSetJournal({ journal, state, storage, onFail })` is the `setJournal` for a page that keeps its journal
  in `state.journal`. `makeSyncUi({ syncer, journal, drawWords })` gives
  `syncCard()` (offered after a draw until the reader turns sync on or says "Not now"),
  `syncSection(render, { more })` (status, Sign out, and a "More" box for the page's own controls; an open
  confirm closes when the account changes, also in another tab, and a sign-in change calls `render()` for
  the whole page; the Remove confirm names a kept journal with its counts, in `drawWords`; "Sync now", like
  the openers, is disabled while a sign-out or a delete runs, also in a section built again meanwhile, and
  while its own request runs), and
  `onSyncNews(root, render, { journalKey })` (with `journalKey`, a save in another tab re-renders too; never
  over typed text, an open confirm, or a passkey ceremony, whose box is `aria-busy`; a re-render held back by
  a ceremony runs when it ends, also when the reader cancels; its listeners go at the next `hashchange`).
  A sign-in shows the error that `adopt()` threw.
  `keptJournal()` restores the journal that "Use only this account's journal" kept aside. It acts only on
  the copy the reader saw: when its save runs and the stored text differs, it stops with "The kept journal
  changed in another tab. Look again." It removes the copy only while it is still that text. `restore()`
  resolves `{ ok, message }`. The pack supplies, in `app.js`: `makeSyncer({ app, journal, fetch, storage,
  getJournal, setJournal, reload, snapshot, wipe, locks, onChange, onDefer, onRefused, onPending })` (and
  `gateDrafts((w) => syncer.guardWrite(w), () => syncer.generation())`), where `setJournal` returns false when it could not save and
  `onChange` dispatches `SYNC_EVENT`. After a wipe (`onChange` with `wiped` here, `syncer.onWipedElsewhere(fn)`
  for the other tabs), `afterWipeDrafts()` (`core/drafts.js`) keeps every editor with text and stops the
  others; with no text on screen, the pack builds the page again (fire `hashchange`). With text, it does not,
  and says "Your unsaved text is still here; Save keeps it." Each editor writes its draft through a
  `draftWriter({ load, save, text })`. The last writer wins, with two rules: a writer from before the
  latest wipe writes nothing until the reader types again; `saved(text)` clears the draft only while it
  still holds that text. `save` returns false when storage refused it; the writer then tries the same text
  again at its next write. A save never rebuilds a page while another text box there holds typed text:
  it updates only the saved item. Only the tab
  that ran the wipe removes storage (`wipe`); the rebuild never does. `syncer.syncNow()`
  after each good save (`onSaved` of `makeSave()`); and `syncer.check()` at start, with `visibilitychange` (keepalive
  when hidden) and `online` triggers. In its views: `syncCard()` after a draw, `syncSection()` and a
  restore box (in its own words) on the Journal page, and `onSyncNews()` on every page that lists the
  journal.
- `core/search.js` + `core/search-view.js` + `scripts/core/search-index.mjs`: search by idea and by word,
  all on the reader's device. The engine is a WordPiece tokenizer, Model2Vec static token vectors, and a
  keyword bonus; a query of Han characters only scores on exact matches. The build embeds the documents
  with the same code that embeds a query. `makeSearchData()` loads the model and the index on first use
  (`sw.js` caches them; they are never precached) and tries again after a failed load. `index.json` names
  the hash of its `vecs.bin` (`vecsHash`); a pair from two builds is dropped from the cache and fetched
  once more before the page says it could not load (a request with `cache: 'reload'` passes the `sw.js`
  cache and replaces its copy). `searchPage()` is
  the page: the box, filter pills, suggestions, and results. `searchResults()` ranks every document,
  filters the ones that may show, and only then keeps the first 40, so an exact match is never cut by
  hidden ones. The `search` event carries the filter key,
  never the words, and the route drops `?q=`; it counts a search the reader made, once, and clearing the
  box stops a pending count at once. The pack supplies: the model files in `app/model/` (copy
  them byte for byte; do not re-vendor); its documents (`scripts/build-search.mjs`: one
  `{ type, key, title, body, units, snippet?, names? }` per document, written by `writeIndex()` in `npm run build`;
  `names` are the short names a reader may type alone, such as a surname or a unit's name: a query equal to
  one of them, or to the whole title, ranks that document first);
  `text/search.js` (`LABEL`, `FILTERS`, `SUGGEST`, `INTRO`, with no DOM, so a test proves every
  suggestion finds a result); a view that passes `renderResult(doc)` (where each result leads); the
  `#/search` route; and the header button (`a.search-btn`).

- `core/audio.js` + `scripts/core/vendor-audio.py`: Mandarin pronunciation, for texts in Han characters.
  `sayButton(py, char)` plays a recorded syllable (audio-cmn by Chen Wang, CC BY-SA) and falls back to the
  device's own Chinese voice. Before a sound starts, `say()` sends `SOUND_EVENT` (`app:sound`) on `window`,
  so another player can stop; it counts `say` with the character and the reading. The syllables live in
  `app/audio/` with `index.json` and `LICENSE.txt`; `sw.js` caches them on first use and never precaches
  them. The pack supplies: `py` readings in its lexicon; `python3 -I scripts/core/vendor-audio.py [app]`
  after the lexicon grows (it downloads only the syllables the lexicon uses); `charHead` in
  `configureNotes()` to put the buttons on the character sheet; and the credit on its About page. A text
  in another script does not use it.

- `core/listen.js` + `core/words.js` + `core/sw-range.js`: the Listen player. `listenRow({ kind, n, file, times,
  end, cells, onIndex, onPress })` is a play button and three speed buttons (`button.pill`). It lights each
  cell (`.now`, then `.done`) as it is spoken, pauses when a sheet opens or another sound starts (`app:sound`;
  `app:listen` lets one row play at a time), holds a screen wake lock while it plays, and sticks to the
  screen bottom while it is active. `followPage({ lineEls, lineOf, row })` keeps the spoken line on the
  screen until the reader scrolls away. `words.js` wraps the words of a line in spans (one cell per word).
  `sw-range.js` lets `sw.js` answer a `Range` request for cached audio with a 206 (seeking and replay
  offline) and drop recordings that `data/listen.json` no longer names. The pack supplies:
  `configureListen({ app, languages })`; the cells of each row in the order of the recording, checked with
  `recordingFits(rec, expected, actual)` before a row is shown (no row when the page and its text differ;
  a row that lights nothing when the recording's `seq`, the `seqHash()` of what it reads, differs from the
  page's cells); and `data/listen.json` with its files in `app/audio/listen/`.

- `scripts/core/listen-build.mjs` + `listen-ssml.mjs` + `listen-en.mjs` + `align.mjs` + `listen-check.mjs` +
  `readings-audit.mjs`: the Listen recordings. They are made once with Google Cloud and committed, so a build
  or a deploy needs no Google access. Chinese: the WaveNet voice `cmn-CN-Wavenet-B` (rate 0.8) reads SSML with
  a `<mark>` before each character, so the voice gives the time of each character. A character with more than
  one reading is read as the readings file decides (`<phoneme>`), and a recording is refused while a place has
  no decision. English: the Chirp 3 HD voice `en-US-Chirp3-HD-Callirrhoe` reads markup with no marks, so
  Speech-to-Text (`chirp_2`, us-central1) hears the words, and `alignWords()` puts each of our words on the
  word it heard. A romanized word needs an IPA entry (a custom pronunciation). Each unit gets one MP3 per
  language in `app/audio/listen/` (mono, 48 kbps, named `NN.zh.<h8>.mp3` by its own hash; `NN` has the digits
  of the largest unit) and its times in `data/listen.json`. `runListen(argv, cfg)` records (`--estimate`
  prints the cost at list price and calls no API; `--list N` shows the forced readings; `--drop N` removes a
  recording). It checks the whole command line before it reads, writes, or sends anything (an unknown
  argument or a mix of modes exits 2), holds the folder `.listen.lock.d` beside the app folder while it
  records or drops (one run at a time: mkdir is atomic; the folder holds an `owner` file with the pid, the
  start time, and a token; a run that finds the folder stops, prints the owner, and says to remove the
  folder by hand when no run is active; nothing takes a lock over; a run removes only its own lock), and
  writes no take that the check below would refuse. `listenCheckMain(argv, cfg)` checks each recording against its text and readings (in
  `npm run check`; with `--all`, every unit needs one). `readingsMain(argv, cfg)` lists the places that need
  a reading decision, with the gloss of each place, and seeds a readings file from another text's file.
  The pack supplies `scripts/listen-config.mjs`: `units`, `who(n)` (the unit's name in messages),
  `segmentsOf(n)` (its Chinese in reading order), `pauseAfter(seg)` (ms), `sectionsOf(n)` (its English: a list
  of sections, each a list of rendering lines; a section ends with `[pause long]`), the paths of the readings
  file, the English lexicon, the lexicon, and the manifest, and `gcloud: { configuration, project }`. There is
  no default configuration: the scripts throw without one, and every request sends `x-goog-user-project`. The
  pack also supplies `glossOf(n, seg, k)`, three small scripts (`build-audio.mjs` as `npm run audio`,
  `check-audio.mjs`, `list-readings.mjs`), its readings file (`scripts/audio-readings.json`: `chars`, `at`,
  `extra`, `engine`), and its English lexicon (`scripts/audio-en-lexicon.json`: word → IPA, for the romanized
  words of its renderings).

## What a text pack must provide

1. **Sources.** Pinned, public-domain inputs and a script that fetches and
   parses them (`scripts/fetch-sources.py` here). Write down what each source
   is and its license in `docs/` and on the About page.
2. **The unit.** What one page shows (a passage, a hexagram, a section) and
   its number range. Register it in `text/pack.js`.
3. **The draw.** A chance method that belongs to the text's own world, done
   faithfully with `crypto.getRandomValues` and tested for its odds
   (`text/cast.js`, `tests/hexagram.test.js`). The Tao app uses 64 sticks;
   this app uses 49 yarrow stalks or three coins. Meditations could use
   astragali or *sortes* (see `docs/TODO.md`).
4. **A binding style guide and term table** (`docs/translation-style.md`):
   one term per concept, the frames to avoid, the note kinds, the copyright
   rules.
5. **A creation brief and a checker** (`docs/creation-brief.md`,
   `scripts/check-content.mjs`, `scripts/skeleton.mjs`): writers copy the
   source text by script, never by hand, and the checker proves it.
6. **Translator profiles** (`app/data/translators.json`): the frames the
   new rendering is compared against. Quote only public-domain translations.
7. **Views**: home/draw, the unit page, browse, journal, about, how.
8. **Palette and fonts**: a new identity in `app/css/app.css` (the core reads
   only the tokens), self-hosted fonts subset to the text's script.

## Lessons carried over from the Tao app

- Content is the product. Make the depth one tap away, and keep the
  rendering quiet.
- Write the checker before the content. Parallel writers drift; a checker
  that verifies the source text, the marks, and the note kinds keeps 64 files
  consistent.
- Never let a writer type the source text. Generate the skeleton.
- Model the physical act, then compute the exact odds. A yarrow split that may
  fall anywhere with equal chance gives the wrong odds (6 at 0.83/16, not 1/16);
  a split near the middle, as a hand makes, gives the classical ones. Enumerate
  the odds exactly in a test before you trust an animation.
- Hedge excavated readings ("reported"); verify every dictionary quote
  against a pinned file.
- Paired opposites are related, not ranked: every text has its own pairs.
- Test at phone width (`scripts/dev/drive.mjs` drives headless Chrome at
  390 px; `app/phone.html` is a dev frame, never precached).
- Native `append()` prints `null`; use `h()` or `fill()`.
- Run `npm run precache` after any change under `app/`.

## Still in the Tao app only (port when needed)

Art galleries, stroke-order brushwork, and the margin notes. Each is text-agnostic in principle; move it into
`core/` when the second text needs it.
