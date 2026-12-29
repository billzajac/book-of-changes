# CLAUDE.md

Book of Changes · 易經: an interactive tool for the I Ching (Zhouyi). A reader
casts a hexagram with 49 virtual yarrow stalks (or three coins), reads a new
non-dual English rendering written from the Chinese with tap-to-open notes,
sees what the moment becomes, compares translators, answers questions, and
writes a journal. Built on the template from the Daodejing app
(`docs/template.md`). The main user reads on a phone, in Brave. Test at
phone width.

## Commands

```sh
npm run serve        # static server for app/ at http://localhost:5174
npm test             # node --test tests/*.test.js
npm run check        # content check (all files present) + core check
node scripts/check-content.mjs NN   # one hexagram file
node scripts/skeleton.mjs NN        # start a hexagram file (Chinese copied by script) and print its sources
npm run build        # text.json, lexicon.json, index.json, docs/translators.md, search index, precache
npm run dev          # wrangler dev on http://localhost:8787 with local D1 (Worker, analytics, passkey sync; vars in .dev.vars)
scripts/analytics.sh 7 [--local]   # usage report from D1 (last 7 days)
npm run sources      # refetch and reparse sources (rarely)
scripts/subset-fonts.sh             # after content changes (needs fonttools)
python3 -I scripts/core/vendor-audio.py   # syllable recordings for new lexicon readings (downloads from GitHub)
npm run audio -- --estimate --all   # Listen: what recording all 64 costs (no API call); see the Listen rule
npm run audio -- N                  # Listen: record hexagram N with Google Cloud (gcloud configuration tao)
npm run audio -- --en N             # Listen: record the English of hexagram N (add --estimate for the cost)
node scripts/check-audio.mjs [--all]   # check the recordings (part of npm run check); --all: every hexagram needs one
node scripts/list-readings.mjs [--all] # the places that need a reading decision (TSV, with the gloss of each place)
node scripts/dev/drive.mjs <url> <outdir> '<steps json>'   # headless Brave/Chromium/Chrome at 390 px (BROWSER_BIN overrides)
```

Run `npm test` and `npm run check` before you say a change is done. Run
`npm run build` after any change under `app/` or `app/data/hexagrams/`.
Opening or reloading checks for updates. A visible, untouched page can reload
once in its first three seconds. Later updates take effect on the next open or reload.

## Layout

- `app/js/core/` is text-agnostic (router, `h()`, sheet, notes, journal,
  theme, analytics client, sync client and UI, search engine and page,
  pronunciation, Listen player, brush calligraphy in `brush.js`). `scripts/check-core.mjs` enforces it. Do not
  import pack code there.
- `app/js/text/` is the I Ching pack: `hexagram.js` (trigrams, King Wen table,
  relations, `readCast`), `cast.js` (yarrow and coins), `figure.js` (SVG
  figures, trigram pictograms, Shao Yong circle), `data.js`, `identity.js`
  (`PACK` and `journalStore`, no DOM: the Worker imports it too), `sections.js`
  (the reflection lenses; what Listen reads, its pauses, and the cells it lights), `search.js` (the search page's words), `story.js` (the About page's story cards),
  `calligraphy.js` (the character each page writes with a brush: new to this app,
  not the Tao app's, except 易), `art.js` (a painting per trigram and one for the
  Journal, with credits), `pack.js`.
- `app/js/views/` one module per page: cast, hexagram, browse, trigrams,
  journal, about (its story cards in `about-story.js`), how, search;
  `picture.js` (a painting that opens larger in the sheet).
- Journal browser (`core/journal-browser.js` + `css/journal-browser.css`): search by words and
  meaning, filters, newest first; Back brings each visit its own view (`history.state.jbVisit`, from
  `journalVisit()` called before the route's first await). This core copy is canonical: the Tao app
  and Windup Tarot hold byte copies with drift tests, so change it here first and copy it on.
  The Journal page passes `text/journal-items.js` (pure adapter, tested) and draws each
  hexagram button with `hexFigure`. `views/search-data.js` is the one model loader for Search
  and the journal's meaning search.
- Brushwork: `scripts/build-strokes.mjs` (part of `npm run build`) writes
  `app/data/strokes/<hex>.json` for every hexagram name character and each page
  character, from Make Me a Hanzi `sources/raw/hanzi/graphics.txt` (git-ignored;
  copy it from the Tao app). The licence (`sources/hanzi/`) ships beside the data.
  遯 and 姤 have no stroke data; the brush font draws them.
- `app/art/` pictures. `app/art/lazy/` is never precached: the service worker
  caches each picture on first view, in a cache named by the folder's hash.
  Only public-domain pictures (a museum's CC0 photo of a public-domain work counts),
  each credited under Sources on the About page.
- `app/data/hexagrams/NN.json` one file per hexagram (shape in
  `docs/creation-brief.md`). `text.json`, `lexicon.json`, `index.json` are generated.
- `app/data/translators.json` translator profiles; `docs/translators.md` is generated from it and the hexagram files.
- `sources/zhouyi.json` (Wikisource 周易, with Ten Wings), `sources/legge.json`
  (Legge 1882: 1–31 Wikisource, 32–64 OCR, a few lines missing),
  `sources/shuowen.txt`, Unihan in `sources/raw/`, and `sources/zhengyi/NN.txt`
  (周易正義: Wang Bi's 注 marked 〔注〕…〔/注〕 and Kong Yingda's [疏], from
  Wikisource; `python3 scripts/fetch-zhengyi.py`). Check every Wang Bi or Kong
  Yingda claim against it.

## Rules

- **Translation.** `docs/translation-style.md` is binding: the non-dual frame,
  the term table (吉 "in accord", 凶 "out of accord", 貞 "holding steady",
  君子 "the cultivated one", firm/open lines), the two layers (Zhouyi vs Ten
  Wings), no added subjects.
- **Copyright.** Write new English from the Chinese. Never copy or closely
  paraphrase a modern translation (Wilhelm/Baynes, Lynn, Shaughnessy, Rutt,
  Minford, Hinton…). Describe them in our own words; quote only Legge.
- **Scholarship.** Shuowen quotes must be in `sources/shuowen.txt`; excavated
  readings are "reported".
- **Security.** CSP allows only same-origin. No inline scripts or styles, no
  `innerHTML`, no external fonts or CDNs.
- **DOM.** Build with `h()`; replace children with `fill()`. Native
  `append()`/`replaceChildren()` print `null`.
- **Journal** data lives in the reader's browser, and on the server only when
  the reader turns on sync. The export format stays backward compatible:
  `validate()` accepts old files, and new fields are optional.
- **Analytics.** `worker/pack.js` is the Wrangler entry. It calls `makeWorker()`
  from the core `worker/index.js`, which serves `./app` and answers
  `POST /api/e`. Events go to D1 `yijing-analytics` (binding `ANALYTICS_DB`,
  schema `worker/analytics-schema.sql`). The client is `app/js/core/track.js`:
  route views plus a few named actions. It never sends typed text, journal
  content, IPs, or UA strings, and it is off under DNT/GPC and on any page
  that is not https. The Worker also stores nothing (204) for a request with
  `DNT: 1` or `Sec-GPC: 1`, an `Origin` other than `ORIGIN`, or one over
  `EVENTS_LIMIT` (60 a minute per IP; without that binding it stores:
  analytics fails open). Report: `scripts/analytics.sh [days] [--local]`. A new
  event name goes into `EVENTS` in `worker/pack.js`; `tests/events.test.js`
  checks the pages against it.
- **Sync** (optional, passkey): `worker/sync.js` (core) serves `/api/auth/*`,
  `/api/session`, `/api/journal/sync`, `/api/account` from D1 `yijing-sync`
  (binding `SYNC_DB`, schema `worker/sync-schema.sql`). The server merges with
  the same `merge()` as the browser: `worker/pack.js` passes `journalStore`
  from `app/js/text/identity.js`. `lastExportAt` never leaves the device.
  Client: `app/js/core/sync.js` (single-flight sync after each save, on tab
  focus/hide, and online) and `app/js/core/sync-ui.js` (card after a cast,
  Sync section on the Journal page). Removals sync as tombstones (entries and
  casts). "Delete synced copy" sends `{ account, rev }` and deletes only while
  the server copy still has that rev; "Remove it from this browser" and the
  delete run one at a time across tabs under a Web Lock. A browser without
  Web Locks cannot remove or delete (sync and a plain sign-out still work).
  While the remove runs, a fresh `changes.sync.wiping` marker makes every
  other write wait (`syncer.guardWrite()`): a save, a draft, a cast, a
  sign-in. The write runs when the marker is gone, on the journal as it is
  then, so nothing typed is lost and nothing removed comes back. When the
  journal was removed and another account signed in meanwhile, a waiting
  write is not made: the text stays on screen and a toast says so. An
  editor (journal box, cast, Undo) passes the `syncer.stamp()` of the time
  it opened; the same check refuses its save under another account. While a
  write waits, the browser asks before the tab closes. A sync
  answer in another tab is dropped. Before a write or an upload, a tab
  reloads its journal when WIPED or the account changed (`revive()`; also on
  `pageshow` from the back-forward cache, which reloads only then). Every
  load from storage notes its account (`syncer.reloadJournal()`). After a
  wipe, an editor with typed text keeps it (`core/drafts.js`); every draft
  writes again when the reader types. For drafts, the last writer wins.
  A box saves its draft until the next page shows (`releaseGone()`, called by the router), not until `hashchange`.
  Restore of the kept journal stops when that copy changed in another tab. A sign-in never waits before the
  passkey prompt; right before `/verify` it waits for a logout or DELETE
  that is out (`beforeSignIn()`, 30 s at most). Only a logout and a delete
  that worked clear the cookie; only `GET /api/session` sends a refreshed
  one. A late answer from another tab can still sign this tab out: sign in
  again; no journal text is lost. The session cookie is
  `__Host-changes_s`. Never log or echo journal text. Rate-limit namespace ids
  4201–4204 belong to this app on the Cloudflare account (4204 is
  `EVENTS_LIMIT`, analytics); without a sync rate-limit binding the sync
  routes answer 503 (fail closed), except on localhost. `npm run dev` is the
  only way to test passkeys locally (`.dev.vars`: `RP_ID=localhost`,
  `ORIGIN=http://localhost:8787`).
- **Search** (`#/search`, the magnifier in the header) runs in the browser:
  `app/js/core/search.js` (BERT WordPiece + mean of 4-bit static token vectors
  from `app/model/`, copied byte for byte from the Tao app: Model2Vec
  potion-retrieval-32M, MIT) plus a keyword bonus. A query of Han characters
  only scores on exact matches. Results with a query word in them show
  first. Results with no query word in them (meaning only) follow under
  "Close in meaning" (`visibleResults` in `core/search-view.js`: at least
  `MEANING_MIN` 0.15, within 80 % of the best one or 0.2 and within 60 %,
  at most `MEANING_MAX` 12, only in places the word matches leave, and
  never a doc in Chinese only). They show only when the query has a word the
  model knows (`knowsAWord`: a whole token, or 2-3 pieces of 3+ letters; a
  made-up word splits into short pieces). A query equal to a document's whole title or
  one of its `names` (a hexagram's Chinese or English name; a translator's
  name or surname) ranks that document first. `scripts/build-search.mjs` (part of
  `npm run build`) lists every hexagram, line, note, reflection, question,
  translator reading, and translator profile, and the Chinese of each
  judgment, image, and line (titled 卦辭, 大象, or the line label, never in
  English, so an English query does not bring them up). The story of
  each character (`#/h/N?c=字` opens it over a page that holds the character), Legge (`#/h/N?t=legge` opens it
  unfolded) and the parts of About and How, with their folded rows, people and why? sheets (`?why=ID`, `views/linked-sheet.js`), have string keys, so chapter search
  leaves them out and word search finds them. The page sections come from the page itself: `scripts/page-docs.mjs`
  builds the view in jsdom and splits it at its headings and its folds, and `text/page-place.js` finds, opens and focuses
  the place an address names. A card that shows one text at a time lists its texts in `TAPS`. Not searchable: the
  "Try it" tools (`data-no-find`), and the compass places in a trigram's sheet. After a change to About and How, run `npm run build`; `tests/page-docs.test.js` and
  `tests/library-export.test.js` fail until then.
  `scripts/core/search-index.mjs`
  embeds them into `app/data/search/` with the same code that embeds a query.
  `tests/core/fixtures/wordpiece.json` pins tokenizer parity. `index.json`
  names the hash of its `vecs.bin` (`vecsHash`): the page refuses a pair from
  two builds and fetches both files from the server once more. Other open tabs keep their cached pairs. The page is
  `core/search-view.js` with this app's words in `text/search.js` and its links
  in `views/search.js`; a line result opens `#/h/N?l=P` at that line. Model and
  index are cached on first use by `sw.js`, never precached. Rebuild the index
  after content changes. A search query never reaches analytics: the route
  drops `?q=`, and the `search` event carries only the filter.
- **Chapter search** (`app/js/core/deep.js`, opt-in): after the reader taps
  Download (about 37 MB, once; `localStorage` `search.deep`), a question in
  everyday words is answered by chapter. BGE-small-en-v1.5 (int8 ONNX,
  onnxruntime-web 1.23.2, wasm, one thread; CSP `'wasm-unsafe-eval'`) encodes
  the query; each chapter scores the mean of its 3 best docs against
  `app/data/search/deep.bin` (`scripts/core/deep-index.mjs`, same code in
  Node). `routeDeep` keeps quotes, names, one-keyword, and Chinese queries on
  word search, and any filter but "All" too. An off-topic filter (direction
  in `app/model/bge/manifest.json`, cut-off in `deep.json`, from
  `scripts/core/deep-calibration.json`) shows nothing for a question such as
  a password reset. `scripts/core/vendor-bge.mjs` makes the git-ignored model
  chunks and `app/ort/` from the pinned Hugging Face revision and npm package
  (SHA-256 checked; CI runs it); `--manifest` rewrites the committed manifest.
  `sw.js` keeps them in their own cache (`BGE_VERSION`). `deep.json`
  `enabled:false` turns it off (it survives a rebuild). The Library eval
  (`npm run eval -- --check` in ../library) calls `searchDeep()`.
- **Pronunciation**: `app/audio/<syllable>.mp3` (audio-cmn by Chen Wang, CC BY-SA;
  `app/audio/LICENSE.txt`) for the readings in the lexicon. `python3 -I
  scripts/core/vendor-audio.py` adds new ones and rewrites `app/audio/index.json`;
  run it after the lexicon grows. `app/js/core/audio.js` maps pinyin to a file
  (the same rule as the script), falls back to the device's Chinese voice, and
  sends `app:sound` before a sound starts. The character sheet shows one button
  per reading (`charHead` in `text/pack.js`). `sw.js` caches the syllables on
  first use; they are never precached.
- **Listen** (recordings): made once with Google Cloud and committed, so a build
  or a deploy needs no Google access. Always use the gcloud configuration `tao`
  (project `tao-of-power`, the same as the Tao app), never the default one.
  `scripts/listen-config.mjs` sets both, and every request sends
  `x-goog-user-project: tao-of-power`; the core scripts refuse to run without
  them. Chinese voice: `cmn-CN-Wavenet-B`, rate 0.8, a `<mark>` before each
  character. It reads the judgment, the image, then each line's label and text
  (`listenSegments` in `text/sections.js`), with 700 ms after each section and
  line and 250 ms after a label. English voice: `en-US-Chirp3-HD-Callirrhoe`,
  rate 1.0, markup input; it reads the renderings of the judgment, the image,
  and each line (`listenSections`), with `[pause long]` between them, and
  Speech-to-Text (`chirp_2`, us-central1) times the words. A romanized name in a
  rendering (Di Yi, Kang, geng) needs an IPA entry in
  `scripts/audio-en-lexicon.json`; `tests/listen-pack.test.js` lists any that is
  missing. A character with more than one reading needs a
  decision in `scripts/audio-readings.json` (`chars` for every place, an `at`
  entry `"N:seg:k": { ch, py, ctx }` for a place that differs, `extra` for a
  reading the lexicon lacks, with `why`; `engine` is 一 and 不). `node
  scripts/list-readings.mjs` lists the open places; a recording is refused
  while one is open. Run `npm run audio -- --estimate --all` before a large run;
  stop and ask Billy when it is over US$10. A recording or `--drop` run holds
  the folder `.listen.lock.d` (repo root, git-ignored, made with mkdir): one
  run at a time. Nothing takes a lock over: after a crash, the next run
  prints the owner; remove the folder by hand; a bad command
  line exits 2 before any file or API is touched. Recordings: `app/audio/listen/`,
  times in `app/data/listen.json`. The hexagram page shows a Chinese and an
  English Listen row after the lines. A row shows only when the page's
  characters or words equal what was recorded (`expectedChars`,
  `expectedWords` in `text/sections.js`); if not, the console says
  `hexagram N: page and recording disagree`. Each entry's `seq` (the hash
  of the characters or words it reads, `seqHash` in `core/markup.js`) must
  also equal the hash of the page's cells; if not, the row plays but lights
  nothing. `node scripts/check-audio.mjs` fails when a
  text or a reading changed after its recording: record it again
  (`npm run audio -- N`) or drop it (`npm run audio -- --drop N`). It also fails
  on a missing `seq`: `npm run audio -- N` on an up-to-date recording writes
  only the `seq`, with no API call.
- **Trail** (`app/js/core/trail.js`, the same bytes in the Tao app and the Library;
  drift tests there). A tapped link, note phrase, or character (`TARGETS`) blinks; a
  drawer or page it opens shows 340 ms later, after two quick pulses (none for a keyboard or reduced motion); a return blinks three slow pulses.
  No click is stopped or replayed: the wait is in `openSheet` and `route()`. A drawer
  level slides in from the right; Back slides the old level in from the left (no slide
  after a finger swipe), at its old scroll, and blinks and focuses what was tapped.
  Close blinks and focuses the page element that opened the drawer
  (`closeAll({ leaving: true })` skips that: the router and "Read more"). Before a link
  leaves a page, `leave()` writes `trail: { y, rec }` into `history.state`; Back with
  a real hashchange to that page brings the link back to its old height (`makeReturns`,
  `bringBack`; `scrollSoon` gives way while it runs). A code that awaits before
  `openSheet` reads `takeTap()` first and passes it as `origin` (else `openSheet`
  claims the last tap of the past 2 s, `claimTap`); a late origin from another page
  (`pageOf()`) opens nothing. `RECORDS` (links and every button) is what a return can
  find; `TARGETS` is what blinks on a tap (other drawer openers blink when the drawer
  opens). `history.state` fields: `sheet` (sheet.js), `trail: { y, rec, at }` (the
  link left by), `here`/`hereAt` (the scroll, noted when a scroll settles, the page
  hides, or a link leaves), `searchFilter`. `returnPlace()` takes the newer of
  `trail` and `here`: a reload, Back from another site, and Back to a page left by
  code use it too. Writers of `history.state` keep the fields they do not own.
  `scrollRestoration` is manual. `openSheet({ focus })` names what gets focus when the
  first level shows. `scripts/dev/drive.mjs` has trusted `tap` and failing `assert`
  steps for this.
- **Build in the footer** (`app/js/core/build-stamp.js`, the same bytes in the Tao app and
  the Library): CI writes `app/build.json` (`{ sha }`, git-ignored, never precached) before
  `wrangler deploy`; the footer links that commit. Locally there is none, so no build shows.
- **Template.** The list of future texts is in `docs/TODO.md` (Meditations is next).
