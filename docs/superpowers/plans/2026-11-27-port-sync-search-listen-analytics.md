# Port Sync, Search, Listen, and Analytics into the Core — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Move four Tao app features into the text-agnostic core: passkey journal sync, in-browser search, Listen audio, and anonymous analytics. Then wire them into the I Ching pack.

**Architecture:** The core gets factories and `configure*()` calls, like `makeJournal()` and `configureNotes()` today. The pack calls them with its own values. The Worker follows the same rule: `worker/index.js` (core) exports `makeWorker(cfg)`, and `worker/pack.js` (pack, the Wrangler entry) calls it. Build scripts split into libraries in `scripts/core/` and small pack scripts in `scripts/`. `scripts/check-core.mjs` grows to cover every core file, so no I Ching or Tao name can enter the core.

**Tech Stack:** Plain ES modules, no bundler, no framework. Node 22 `node:test` (Node ≥ 22.13 for `node:sqlite`; this machine has 22.23.4). Cloudflare Workers with static assets and D1. `@simplewebauthn/server` 14.1.0. Wrangler 4.168.0. Google Cloud Text-to-Speech and Speech-to-Text v2. ffmpeg (`/opt/homebrew/bin/ffmpeg`). Model2Vec `potion-r29k-256-q4` (MIT).

**Spec:** The brief of 2026-11-27, summarized under "Design calls" below. The Tao designs travel with it: `$TAO/docs/superpowers/specs/2026-11-24-listen-design.md` and `$TAO/docs/superpowers/specs/2026-11-25-passkey-sync-design.md`. The core and pack split is `docs/template.md`.

## Global Constraints

- The CSP in `app/index.html` stays exactly: `default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'none'`. Do not port the Cloudflare Web Analytics beacon.
- No inline scripts or styles. No `innerHTML`. Build DOM with `h()` and `fill()` from `core/ui.js`.
- Journal export format stays backward compatible. `validate()` accepts old files. New fields are optional.
- D1 databases: `yijing-analytics` (binding `ANALYTICS_DB`) and `yijing-sync` (binding `SYNC_DB`). Create them with `npx wrangler d1 create`.
- Passkeys: `RP_ID` `yijing.tensor.group`, `ORIGIN` `https://yijing.tensor.group`. `.dev.vars` (not committed): `RP_ID=localhost`, `ORIGIN=http://localhost:8787`.
- Rate-limit namespace ids: `4201` (AUTH_LIMIT 20/60 s), `4202` (SYNC_LIMIT 60/60 s), `4203` (SIGNUP_LIMIT 3/60 s). The Tao app uses 4101–4103.
- Google Cloud: always `gcloud --configuration=tao` (project `tao-of-power`). Every REST call sends `x-goog-user-project: tao-of-power`. Never use the default (komyun) configuration.
- Chinese voice: `cmn-CN-Wavenet-B`, `speakingRate` 0.8, LINEAR16, SSML `<mark>` per character, endpoint `v1beta1/text:synthesize` with `enableTimePointing: ['SSML_MARK']`.
- English voice: `en-US-Chirp3-HD-Callirrhoe`, `speakingRate` 1.0, LINEAR16, `markup` input, endpoint `v1/text:synthesize`. Word times: Speech-to-Text v2 `chirp_2`, `us-central1`, `enableWordTimeOffsets`, `alignBias` 0.066 s.
- MP3: mono, 48 kbps, `libmp3lame`. File names `NN.<zh|en>.<8 hex of sha256>.mp3` in `app/audio/listen/`.
- Search model: copy `$TAO/app/model/potion-r29k-256-q4.{bin,json}` byte for byte. Do not re-vendor.
- Model, search index, syllable audio, and Listen recordings are cached on first use. They are never precached.
- Analytics never sends typed text, journal content, IPs, or user-agent strings. It is off under DNT, GPC, and on any page that is not `https:`.
- Storage keys start with `changes.` (from `PACK.app`). Cache names start with `changes-` (from `<html data-app>`). The session cookie is `__Host-changes_s`.
- Test at phone width with `node scripts/dev/drive.mjs` (390 px). Expected `scrollWidth 390 (viewport 390)` and no `EXCEPTION` line.
- Core tests live in `tests/core/` and use a test app (`app: 'test'`), so they travel with the core.
- Commit messages describe the why. No co-author trailers.

## Review Focus

1. **An old journal export** (no `app`, no `draws`, no `tombstones`) must still import and sync. Test: Task 3, `an old export with no app, draws, or tombstones still validates and syncs`.
2. **A search query must never leave the device.** The route `#/search?q=…` must reach analytics as `/search`, and the search event carries the filter only. Tests: Task 2, `routeOf drops the query`; Task 6, `the search event carries the filter, never the query`.
3. **A hexagram edited after its recording** must not light the wrong words. Tests: Task 9 and Task 11 `changed text gives the exact message` (check), Task 8 `sameSequence`, Task 12 `the page reads what was recorded`.
4. **Seeking or replay of cached audio offline on a phone** needs a `206` from the cache. Tests: Task 8, the `sw-range` tests.
5. **A cached `GET /api/session`** would freeze the sync state, and a precached file that the deploy leaves out breaks the service-worker install (this happens on the live site now: `.assetsignore` is precached and returns 404). Tests: Task 1, `sw.js never answers /api/` and `files the deploy leaves out are not precached`.

---

## Design calls

### Fixed by the brief (do not reopen)

- Core browser files: `app/js/core/{track,sync,sync-ui,search,listen,audio}.js`. This plan adds `search-view.js`, `words.js`, and `sw-range.js` (reasons below).
- `worker/` is core: `index.js` (routes), `sync.js`, `analytics.js`. The pack passes in what the core needs through config functions.
- Generic build code goes to `scripts/core/`. Small pack scripts supply the I Ching parts.
- `docs/template.md` moves the four features from "Still in the Tao app only" to "What the core gives you", with what a pack must supply.
- UI follows the Yijing look: tokens from `app/css/app.css`, core UI rules in `app/css/core.css`. Search gets `#/search` and a header entry. Listen shows on the hexagram page. The sync card shows after a cast; the Sync section is on the Journal page.
- Order: analytics, sync, search, Listen. The full recording run is the last step before deploy.

### Made by this plan

1. **Worker entry is a pack file.** `worker/pack.js` is the Wrangler `main`. It calls `makeWorker(cfg)` from `worker/index.js`. Reason: the pack calls the core, as in the browser.
2. **A DOM-free pack identity.** `app/js/text/identity.js` holds `PACK`, `isUnit`, `sanitizeDraw`, and `journalStore`. The browser and the Worker import the same object, so the server runs the same `validate()` and `merge()` as the browser.
3. **Generic binding names.** `ANALYTICS_DB` and `SYNC_DB`. Only the database names are per app.
4. **Fixed in-page event names**: `app:sound`, `app:listen`, `app:sync`. They live on `window` in one page. They are not storage, so they cannot collide with another app.
5. **Search splits in two.** `core/search.js` is the engine (pure, used by the browser and the build). `core/search-view.js` is the generic page. Reason: the build and the tests import the engine without page code.
6. **Listen reads one recording per hexagram per language.** Chinese reads the judgment, the image, then each line's label and text (`初九` + `潛龍勿用。`), as the text is recited. English reads the renderings of the judgment, the image, and the lines. Pauses: 700 ms after the judgment, the image, and each line text; 250 ms after a label; `[pause long]` between English sections. The hexagram name is not read before the judgment, because some judgments start with it (12: `否之匪人`).
7. **Recordings go to `app/audio/listen/`** (the Tao app uses `audio/passages/`).
8. **The `cast` event carries the method:** detail `yarrow 14` or `coins 14`. There is no separate method event.
9. **Core toggle buttons use class `pill`.** In this app `.chip` is a small label style, so core UI must not reuse it.
10. **Search links a line result to `#/h/N?l=P`**, and the hexagram page scrolls to that line.
11. **`check-audio` checks only recorded hexagrams** unless it gets `--all`. The deploy task runs it with `--all`.
12. **`words.js` and `sw-range.js` become core** (Listen needs them). The Tao column follow (`followTarget`, `followAllowed`) stays in the Tao app: this app has no scrolling column.

### The journal: the Tao app and the core, side by side

- **The same in both:** the entry and draw shapes (`unit` here, `passage` there), the `after()` clock rule, and the merge (the newest edit wins, a tie goes by text, tombstones remove, a newer edit revives). `lastExportAt` stays on the device.
- **Only in the core:** every journal has `app`; `validate()` refuses another app's file; the pack's `sanitizeDraw` drops draw fields it cannot trust; `remove(j, id)` removes an entry or a draw.
- **Only in the Tao app, and needed for sync:** `syncCore`, `sameCore`, `snapshot`. Task 3 adds them to the core. `syncCore` keeps `app`, so a stored copy names its app.
- **Only in the Tao app, not needed here:** `replaceJournal` (no Replace import here), `deleteDraw` (`remove()` covers draws), the margin `at` field, question drafts.
- **`lastExportAt` in `merge()`:** the Tao app takes `local ?? newest(local, incoming)`; the core takes `local ?? incoming`. The results are equal: when `local` is null, only `incoming` is left.
- **One code path:** the Worker calls the pack's `journalStore` (Design call 2). The browser and the server run one `validate()` and one `merge()`.

### Tao names and their replacements

| Tao file | Tao value | Here |
|---|---|---|
| `worker/index.js` | `env.tao_analytics`; Tao `EVENTS` | `env.ANALYTICS_DB`; `EVENTS` in `worker/pack.js` |
| `worker/sync.js` | `env.tao_sync`, `'__Host-tao_s'`, `'Tao Te Ching · Tao of Power'`, label `Tao journal · …`, imports from `../app/js/journal.js` | `env.SYNC_DB`; `makeSyncApi({ journal, rpName, accountLabel, cookie })` with `'__Host-changes_s'`, `'Book of Changes · 易經'`, `'Book of Changes journal'`, `journalStore` |
| `wrangler.jsonc` | `tao-analytics`, `tao-sync`, `tao.tensor.group`, ids 4101–4103 | `yijing-analytics`, `yijing-sync`, `yijing.tensor.group`, ids 4201–4203 |
| `worker/schema.sql`, `worker/sync-schema.sql` | comments name `tao.tensor.group` and `Tao journal` | `worker/analytics-schema.sql`, `worker/sync-schema.sql`, generic comments |
| `package.json` `dev` | `tao-sync` | `yijing-sync` and `yijing-analytics` |
| `scripts/analytics.sh` | `tao-analytics`, `/p/%`, `ev='draw'` "Passages drawn" | `scripts/core/analytics-lib.sh` (database and unit prefix as arguments) + pack `scripts/analytics.sh` (`/h/`, `ev='cast'`) |
| `app/js/track.js` | `tao.vid`, `tao.sid` | `${app}.vid`, `${app}.sid` via `configureTrack({ app })` |
| `app/js/journal.js` | `tao.journal.v1`, `tao.journal.snapshot`, `tao.draft.NN`, `passage`, 1–81, `tao-journal-…json` | core `makeJournal` keys (`${app}.journal.v1`, `${app}.draft.N`, `unit`, `isUnit`, `${app}-journal-…`) + new `${app}.journal.snapshot` |
| `app/js/sync.js` | `tao.sync`, `tao.sync.last`, `tao.sync.dismissed`, `tao.sync.logout` | `syncKeys(app)` |
| `app/js/app.js` | `'tao:sync'`; wipe of keys starting `tao.draft` | `SYNC_EVENT`; `journalStore.wipeLocal()` |
| `app/js/views/sync-ui.js` | `import { syncer } from '../app.js'`; `'tao:sync'`; `btn red`; `p.backup` | `makeSyncUi({ syncer })`; `SYNC_EVENT`; `btn danger`; `p.sync-warn` |
| `app/js/listen.js` | `tao-listen-rate-<kind>`, old key `tao-listen-rate`, `'tao:sound'`, `'tao:listen'`, `chip` | `${app}.listen.rate.<kind>` via `configureListen({ app })`; old key dropped; `SOUND_EVENT`, `LISTEN_EVENT`; `pill` |
| `app/js/audio.js` | `'tao:sound'` | `SOUND_EVENT = 'app:sound'` |
| `app/js/sw-range.js` | `globalThis.taoRange`; `listenKeep` reads `zh`, `en` only | `globalThis.swRange`; `listenKeep` reads every language block |
| `app/sw.js` | `tao-*` caches, `tao-listen`, `/art/`, `/audio/passages/` | `${APP}-*`, `${APP}-listen`, `/audio/listen/`; `APP` comes from the generated block |
| `scripts/build-precache.mjs` | `LAZY` with `art/`; `hashDir('audio', ['passages'])` | `LAZY = ['model/', 'data/search/', 'audio/']`; `hashDir('audio', ['listen'])`; `APP` from `index.html` |
| `scripts/build-audio.mjs` | `audio/passages/`, `data/passages/NN.json`, `segmentsFor`, `passage N`, hard-coded gcloud configuration and project | `scripts/core/listen-build.mjs` `runListen(argv, cfg)`; pack `scripts/listen-config.mjs` |
| `scripts/lib/align.mjs` | `STT_ENDPOINT` with `projects/tao-of-power` | `sttEndpoint(project)` |
| `scripts/lib/listen-ssml.mjs`, `scripts/check-audio.mjs` | messages `passage N`, `Passage N` | `who(n)` from the pack (`hexagram N`) |
| `scripts/build-search.mjs`, `app/js/views/search.js` | Tao document types, `passages` field, `#/p/N`, `№ N`, Tao filters and suggestions | `scripts/core/search-index.mjs` + pack `scripts/build-search.mjs`; field `units`; `#/h/N`; `text/search.js` |
| `scripts/vendor-audio.py` | User-Agent `TaoAudioVendor/1.0` | `scripts/core/vendor-audio.py`, User-Agent `AudioVendor/1.0` |

Storage, caches, and cookie in this app (none overlaps a Tao name): `changes.journal.v1`, `changes.draft.N`, `changes.method`, `changes.theme` (all exist now); new `changes.journal.snapshot`, `changes.sync`, `changes.sync.last`, `changes.sync.dismissed`, `changes.sync.logout`, `changes.vid` (localStorage), `changes.sid` (sessionStorage), `changes.listen.rate.zh`, `changes.listen.rate.en`; caches `changes-<VERSION>`, `changes-model-<v>`, `changes-search-<v>`, `changes-audio-<v>`, `changes-listen`; cookie `__Host-changes_s`. No IndexedDB.

---

## Before you start

- Use a worktree (superpowers:using-git-worktrees). Suggested: branch `port-core-features`, folder `/Users/billyz/code/book-of-changes-port`.
- In the worktree, link the ignored raw sources. `npm run build` reads `sources/raw/unihan/Unihan_Readings.txt`:
  `ln -s /Users/billyz/code/book-of-changes/sources/raw sources/raw`
- Run `npm install`.
- In this plan, `$BOC` is the worktree root and `$TAO` is `/Users/billyz/code/tao-of-power`. Read `$TAO`. Never change it. Agent shells reset their folder, so use absolute paths or `cd "$BOC" && …`.
- `$SHOTS` is any scratch folder for screenshots.
- Baseline: `npm test`, `npm run check`, and `npm run build` pass before Task 1.
- Read first: `CLAUDE.md`, `docs/template.md`, `docs/creation-brief.md`, `$TAO/CLAUDE.md`.

**Verify (V)** — run at the end of every task:

```sh
npm test                      # expect "# fail 0"
npm run check                 # expect "OK: 64 hexagram file(s)." and "core OK: text-agnostic, no innerHTML."
                              # (from Task 9 also "audio check: ok" or "no recordings")
node scripts/check-core.mjs   # expect "core OK: text-agnostic, no innerHTML."
npm run build                 # expect no error; last line "precache <12 hex>: <n> files (app changes)"
```

**Phone check (P)** — static pages: start `npm run serve` (port 5174) in the background. Worker pages: start `npm run dev` (port 8787) in the background. Then run `node scripts/dev/drive.mjs '<url>' "$SHOTS" '<steps>'`. Read every screenshot. Stop the server after.

---

### Task 1: The core boundary covers every core file

**Files:**
- Modify: `scripts/check-core.mjs` (whole file)
- Modify: `scripts/build-precache.mjs` (whole file)
- Modify: `app/sw.js` (everything after `// </precache>`)
- Modify: `app/js/core/journal.js:2` and `:25` (comments that name a text: "the Tao app", `e.g. "changes"` → `e.g. "myapp"`)
- Modify: `package.json` (`"test": "node --test tests/*.test.js tests/core/*.test.js"`)
- Modify: `docs/template.md` (the split table)
- Test: `tests/core/check-core.test.js`, `tests/core/precache.test.js`

**Interfaces:**
- Produces (`scripts/check-core.mjs`): `CORE: RegExp[]`, `isCore(path: string): boolean`, `checkCore(files: {path, src}[], { app }): string[]` (each problem is `"<path>: <reason>"`), `repoFiles(root: URL): {path, src}[]` (every core file and every `app/js/**/*.js`). Run directly, it prints the problems, then `core OK: text-agnostic, no innerHTML.` or `<n> core problem(s).`, and exits 0 or 1.
- Produces (`scripts/build-precache.mjs`): `LAZY = ['model/', 'data/search/', 'audio/']`, `readApp(indexHtml: string): string` (the `data-app` value; throws when it is missing), `listFiles(dir?): string[]`, `precacheBlock({ app, version, model, search, audio, files }): string`, `build(): { app, version, files }`. Guard the CLI with `process.argv[1] === fileURLToPath(import.meta.url)`, so `check-core.mjs` can import `readApp`.
- Produces (`app/sw.js` block): `APP`, `VERSION` (12 hex), `MODEL_VERSION`, `SEARCH_VERSION`, `AUDIO_VERSION` (8 hex each), `FILES`.

Rules for `checkCore` (copy these values):
- `CORE` paths: `^app/js/core/.+\.js$`, `^app/css/core\.css$`, `^app/sw\.js$`, `^worker/(index|sync|analytics)\.js$`, `^worker/[\w-]+\.sql$`, `^scripts/(check-core|build-precache)\.mjs$`, `^scripts/core/.+\.(mjs|js|sh|py)$`, `^tests/core/.+\.js$`.
- Word rules, for core files except `scripts/check-core.mjs` and `tests/core/check-core.test.js`: `/\bhexagram\b/i`, `/\byarrow\b/i`, `/\btrigram\b/i`, `/易|卦/`, `/\btao\b/i`, `/tao_/i`, `/tensor\.group/i`, and the pack's app id in a quoted string: ``new RegExp(`['"\`]${app}[-.:_'"\`]`)``.
- Import rule, for core files: every relative specifier in `from '…'`, `import('…')`, and `importScripts('…')` resolves to a core file. Resolve `importScripts` against `app/`. Bare package names and `node:` modules pass.
- innerHTML rule, for every `app/js/**/*.js`: `/\.innerHTML\s*=|insertAdjacentHTML|outerHTML\s*=/`.

- [ ] **Step 1: Write the failing tests** in `tests/core/check-core.test.js`:

```js
const one = (path, src) => checkCore([{ path, src }], { app: 'changes' });
test('a core file that imports the pack fails', () => {
  assert.equal(one('app/js/core/a.js', "import { PACK } from '../text/pack.js';").length, 1);
});
test('a core file that names the text fails', () => {
  assert.equal(one('app/js/core/a.js', '// one hexagram').length, 1);
  assert.equal(one('app/js/core/a.js', "const c = '易';").length, 1);
});
test('names left over from the Tao app fail', () => {
  for (const src of ["const k = 'tao.vid';", 'env.tao_sync', "const c = '__Host-tao_s';", "const o = 'https://tao.tensor.group';"]) assert.ok(one('worker/sync.js', src).length >= 1, src);
});
test("the pack's app id in a quoted core string fails", () => {
  assert.equal(one('app/sw.js', 'const CACHE = `changes-${VERSION}`;').length, 1);
  assert.equal(one('app/sw.js', '// changes in the list').length, 0);
});
test('core worker and script files import core files only', () => {
  assert.equal(one('worker/sync.js', "import x from './pack.js';").length, 1);
  assert.equal(one('worker/index.js', "import { makeSyncApi } from './sync.js';").length, 0);
  assert.equal(one('scripts/core/a.mjs', "import { embed } from '../../app/js/core/search.js';").length, 0);
  assert.equal(one('scripts/core/a.mjs', "import x from '../build-search.mjs';").length, 1);
  assert.equal(one('scripts/core/a.mjs', "import x from '../../app/js/text/sections.js';").length, 1);
});
test('innerHTML anywhere under app/js fails', () => {
  assert.equal(one('app/js/views/x.js', 'el.innerHTML = s;').length, 1);
});
test('the repository passes', () => {
  const root = new URL('../../', import.meta.url);
  const app = readApp(readFileSync(new URL('app/index.html', root), 'utf8'));
  assert.deepEqual(checkCore(repoFiles(root), { app }), []);
});
```

`tests/core/precache.test.js`:

```js
test('lazy folders, dotfiles, sw.js, index.html, and the phone frame are not precached', ...);
  // listFiles(): no entry starts with a LAZY folder; no basename starts with '.'; none of sw.js, index.html, phone.html, phone.js
test('files the deploy leaves out are not precached', ...);
  // every non-empty line of app/.assetsignore is absent from listFiles()
test('readApp reads data-app and refuses a page without it', ...);
  // readApp('<html lang="en" data-app="changes">') === 'changes'; assert.throws(() => readApp('<html>'))
test('the block names the app, the versions, and the files', ...);
  // precacheBlock({ app: 'x', version: 'v', model: 'm', search: 's', audio: 'a', files: ['./'] }) starts with '// <precache>',
  // ends with '// </precache>', and includes "const APP = 'x';", "const MODEL_VERSION = 'm';", "const FILES = ["
test('sw.js never answers /api/ and names caches by APP only', ...);
  // src matches /if \(url\.pathname\.startsWith\('\/api\/'\)\) return;/ and /`\$\{APP\}-\$\{VERSION\}`/,
  // and src does not include readApp(indexHtml) + '-' (build that string at run time: a quoted app id in a core test fails check-core)
```

- [ ] **Step 2: Run** `node --test tests/core/check-core.test.js tests/core/precache.test.js`. Expected: FAIL (`checkCore` and `listFiles` are not exported).
- [ ] **Step 3: Rewrite `scripts/check-core.mjs`** to the interface and rules above.
- [ ] **Step 4: Rewrite `scripts/build-precache.mjs`.** Port `$TAO/scripts/build-precache.mjs` (`hashDir`, `listFiles`, `build`). Keep this app's `SKIP` (`sw.js`, `index.html`, `phone.html`, `phone.js`, `icons/src/`). Skip every name that starts with `.`. Version = first 12 hex of sha256 over `index.html` and every listed file (name and bytes). `MODEL_VERSION = hashDir('model')`, `SEARCH_VERSION = hashDir('data/search')`, `AUDIO_VERSION = hashDir('audio', ['listen'])`. `APP = readApp(app/index.html)`. `FILES = ['./', ...files]`. Print `precache <version>: <n> files (app <app>)`.
- [ ] **Step 5: Rewrite the code after the markers in `app/sw.js`.** Port the structure of `$TAO/app/sw.js` without art and without Range answers (Task 8 adds them). Caches: `CACHE = `${APP}-${VERSION}``, `MODEL_CACHE`, `SEARCH_CACHE`, `AUDIO_CACHE` (`${APP}-model-${MODEL_VERSION}` and so on). `LAZY = [['/model/', MODEL_CACHE], ['/data/search/', SEARCH_CACHE], ['/audio/', AUDIO_CACHE]]`. Fetch order: only GET; only same origin; `if (url.pathname.startsWith('/api/')) return;`; a lazy path → match in its cache, else fetch and `event.waitUntil(c.put(req, res.clone()).catch(() => {}))` when `res.ok` (a `206` cannot be stored; Task 8 fixes audio); else this app's current precache logic (the `./` key for paths that end in `/`, `ignoreSearch`, network, then `./` offline). Activate deletes every cache that starts with `${APP}-` and is not current. Keep install and the `skipWaiting` message as they are.
- [ ] **Step 6: Fix the two comments** in `app/js/core/journal.js`, and change the `test` script in `package.json`.
- [ ] **Step 7: Run** `npm run precache`. Expected: `precache <12 hex>: <n> files (app changes)`. Then check that `app/sw.js` no longer lists `.assetsignore`.
- [ ] **Step 8: Run the tests.** Expected: PASS.
- [ ] **Step 9: Update the split table in `docs/template.md`.** Core row: add `worker/index.js`, `worker/sync.js`, `worker/analytics.js`, `worker/*.sql`, `scripts/core/`, `tests/core/`. Pack row: add `worker/pack.js`, `wrangler.jsonc`. Say that `check-core.mjs` scans all of them.
- [ ] **Step 10: Run V.**
- [ ] **Step 11: Commit.** `git add -A scripts/check-core.mjs scripts/build-precache.mjs app/sw.js app/js/core/journal.js package.json docs/template.md tests/core && git commit -m "Core: check-core covers every core file; sw.js names caches by the app id and stops precaching .assetsignore"`

---

### Task 2: Anonymous analytics

**Files:**
- Create: `app/js/core/track.js` (port of `$TAO/app/js/track.js`)
- Create: `worker/analytics.js` (port of `record()` and `device()` in `$TAO/worker/index.js`)
- Create: `worker/analytics-schema.sql` (port of `$TAO/worker/schema.sql`, generic first comment)
- Modify: `worker/index.js` (becomes the core router)
- Create: `worker/pack.js` (the Wrangler entry)
- Modify: `wrangler.jsonc` (`main`, `d1_databases`)
- Modify: `app/js/text/pack.js`, `app/js/app.js`, `app/js/views/cast.js`, `app/js/views/hexagram.js`, `app/js/views/journal.js`, `app/js/views/about.js`
- Create: `scripts/core/analytics-lib.sh`, `scripts/analytics.sh` (pack)
- Modify: `package.json` (`dev` script)
- Create: `tests/core/helpers/fake-d1.js` (copy of `$TAO/tests/helpers/fake-d1.js`)
- Test: `tests/core/track.test.js`, `tests/core/analytics-worker.test.js`, `tests/events.test.js`
- Modify: `docs/template.md`, `CLAUDE.md`

**Interfaces:**
- Produces (`app/js/core/track.js`):
  - `configureTrack({ app, env, transport, local, session })`. Only `app` is required. Missing values come from the browser: `env = { gpc: navigator.globalPrivacyControl === true, dnt: navigator.doNotTrack, protocol: location.protocol, standalone }`, `transport` = `sendBeacon('/api/e', Blob text/plain)`, else `fetch('/api/e', { method: 'POST', body, keepalive: true })`, errors swallowed. Before `configureTrack()` runs, `track()` does nothing.
  - `isOff({ gpc, dnt, protocol }): boolean` — true when `gpc === true`, `dnt === '1'`, or `protocol !== 'https:'`.
  - `routeOf(hash: string): string` — `'#/h/14?d=x'` → `'/h/14'`; `''` → `'/'`.
  - `trackView(hash)` — sends `view` only when `routeOf(hash)` changed.
  - `track(ev: string, detail?: string | number)`.
  - The body is JSON with exactly these keys: `ev, path, prev, detail, vid, sid, standalone`. `detail` is `String(detail).slice(0, 64)` or `null`. `vid` is in `local` under `${app}.vid`; `sid` is in `session` under `${app}.sid`.
- Produces (`worker/analytics.js`): `MAX_BODY = 4000`, `MAX_EVENTS = 20`, `device(ua): 'phone' | 'tablet' | 'desktop'`, `recordEvents(request, env, { events: Set<string> }): Promise<Response>`. It answers 204 when it stores or when `env.ANALYTICS_DB` is missing, 413 over `MAX_BODY`, 400 for bad JSON. Clip lengths: `vid`, `sid` 40; `path`, `prev` 80; `detail` 64; country 2 (from `request.cf.country`). It keeps the Tao insert SQL and table.
- Produces (`worker/index.js`): `makeWorker({ events, journal, rpName, accountLabel, cookie, lib }): { fetch(request, env) }`. `POST /api/e` → `recordEvents` (any throw → 204); another method on `/api/e` → 405. When `journal` is given (Task 3), other `/api/*` paths go to sync. Without it, other `/api/*` paths answer 404 JSON `{ error: 'not-found' }`. Everything else → `env.ASSETS.fetch(request)`.
- Produces (`worker/pack.js`): `EVENTS = ['view', 'cast', 'search', 'listen', 'say', 'journal-save', 'journal-export', 'journal-import', 'sync-on', 'sync-signin', 'sync-off', 'sync-delete']` and `export default makeWorker({ events: EVENTS })`.

Events and who sends them: `view` (pack `app.js`, every route), `cast` (pack cast view: `<method> <primary>`), `journal-save` (pack hexagram view: hexagram number), `journal-export`, `journal-import` (pack journal view), `search` (core search page: the filter key), `listen` (core player: `zh 14` / `en 14`), `say` (core audio: `<char> <pinyin>`), `sync-on`, `sync-signin`, `sync-off`, `sync-delete` (core sync UI).

- [ ] **Step 1: Write the failing tests.**

`tests/core/track.test.js` (inject `env`, `transport`, and in-memory storages):

```js
test('routeOf drops the query', () => {
  assert.equal(routeOf('#/h/14?d=abc'), '/h/14');
  assert.equal(routeOf('#/search?q=grief'), '/search');
  assert.equal(routeOf(''), '/');
});
test('isOff: GPC, DNT, or a page that is not https', ...);   // {gpc:true}, {dnt:'1'}, {protocol:'http:'} → true; {protocol:'https:'} → false
test('a view is sent once per route, with the route before it', ...);
  // trackView('#/h/1'), trackView('#/h/1?d=x'), trackView('#/journal') → 2 bodies; second has prev '/h/1'
test('the body has the seven fields only, and detail is cut to 64', ...);
  // Object.keys(JSON.parse(sent[0])) deepEqual ['ev','path','prev','detail','vid','sid','standalone']; track('cast','x'.repeat(100)) → detail.length 64
test('ids are kept under the app prefix', ...);                // local has 'test.vid', session has 'test.sid'
test('nothing is sent when the browser asks not to be tracked', ...);  // env {dnt:'1', protocol:'https:'} → transport never called
```

`tests/core/analytics-worker.test.js` (`fakeD1('worker/analytics-schema.sql')`; build requests with `new Request`; set `cf` with `Object.defineProperty(req, 'cf', { value: { country: 'DEU' } })`):

```js
test('GET /api/e is 405', ...);                       // makeWorker({ events: ['view'] }).fetch(GET) → 405
test('unknown events are dropped; known ones are stored with clipped fields', ...);
test('a body over 4000 characters is 413; bad JSON is 400', ...);
test('at most 20 events per request', ...);           // 25 'view' events → 20 rows
test('without the binding the answer is 204', ...);
test('device comes from the user agent; no column holds an IP or a user agent', ...);
  // iPhone UA → 'phone'; pragma_table_info('events') names deepEqual ['id','ts','vid','sid','ev','path','prev','detail','country','device','standalone']
test('country is two letters from request.cf', ...);  // 'DEU' → 'DE'
test('other paths go to the assets binding', ...);    // env.ASSETS = { fetch: async () => new Response('ok') }
```

`tests/events.test.js` (pack):

```js
test('every event the client sends is allowed by the Worker', ...);
  // scan app/js/**/*.js for /\btrack\(\s*'([\w-]+)'/g; each name is in EVENTS
test('the event list is the documented one', ...);
  // [...EVENTS].sort() deepEqual the sorted list above; no duplicates
```

- [ ] **Step 2: Run** `node --test tests/core/track.test.js tests/core/analytics-worker.test.js tests/events.test.js`. Expected: FAIL (modules not found).
- [ ] **Step 3: Write `app/js/core/track.js`** to the interface. Keep the Tao comments on what is never sent. The doc example becomes `track('cast', 'yarrow 14')`: the events test reads every `track('…')` literal, comments too.
- [ ] **Step 4: Write `worker/analytics.js`, `worker/analytics-schema.sql`, `worker/index.js`, and `worker/pack.js`.**
- [ ] **Step 5: Wire the pack.** `text/pack.js`: `configureTrack({ app: PACK.app })`. `app.js`, after `startRouter(...)`: `trackView(location.hash); addEventListener('hashchange', () => trackView(location.hash));`. `cast.js` `run()`, after `state.persist()`: `track('cast', `${method} ${r.primary}`)`. `hexagram.js` `save()`: `track('journal-save', n)` when `persist()` is true. `journal.js`: `track('journal-export')` in `exportIt`, `track('journal-import')` after a good import.
- [ ] **Step 6: Create the database.** Run `npx wrangler whoami`. If it is not logged in, stop and ask Billy to run `npx wrangler login`. Run `npx wrangler d1 create yijing-analytics`. Write the id into `wrangler.jsonc`:

```jsonc
"main": "worker/pack.js",
"d1_databases": [
  { "binding": "ANALYTICS_DB", "database_name": "yijing-analytics", "database_id": "<id>" }
],
```

Set `"dev": "wrangler d1 execute yijing-analytics --local --file worker/analytics-schema.sql && wrangler dev --local-upstream localhost:8787"`.
- [ ] **Step 7: Write the report scripts.** `scripts/core/analytics-lib.sh` defines `analytics_init <db> <unit-prefix> <days> <--remote|--local>`, `q <title> <sql>` (as in `$TAO/scripts/analytics.sh`), and `analytics_core_report` (visitors, sessions, events; top pages with unit routes grouped as `<prefix>N`; features used; steps from → to; latest session paths; devices and countries). `scripts/analytics.sh [days=7] [--local]` sources it with `yijing-analytics` and `/h/`, runs the core report, then "Casts by method" and "Hexagrams cast" from `ev='cast'` (split `detail` at the space). Run `bash -n` on both.
- [ ] **Step 8: Add the About text.** Add a section "What this site counts": "To learn which parts of the site people use, the site counts page visits and a few actions (a cast, a search, a Listen play, sync turned on), with a random ID kept in your browser and the route you came from. It does not record your journal, the words you search for, your IP address, or anything that names you. If your browser sends “Do Not Track” or Global Privacy Control, nothing is counted."
- [ ] **Step 9: Run the tests.** Expected: PASS.
- [ ] **Step 10: Local end-to-end check.** Start `npm run dev` in the background. Run `curl -s -o /dev/null -w '%{http_code}\n' -X POST http://localhost:8787/api/e --data '{"ev":"view","path":"/h/1","vid":"t","sid":"t"}'`. Expected: `204`. Run `scripts/analytics.sh 1 --local`. Expected: 1 visitor, 1 event. Stop the server.
- [ ] **Step 11: Docs.** `docs/template.md` "What the core gives you": `core/track.js` + `worker/analytics.js`. Pack supplies: `configureTrack({ app })`, `trackView` on route change, `EVENTS` in `worker/pack.js`, a D1 database bound as `ANALYTICS_DB`, `scripts/analytics.sh`. `CLAUDE.md`: add `npm run dev` and `scripts/analytics.sh 7 [--local]` to Commands, and an **Analytics** rule (as in `$TAO/CLAUDE.md`, without the Cloudflare beacon).
- [ ] **Step 12: Run V.**
- [ ] **Step 13: Commit.** `git commit -m "Analytics: anonymous route and action counts through the core Worker; no typed text, off under DNT/GPC"`

---

### Task 3: Sync server: journal sync helpers and the passkey API

**Files:**
- Modify: `app/js/core/journal.js` (add sync helpers)
- Create: `app/js/text/identity.js` (pack, DOM-free)
- Modify: `app/js/text/pack.js` (re-export from `identity.js`)
- Create: `worker/sync.js` (port of `$TAO/worker/sync.js`), `worker/sync-schema.sql` (port, generic comments)
- Modify: `worker/index.js`, `worker/pack.js`, `wrangler.jsonc`, `package.json`
- Create (not committed): `.dev.vars`
- Create: `tests/core/helpers/journal.js` (`export const J = makeJournal({ app: 'test', isUnit: (n) => Number.isInteger(n) && n >= 1 && n <= 99 })`)
- Test: `tests/core/journal-sync.test.js`, `tests/core/sync-worker.test.js`, `tests/worker-pack.test.js`
- Modify: `docs/template.md`, `CLAUDE.md`

**Interfaces:**
- Produces (`makeJournal` return, added): `SNAPSHOT_KEY` (`${app}.journal.snapshot`), `syncCore(j) → { version: 1, app, entries, draws, tombstones }` (keys in this order, no `lastExportAt`), `sameCore(a, b): boolean` (JSON of `syncCore` equal), `snapshot(j, storage?): boolean`, `wipeLocal(storage?)` (removes `SNAPSHOT_KEY` and every key that starts with `${app}.draft.`; swallows errors).
- Produces (`app/js/text/identity.js`): `PACK`, `isUnit`, `sanitizeDraw`, `journalStore`, moved unchanged from `text/pack.js`. `text/pack.js` keeps `export { PACK, journalStore } from './identity.js';`, so every view import still works.
- Produces (`worker/sync.js`): `makeSyncApi({ journal, rpName, accountLabel, cookie, lib? }) → handleApi(request, env, { lib, now }?) → Promise<Response | null>`. `null` means "not a sync path".
- Changes (`worker/index.js`): with `journal`, `makeWorker` builds `makeSyncApi({ journal, rpName, accountLabel, cookie, lib })` and calls it after `/api/e`.
- Produces (`worker/pack.js`): `SYNC = { rpName: 'Book of Changes · 易經', accountLabel: 'Book of Changes journal', cookie: '__Host-changes_s' }` and `export default makeWorker({ events: EVENTS, journal: journalStore, ...SYNC })`.

Port rules for `worker/sync.js`: replace `env.tao_sync` with `env.SYNC_DB`, `COOKIE` with `cookie`, `RP_NAME` with `rpName`, the label with `${accountLabel} · ${d} ${Mon} ${yyyy}` (UTC). Replace the imported `validate`, `merge`, `syncCore`, `sameCore`, `emptyJournal` with `journal.validate`, `journal.merge`, `journal.syncCore`, `journal.sameCore`, `journal.empty`. Keep every other value: `SESSION_DAYS` 400, challenge 5 min, `MAX_BODY` 512 KiB, `SIGNUPS_PER_DAY` 300, algorithms `[-7, -257]`, `residentKey: 'required'`, `userVerification: 'required'`, cookie `Path=/; Max-Age=…; HttpOnly; Secure; SameSite=Strict`, the same-origin rule, the three rate limits, the rev retry (3 tries, then 409), and the catch that never echoes the body.

- [ ] **Step 1: Write the failing tests.**

`tests/core/journal-sync.test.js` (use `J` from `tests/core/helpers/journal.js`; an in-memory storage with `getItem`, `setItem`, `removeItem`, `key(i)`, and `length`):

```js
test('syncCore keeps app and drops lastExportAt', ...);  // Object.keys(J.syncCore(j)) deepEqual ['version','app','entries','draws','tombstones']
test('sameCore ignores lastExportAt', ...);
test('an old export with no app, draws, or tombstones still validates and syncs', () => {
  const r = J.validate({ version: 1, entries: [{ id: 'a', unit: 3, text: 'x', createdAt: T, updatedAt: T }] });
  assert.ok(r.ok);
  assert.deepEqual([r.journal.draws, r.journal.tombstones], [[], []]);
  assert.equal(J.syncCore(r.journal).app, 'test');
});
test('snapshot writes its key; wipeLocal removes it and every draft, nothing else', ...);
  // keys test.journal.v1, test.journal.snapshot, test.draft.3, other.draft.1 → after wipeLocal: test.journal.v1 and other.draft.1 remain
test('a removed draw stays removed after a merge with an older copy', ...);
```

`tests/core/sync-worker.test.js`: port all 20 tests of `$TAO/tests/sync-worker.test.js`. Changes: `const handleApi = makeSyncApi({ journal: J, rpName: 'Test', accountLabel: 'Test journal', cookie: '__Host-test_s' })`; `env = { SYNC_DB: fakeD1(SCHEMA), RP_ID: 'app.example', ORIGIN: 'https://app.example' }`; entries `{ unit: 1, text }`; draws `J.recordDraw(j, { unit: 5 })`; removal `J.remove(j, id)`; the expected label `'Test journal · 25 Nov 2026'`. Add:

```js
test('a journal of another app is refused', ...);  // { ...J.empty(), app: 'other' } → 400 { error: 'invalid' }
```

`tests/worker-pack.test.js` (pack):

```js
test('the pack worker answers a session check from its sync database', ...);
  // default export of worker/pack.js; GET https://yijing.tensor.group/api/session with env { SYNC_DB: fakeD1(...), ASSETS } → 200 { account: null }
test('the pack sync config is the documented one', ...);   // SYNC deepEqual the values above
test('the pack journal refuses a unit outside 1–64', ...);
  // makeWorker({ events: EVENTS, journal: journalStore, ...SYNC, lib: stub }) → sign up, then sync an entry with unit 65 → 400
```

- [ ] **Step 2: Run** `node --test tests/core/journal-sync.test.js tests/core/sync-worker.test.js tests/worker-pack.test.js`. Expected: FAIL.
- [ ] **Step 3: Add the helpers to `core/journal.js`**, and create `text/identity.js`.
- [ ] **Step 4: Port `worker/sync.js` and `worker/sync-schema.sql`.** Wire `worker/index.js` and `worker/pack.js`.
- [ ] **Step 5: Add the dependency.** `package.json`: `"dependencies": { "@simplewebauthn/server": "14.1.0" }`. Run `npm install`.
- [ ] **Step 6: Create the database and the config.** Run `npx wrangler d1 create yijing-sync`. Add to `wrangler.jsonc`:

```jsonc
{ "binding": "SYNC_DB", "database_name": "yijing-sync", "database_id": "<id>" }
"vars": { "RP_ID": "yijing.tensor.group", "ORIGIN": "https://yijing.tensor.group" },
"ratelimits": [
  { "name": "AUTH_LIMIT", "namespace_id": "4201", "simple": { "limit": 20, "period": 60 } },
  { "name": "SYNC_LIMIT", "namespace_id": "4202", "simple": { "limit": 60, "period": 60 } },
  { "name": "SIGNUP_LIMIT", "namespace_id": "4203", "simple": { "limit": 3, "period": 60 } }
],
```

Set `"dev": "wrangler d1 execute yijing-sync --local --file worker/sync-schema.sql && wrangler d1 execute yijing-analytics --local --file worker/analytics-schema.sql && wrangler dev --local-upstream localhost:8787"`. Write `.dev.vars` with `RP_ID=localhost` and `ORIGIN=http://localhost:8787`. Check that `git status` does not show `.dev.vars`.
- [ ] **Step 7: Run the tests.** Expected: PASS.
- [ ] **Step 8: Local check.** Start `npm run dev` in the background. Run `curl -s http://localhost:8787/api/session`. Expected: `{"account":null}`. Stop the server.
- [ ] **Step 9: Docs.** `docs/template.md`: the sync server bullet (what the pack supplies: `text/identity.js`, `SYNC`, D1 `SYNC_DB`, vars `RP_ID` and `ORIGIN`, three rate limits with namespace ids no other app on the account uses, `.dev.vars`). `CLAUDE.md`: a **Sync** rule (as in `$TAO/CLAUDE.md`, with this app's names).
- [ ] **Step 10: Run V.**
- [ ] **Step 11: Commit.** `git commit -m "Sync: passkey journal API in the core Worker; the server merges with the pack's own journal"`

---

### Task 4: Sync client and UI

**Files:**
- Create: `app/js/core/sync.js` (port of `$TAO/app/js/sync.js`)
- Create: `app/js/core/sync-ui.js` (port of `$TAO/app/js/views/sync-ui.js`)
- Modify: `app/css/core.css`
- Modify: `app/js/app.js`, `app/js/views/cast.js`, `app/js/views/journal.js`, `app/js/views/about.js`
- Test: `tests/core/sync.test.js`, `tests/core/sync-fuzz.test.js`
- Modify: `docs/template.md`

**Interfaces:**
- Consumes: `journalStore.syncCore`, `sameCore`, `snapshot`, `wipeLocal`, `merge`, `empty` (Task 3); `track` (Task 2).
- Produces (`app/js/core/sync.js`): `SYNC_EVENT = 'app:sync'`; `syncKeys(app) → { REC: `${app}.sync`, LAST: `${app}.sync.last`, DISMISSED: `${app}.sync.dismissed`, PENDING_LOGOUT: `${app}.sync.logout` }`; `makeSyncer({ app, journal, fetch, getJournal, setJournal, snapshot, wipe, storage, now, onChange }) → { record, syncNow, adopt, check, signOut, deleteAccount, api, keys }`; `available()`, `signUp(syncer, { onSwitch })`, `signIn(syncer, { onSwitch })` as in the Tao app.
- Produces (`app/js/core/sync-ui.js`): `makeSyncUi({ syncer }) → { syncCard(): HTMLElement | null, syncSection(render, { more, moreOpen }): HTMLElement, onSyncNews(root, render, { onlyWhenChanged }) }`.
- Produces (`app/js/app.js`): `export const syncer`, `export const syncUi`.

Port rules: `merge`, `syncCore`, `sameCore`, `emptyJournal()` become `journal.merge`, `journal.syncCore`, `journal.sameCore`, `journal.empty()`. Module constants become `syncKeys(app)`. In the UI: `'tao:sync'` → `SYNC_EVENT`; `DISMISSED`, `LAST` → `syncer.keys.*`; `btn red` → `btn danger`; `p.backup` → `p.sync-warn`. Write each event name as a literal: `track('sync-on')`, `track('sync-signin')`, `track('sync-off')`, `track('sync-delete')` (the Task 2 events test reads them). Keep every reader-facing text.

- [ ] **Step 1: Write the failing tests.** Port all tests of `$TAO/tests/sync.test.js` except `service worker never handles /api/ requests` (Task 1 owns it). Changes: `makeSyncer({ app: 'test', journal: J, ... })`; keys from `syncKeys('test')`; entries `{ unit }`. Port `$TAO/tests/sync-fuzz.test.js`. Changes: the API from `makeSyncApi` with `J` and `cookie: '__Host-test_s'`; `env.SYNC_DB`; entries `{ unit: 1 + Math.floor(r() * 64), text }`; draws `J.recordDraw(j, { unit: …, values: [7, 8, 7, 8, 7, 8], method: 'coins' }, tick())`; removals `J.remove`. Keep every assertion and the 8 seeds.
- [ ] **Step 2: Run** `node --test tests/core/sync.test.js tests/core/sync-fuzz.test.js`. Expected: FAIL (module not found).
- [ ] **Step 3: Port `core/sync.js` and `core/sync-ui.js`.**
- [ ] **Step 4: Add the CSS to `core.css`.** Port `$TAO/app/css/app.css` lines 322–333 (`.confirm`, `.sync-card`, `.sync-box`, `details.more`). Add `.btn.danger { background: var(--seal); border-color: var(--seal); color: var(--seal-ink); }` and a `.sync-warn` rule (`--paper-2` ground, `--ink` text). Use tokens only.
- [ ] **Step 5: Wire `app.js`.** Port `$TAO/app/js/app.js` lines 22–72 and 129–133: `syncer = makeSyncer({ app: PACK.app, journal: journalStore, fetch, storage: lsProxy, getJournal, setJournal, snapshot: (j) => journalStore.snapshot(j), wipe: () => journalStore.wipeLocal(), onChange })`; `onChange` toasts on `expired` and dispatches `SYNC_EVENT`; `persist()` calls `askPersistentStorage()` and `syncer.syncNow()` after a good save; at start, `syncer.check()` plus `visibilitychange` (keepalive when hidden) and `online` listeners, when `available() || syncer.record()`. `syncUi = makeSyncUi({ syncer })`.
- [ ] **Step 6: Place the UI.** Cast view: at the end of `reveal()`, `const card = syncUi.syncCard(); if (card) stage.append(card);`. Put the recent list in a box and refresh it with `syncUi.onSyncNews(root, …, { onlyWhenChanged: true })`. Journal view: one `render()` fills the whole page: `h1`; the "Keep it safe" note only when `!syncer.record()` ("The journal lives in this browser. Export it now and then, or turn on sync. Import merges a file with what is here; nothing is lost."); `syncUi.syncSection(render, { more: [exportBtn, importBtn, file] })`; entries; casts. Then `syncUi.onSyncNews(root, render, { onlyWhenChanged: true })`.
- [ ] **Step 7: About.** Port the Tao paragraphs "Your journal lives in this browser" and "Sync with a passkey (optional)". Say "cast history", not "draw history".
- [ ] **Step 8: Run the tests.** Expected: PASS.
- [ ] **Step 9: Run P** with `npm run dev`:

```sh
node scripts/dev/drive.mjs 'http://localhost:8787/#/journal' "$SHOTS" '[{"wait":1200},{"shot":"journal-sync"},{"eval":"document.querySelector(\".sync-box h2\")?.textContent"}]'
node scripts/dev/drive.mjs 'http://localhost:8787/#/' "$SHOTS" '[{"eval":"document.querySelector(\".actions .btn.primary\").click(), 1"},{"wait":400},{"eval":"document.querySelector(\".stage .btn.quiet\")?.click(), 1"},{"wait":4000},{"shot":"cast-sync-card"},{"eval":"!!document.querySelector(\".sync-card\")"}]'
```

Expected: `eval → "Sync"`; `eval → true`; `scrollWidth 390 (viewport 390)`; no `EXCEPTION`. The card and the section fit at 390 px; buttons wrap and stay ≥ 44 px high.
- [ ] **Step 10: Docs.** `docs/template.md`: sync client bullet (pack places `syncCard()` and `syncSection()`, and calls `syncNow()` after each save).
- [ ] **Step 11: Run V.**
- [ ] **Step 12: Commit.** `git commit -m "Sync: passkey client, sync card after a cast, Sync section on the Journal page"` Then ask for a security-focused review of Tasks 3 and 4 (auth, cookies, challenges, rate limits, what leaves the browser). Fix its findings before Task 5.

---

### Task 5: Search engine and index

**Files:**
- Copy: `$TAO/app/model/potion-r29k-256-q4.bin` and `.json` → `app/model/`
- Create: `app/js/core/search.js` (port of `$TAO/app/js/search-core.js` plus fetchers)
- Create: `scripts/core/search-index.mjs` (the generic part of `$TAO/scripts/build-search.mjs`)
- Create: `app/js/text/sections.js` (pack, DOM-free: `LENS` moves here from `views/hexagram.js`)
- Create: `scripts/build-search.mjs` (pack)
- Modify: `app/js/views/hexagram.js` (import `LENS`), `package.json` (`build`)
- Copy: `$TAO/tests/fixtures/wordpiece.json` → `tests/core/fixtures/wordpiece.json`
- Test: `tests/core/search.test.js`, `tests/core/search-index.test.js`, `tests/search-docs.test.js`

**Interfaces:**
- Produces (`app/js/core/search.js`): `preTokenize`, `wordPiece`, `tokenize`, `loadModel(meta, buf)`, `embed`, `toInt8`, `keywords`, `rank(model, query, { vecs, dim, texts, titles }, { limit, filter })` (all unchanged), `MODEL = 'potion-r29k-256-q4'`, `makeSearchData({ model, modelDir = 'model/', indexDir = 'data/search/', fetchFn }) → { fetchIndex(), fetchModel() }`. Both fetchers memoize. A failed load clears the memo, so the next call retries.
- Produces (`scripts/core/search-index.mjs`): `plain(s)` (`[[text|id]]` → text, spaces collapsed), `snip(s, n = 170)`, `fold(s)` (plain, lower case, no accents), `writeIndex({ docs, root, model = MODEL, out = 'app/data/search/' }) → { count, byType }`. A doc in: `{ type, key, title, body, units: number[], snippet? }`. It embeds `${plain(title)}. ${plain(body)}`. It writes `index.json` `{ model, dim, count, docs: [{ type, key, title, snippet, units }], text }` and `vecs.bin` (int8, count × dim).
- Produces (`scripts/build-search.mjs`): `hexagramDocs({ hexagrams, text, translators }) → Doc[]`, and a main that prints `search: <n> entries { … }`.
- Produces (`app/js/text/sections.js`): `LENS` (the map now in `views/hexagram.js`).

Documents (pack):

| type | key | title | body | units |
|---|---|---|---|---|
| `hexagram` | `n` | `${n} ${t.name} · ${r.name.en}` | title, moment, judgment and image renderings | `[n]` |
| `line` | `[n, pos]` | `${n} ${t.name} · ${label}` | line rendering and comment | `[n]` |
| `note` | `[n, id]` | note title | note body | `[n]` |
| `lens` | `[n, k]` | `${LENS[k]} · ${n} ${t.name}` | lens text | `[n]` |
| `question` | `[n, id]` | claim | claim and prompts (snippet: first prompt) | `[n]` |
| `reading` | `[n, i]` | `${surname} on ${e.on}` | entry body | `[n]` |
| `translator` | `id` | `${p.name}, ${p.year}` | work, school name and short, frame, story, sees, hides (snippet: frame) | `[]` |

`pos` is 1–6, or 7 for `用九`/`用六`. Profiles come from `translators.json` `translators` (not `ours`).

- [ ] **Step 1: Copy the model.** Check: `shasum -a 256 app/model/* $TAO/app/model/*` gives equal pairs.
- [ ] **Step 2: Write the failing tests.** Port `$TAO/tests/search.test.js` (4 tests) to `tests/core/search.test.js` with paths into `app/model/` and `tests/core/fixtures/`. `tests/core/search-index.test.js`:

```js
test('plain, snip, and fold', ...);  // plain('a [[b|c]]  d') === 'a b d'; snip ends with '…' past 170; fold('Café') === 'cafe'
test('writeIndex writes one vector per doc', ...);
  // 3 docs into a mkdtemp folder → index.json count 3, docs[0] has no body field, vecs.bin byteLength 3 * dim
```

`tests/search-docs.test.js` (pack; reads the hexagram files, `text.json`, `translators.json`):

```js
test('one doc per hexagram, line, note, lens, question, reading, and profile', ...);
  // counts: hexagram 64, line 386, note 1333, lens 342, question 165, reading 216, translator 15 (compute from the files; these were true on 2026-11-27)
test('every doc has a type, key, title, body, and units of hexagram numbers', ...);
test('no title, body, or snippet keeps [[markup]]', ...);
```

- [ ] **Step 3: Run** the three files. Expected: FAIL (modules not found).
- [ ] **Step 4: Write `core/search.js`, `scripts/core/search-index.mjs`, `text/sections.js`, and `scripts/build-search.mjs`.** Change `views/hexagram.js` to import `LENS`.
- [ ] **Step 5: Add the build step.** `"build": "node scripts/build-text.mjs && node scripts/build-translators-doc.mjs && node scripts/build-search.mjs && node scripts/build-precache.mjs"`.
- [ ] **Step 6: Run the tests.** Expected: PASS.
- [ ] **Step 7: Run V.** Expected extra build line: `search: 2521 entries { hexagram: 64, line: 386, … }` (the total equals the counts). Check that `app/sw.js` `FILES` has no `model/` or `data/search/` entry.
- [ ] **Step 8: Commit.** `git add app/model app/data/search …` then `git commit -m "Search: core engine and index builder; the I Ching documents"`

---

### Task 6: The search page

**Files:**
- Create: `app/js/core/search-view.js` (generic page, from `$TAO/app/js/views/search.js`)
- Create: `app/js/text/search.js` (pack config, DOM-free)
- Create: `app/js/views/search.js` (pack view)
- Modify: `app/js/app.js` (route), `app/index.html` (header button), `app/css/core.css`, `app/css/app.css`, `app/js/views/hexagram.js` (`?l=`), `app/js/views/about.js`
- Test: `tests/core/search-view.test.js`; extend `tests/search-docs.test.js`
- Modify: `docs/template.md`, `CLAUDE.md`

**Interfaces:**
- Consumes: `makeSearchData`, `rank` (Task 5); `track` (Task 2); `openNote` (`core/notes.js`); `openTranslator` (`views/hexagram.js`).
- Produces (`app/js/core/search-view.js`): `visibleResults(ranked: [number, number][]) → [number, number][]` (keep `s > 0.01 && s >= Math.max(0.12, top * 0.6)`), `searchPage({ initial = '', intro, suggest, filters, renderResult, data }) → HTMLElement`.
- Produces (`app/js/text/search.js`): `LABEL`, `FILTERS`, `SUGGEST`, `INTRO`.
- Produces (`app/js/views/search.js`): `searchView(initial: string) → Promise<HTMLElement>`.
- Changes: the hexagram route becomes `/^#\/h\/(\d{1,2})(?:\?(?:d=([\w-]+)|l=([1-7])))?$/` → `hexagramView(Number(m[1]), m[2], m[3] ? Number(m[3]) : null)`.

`searchPage` keeps the Tao behavior: the input attributes; the status lines ("Loading the index…", "Loading meaning search (about 4 MB, once; then it works offline). Showing word matches for now."); a 160 ms debounce; Enter runs and blurs; `history.replaceState(null, '', q ? `#/search?q=${encodeURIComponent(q)}` : '#/search')`; no run once `location.hash` leaves `#/search`; `track('search', filter)` 1.5 s after the last run; `rank(…, { limit: 40, filter })`; "Nothing close. Try other words, or fewer."; focus on the input when there is no initial query. Filter and suggestion buttons are `button.pill` with `aria-pressed`.

Pack values: `FILTERS = [['all', 'All', null], ['text', 'The text', ['hexagram', 'line']], ['notes', 'Notes', ['note']], ['reflect', 'Reflections', ['lens', 'question']], ['tr', 'Translators', ['reading', 'translator']]]`. `LABEL`: `hexagram` Hexagram, `line` Line, `note` Note, `lens` Reflection, `question` Question to sit with, `reading` How translators split, `translator` Translator. `INTRO`: "Search by idea, not only by word. It looks through the renderings, notes, reflections, questions, and translators. Everything runs on this device." `SUGGEST`: 6–8 short ideas that the test below proves (start from: waiting, holding back, family, crossing the great river, the dragon, frost, holding steady, Legge).

Result links: `hexagram`, `lens`, `question`, `reading` → `a.r-main` to `#/h/N`; `line` → `#/h/N?l=P`; `note` → `button.r-main` that loads the hexagram and calls `openNote(id, { notes })`, plus a link pill `#/h/N`; `translator` → `button.r-main` that calls `openTranslator(id, tr)`.

- [ ] **Step 1: Write the failing tests.** `tests/core/search-view.test.js`:

```js
test('visibleResults keeps scores near the top one', ...);
  // [[0,.5],[1,.31],[2,.29]] → ids [0,1]; [[0,.1]] → []; [[0,.02],[1,.011]] → [] (below 0.12)
test('the search event carries the filter, never the query', () => {
  const src = readFileSync(new URL('../../app/js/core/search-view.js', import.meta.url), 'utf8');
  assert.match(src, /track\('search', filter\)/);
  assert.doesNotMatch(src, /track\([^)]*\b(q|query|input)\b/);
});
```

Add to `tests/search-docs.test.js`:

```js
test('every suggestion finds at least one result', ...);
  // load app/data/search + app/model; for each SUGGEST term, visibleResults(rank(model, term, index)) is not empty
```

- [ ] **Step 2: Run** them. Expected: FAIL.
- [ ] **Step 3: Write `core/search-view.js`, `text/search.js`, and `views/search.js`.**
- [ ] **Step 4: Route and header.** In `app.js`, add `[/^#\/search(?:\?q=([^&]*))?$/, (m) => searchView(m[1] ? safeDecode(m[1]) : ''), 'search']` (`safeDecode` as in `$TAO/app/js/app.js:87`), and the new hexagram route. In `index.html`, add `<a class="search-btn" href="#/search" data-nav="search" aria-label="Search">` with the Tao magnifier SVG, before the theme button.
- [ ] **Step 5: CSS.** In `core.css`: `.search-btn` (as `.theme-btn`; `aria-current` → `--seal`); `.filters`; `.pill` (`min-height: var(--tap)`, pill shape, `[aria-pressed="true"]` → `--ink` ground, `--paper` text); the search rules from `$TAO/app/css/app.css` lines 571–582 and 610–611; and the narrow-phone rule from lines 583–590 (`@media (max-width: 26rem)`: smaller bar gap and nav padding; `.search-btn, .theme-btn { min-width: 38px; }`). In `app.css`: `.line { scroll-margin-top: 4.5rem; }`.
- [ ] **Step 6: Line links.** `hexagramView(n, drawId, line)`: when `line` is set, run `setTimeout(() => root.querySelector(`#line-${line}`)?.scrollIntoView({ block: 'start' }), 0)`. The timer runs after the router's `scrollTo(0, 0)`.
- [ ] **Step 7: About.** Port the Tao search credit (Model2Vec potion-retrieval-32M by MinishLab, MIT; distilled from BAAI bge-base-en-v1.5, MIT; runs in the browser; nothing typed is sent).
- [ ] **Step 8: Run the tests.** Expected: PASS.
- [ ] **Step 9: Run P** with `npm run serve`:

```sh
node scripts/dev/drive.mjs 'http://localhost:5174/#/search?q=waiting' "$SHOTS" '[{"wait":3000},{"shot":"search"},{"eval":"document.querySelectorAll(\".result\").length"}]'
node scripts/dev/drive.mjs 'http://localhost:5174/#/h/2?l=1' "$SHOTS" '[{"wait":1500},{"shot":"line-link","full":false}]'
node scripts/dev/drive.mjs 'http://localhost:5174/#/' "$SHOTS" '[{"wait":800},{"shot":"header","full":false}]'
```

Expected: a result count > 0; line 1 under the bar; the header fits (brand, four links, search, theme); `scrollWidth 390`; no `EXCEPTION`.
- [ ] **Step 10: Docs.** `docs/template.md`: the search bullet (pack supplies the model files, the document list, `text/search.js`, and `renderResult`). `CLAUDE.md`: a **Search** rule (as in `$TAO/CLAUDE.md`, with this app's documents).
- [ ] **Step 11: Run V.**
- [ ] **Step 12: Commit.** `git commit -m "Search: #/search page and header button; line results open at their line"`

---

### Task 7: Pronunciation on the character sheet

**Files:**
- Create: `app/js/core/audio.js` (port of `$TAO/app/js/audio.js`)
- Create: `scripts/core/vendor-audio.py` (port of `$TAO/scripts/vendor-audio.py`)
- Create (generated): `app/audio/*.mp3`, `app/audio/index.json`, `app/audio/LICENSE.txt`
- Modify: `app/js/core/notes.js` (a `charHead` hook), `app/js/text/pack.js`, `app/css/core.css`, `app/js/views/about.js`
- Test: `tests/core/audio.test.js`, `tests/audio-files.test.js`
- Modify: `docs/template.md`, `CLAUDE.md`

**Interfaces:**
- Produces (`app/js/core/audio.js`): `SOUND_EVENT = 'app:sound'`, `candidates(py): string[]`, `stopSay()`, `say(py, char): Promise<boolean>`, `sayButton(py, char, label = py): HTMLButtonElement`. Paths stay `audio/index.json` and `audio/<name>.mp3`. `say()` sends `track('say', `${char} ${py}`)`.
- Produces (`core/notes.js`): config key `charHead: (c, entry) => Node | null`. `openChar` appends its node right after `.big-han`.
- Pack: `configureNotes({ kindLabel, getLexicon, charLinks, charHead: (c, e) => e.py?.length ? h('p', { class: 'say-row' }, h('span', { class: 'muted small', text: 'Hear it (Mandarin): ' }), e.py.map((py) => sayButton(py, c))) : null })`.

- [ ] **Step 1: Write the failing tests.** Port `$TAO/tests/audio.test.js` to `tests/core/audio.test.js`, except `almost every lexicon reading has a recording`. Rename `tao:sound` to `app:sound`. Move that test to `tests/audio-files.test.js` (pack) with the bound `missing.size <= 20`.
- [ ] **Step 2: Run** them. Expected: FAIL.
- [ ] **Step 3: Port `core/audio.js`, the `charHead` hook, and the pack config.**
- [ ] **Step 4: Port the vendor script.** User-Agent `AudioVendor/1.0`. A generic docstring. Run `python3 scripts/core/vendor-audio.py`. Expected: `audio: <n> downloaded, <m> files`. It downloads from GitHub (one tree call, then raw files).
- [ ] **Step 5: CSS and About.** Port `$TAO/app/css/app.css` lines 704–708 (`.say-row`, `.say-btn`) into `core.css`. Port the Tao pronunciation credit (Chen Wang, audio-cmn, CC BY-SA; device voice fallback).
- [ ] **Step 6: Run the tests.** Expected: PASS. If more than 20 readings have no recording, stop and report the list.
- [ ] **Step 7: Run P:** `node scripts/dev/drive.mjs 'http://localhost:5174/#/h/1' "$SHOTS" '[{"wait":1200},{"eval":"document.querySelector(\".zh-text .han\").click(), 1"},{"wait":900},{"shot":"char-sheet","full":false}]'`. Expected: the sheet shows "Hear it (Mandarin)" with one button per reading; `scrollWidth 390`.
- [ ] **Step 8: Docs.** `docs/template.md`: the pronunciation bullet (Han texts only; pack supplies `charHead`). `CLAUDE.md`: a **Pronunciation** rule.
- [ ] **Step 9: Run V.** Check that `FILES` in `sw.js` has no `audio/` entry.
- [ ] **Step 10: Commit.** `git commit -m "Pronunciation: syllable recordings on the character sheet"`

---

### Task 8: The Listen player in the core

**Files:**
- Create: `app/js/core/listen.js` (port of `$TAO/app/js/listen.js` plus the page follow from `$TAO/app/js/views/passage.js:290-338`)
- Create: `app/js/core/words.js` (port of `$TAO/app/js/words.js`, import `./markup.js`)
- Create: `app/js/core/sw-range.js` (port of `$TAO/app/js/sw-range.js`)
- Modify: `app/sw.js`, `app/css/core.css`
- Test: `tests/core/listen-player.test.js`, `tests/core/words.test.js`, `tests/core/sw-range.test.js`; extend `tests/core/precache.test.js`

**Interfaces:**
- Consumes: `stopSay`, `SOUND_EVENT` (Task 7); `sheetOpen` (`core/sheet.js`); `track` (Task 2).
- Produces (`app/js/core/listen.js`): `configureListen({ app, languages = { zh: 'Chinese', en: 'English' } })`; `LISTEN_EVENT = 'app:listen'`; `LEAD`; `rowView`; `indexAt`; `pageFollowDelta`; `pageFollowStep`; `lineOnScreen`; `gestureLive`; `createPlayer`; `listenRow` (same signatures as the Tao app); `sameSequence(a: string[], b: string[]): boolean`; `followPage({ lineEls: Element[], lineOf: number[], row: () => Element }) → { follow(i: number), press() }`. The rate key is `${app}.listen.rate.${kind}`. Speed buttons are `button.pill`.
- Produces (`app/js/core/words.js`): `splitPlan`, `planLine`, `wrapWords`, `wordCell`.
- Produces (`app/js/core/sw-range.js`): `globalThis.swRange = { parseRange, sliceResponse, audioFetch, isRangedAudio, listenKeep }`. `listenKeep(listen, scope)` reads the `file` and `prev` of every entry in every top-level value that is an object.

Port rules: drop `followTarget`, `followAllowed`, and `OLD_RATE_KEY`. `'tao:sound'` → `SOUND_EVENT`; `'tao:listen'` → `LISTEN_EVENT`. `followPage` holds the gesture listeners, the `pageFollowStep` state, and the smooth scroll (auto under reduced motion) from the Tao `englishRow`. It removes its window listeners on `hashchange`. `viewBottom` is the lower of the visual viewport bottom and `row().getBoundingClientRect().top`.

Service worker: `importScripts('js/core/sw-range.js');` at the top. `LISTEN_CACHE = `${APP}-listen`` (no version). `LAZY` starts with `['/audio/listen/', LISTEN_CACHE]`, before `['/audio/', AUDIO_CACHE]`. A lazy path that `swRange.isRangedAudio()` accepts goes through `swRange.audioFetch(req, cache, fetch)`. Activate keeps `LISTEN_CACHE` and runs `pruneListen()` (port from the Tao `sw.js`; it reads `data/listen.json` from `CACHE`; errors never block activation).

CSS (`core.css`): port `$TAO/app/css/app.css` lines 260–268 (`.listen-row`, sticky `.active`). Highlight: `.han.now, .lc.now, .w.now { background: var(--seal); color: var(--seal-ink); border-radius: 3px; }`; `.han.done, .lc.done, .w.done { color: color-mix(in srgb, var(--ink) 67%, var(--paper)); }`; `.han.glossed.done` keeps `var(--seal)`. Reason: in this palette, 67 % gives 5.2:1 (light) and 7.2:1 (dark), but a dimmed seal falls under 4.5:1 (85 % gives 4.0:1).

- [ ] **Step 1: Write the failing tests.** Port `$TAO/tests/listen-player.test.js`. Drop the four `followTarget` tests and the two `followAllowed` tests. Call `configureListen({ app: 'test' })` first. Rename the events. Expect rate keys `test.listen.rate.zh` and `test.listen.rate.en`. Replace `speed: English has its own key; the old key is the Chinese default only` with `speed: each language has its own key`. Add:

```js
test('sameSequence: equal lists only', () => {
  assert.equal(sameSequence(['a', 'b'], ['a', 'b']), true);
  assert.equal(sameSequence(['a', 'b'], ['a', 'c']), false);
  assert.equal(sameSequence(['a'], ['a', 'b']), false);
});
```

Port `$TAO/tests/words.test.js` and `$TAO/tests/sw-range.test.js` (`globalThis.swRange`; import `../../app/js/core/sw-range.js`). Add `listenKeep reads every language block` (blocks `zh`, `en`, `grc`). Add to `tests/core/precache.test.js`: `the listen cache comes before the syllable cache` (in `sw.js` source, `'/audio/listen/'` appears before `['/audio/'`).
- [ ] **Step 2: Run** them. Expected: FAIL.
- [ ] **Step 3: Port the three modules. Change `sw.js` and `core.css`.**
- [ ] **Step 4: Run the tests.** Expected: PASS.
- [ ] **Step 5: Run V.**
- [ ] **Step 6: Commit.** `git commit -m "Listen: core player, word cells, and Range answers for cached audio"`

---

### Task 9: The recording library and the Chinese pipeline (no API call)

**Files:**
- Create: `scripts/core/listen-ssml.mjs` (port of `$TAO/scripts/lib/listen-ssml.mjs`)
- Create: `scripts/core/listen-build.mjs` (port of `$TAO/scripts/build-audio.mjs`)
- Create: `scripts/core/listen-check.mjs` (port of `$TAO/scripts/check-audio.mjs`)
- Create: `scripts/core/readings-audit.mjs` (new)
- Modify: `app/js/text/sections.js` (add `listenSegments`, `zhPauseAfter`)
- Create: `scripts/listen-config.mjs`, `scripts/build-audio.mjs`, `scripts/check-audio.mjs`, `scripts/list-readings.mjs` (pack)
- Create (generated): `scripts/audio-readings.json`
- Modify: `package.json` (`audio`, `check`)
- Test: `tests/core/listen-ssml.test.js`, `tests/core/listen-build.test.js`, `tests/core/listen-check.test.js`, `tests/core/readings-audit.test.js`, `tests/listen-pack.test.js`

**Interfaces:**
- Produces (`listen-ssml.mjs`): the Tao exports. Changes: `buildSsml(segments, forced, { pauseAfter } = {})` appends `<break time="${ms}ms"/>` to the open clause at the end of segment `s` when `pauseAfter(s) > 0`, then closes the clause. `validateReadings(n, segments, readings, lex, { who } = {})` uses `who` (default `unit ${n}`) in its messages. The bad-character message says `unit text has unexpected character`.
- Produces (`listen-build.mjs`): `parseWav`, `joinTimes`, `removeOld`, `isUpToDate`, `withPrev`, `writeMp3`, `PRICES`, `estimate(units, cfg)`, `runListen(argv, cfg): Promise<number>` (the exit code). `cfg`:

```js
{
  app: URL,                          // the app/ folder
  units: number[],                   // [1..64]
  who: (n) => string,                // 'hexagram 3'
  segmentsOf: (n) => string[],       // Chinese, in reading order
  pauseAfter: (seg) => number,       // ms
  sectionsOf: (n) => string[][] | null, // English (Task 11)
  readings: URL, ipa: URL,           // scripts/audio-readings.json, scripts/audio-en-lexicon.json
  lexicon: URL,                      // app/data/lexicon.json
  manifest: 'data/listen.json',
  outDir: 'audio/listen',
  gcloud: { configuration: 'tao', project: 'tao-of-power' },
  deps: { post, token, ffmpeg },     // optional; tests replace the network and ffmpeg
}
```

  CLI flags (as in the Tao app): `[--en] [N... | --all]`, `[--en] --drop N`, `--list N`, `--no-force --out <path> N`, plus `--estimate` (no API call). `runListen` throws when `cfg.gcloud.configuration` or `cfg.gcloud.project` is missing. The token comes from `gcloud --configuration=<configuration> auth print-access-token`. Every request sends `x-goog-user-project: <project>`. File names pad `n` to the digits of the largest unit.
- `PRICES = { checked: '2026-11-27', wavenetPerM: 4, wavenetFreeM: 4, chirpHdPerM: 30, chirpHdFreeM: 1, sttPerMin: 0.016 }` (US$, list prices after the monthly free tier; `<mark>` tags are not billed, other SSML tags are).
- `estimate` prints, per unit that is not up to date: billable characters (Chinese: SSML length without `<mark name="…"/>` tags; English: markup length plus the pronunciation phrases and IPA), and estimated minutes (Chinese: 0.40 s per Han character plus pauses; English: words ÷ 150 per minute ÷ rate). Then it prints the totals, the cost at list price, and a line that the free tier is shared with the Tao app (same project).
- Produces (`listen-check.mjs`): `checkListen({ manifest, units, segmentsOf, pauseAfter, sectionsOf, ipa, readings, lex, exists, hashOf, mp3s, who, outDir, requireAll })` → errors; `listenCheckMain(argv, cfg): number` (`--all` sets `requireAll`; prints `no recordings`, `audio check: ok`, or the errors and `audio check: <n> error(s)`).
- Produces (`readings-audit.mjs`): `auditReadings({ units, segmentsOf, lex, readings, glossOf }) → [{ n, seg, k, ch, ctx, readings, decision: { py, from } | null, gloss }]` (only characters where `needsDecision` is true); `seedReadings({ from, units, segmentsOf, lex }) → { _about, engine, chars, extra: {}, at: {} }`. A seed keeps `engine`, and keeps a `chars` entry only when the character is spoken here, needs a decision here, and its reading is a lexicon syllable of the character here.
- Produces (`app/js/text/sections.js`): `listenSegments(t) = [t.judgment, t.image, ...t.lines.flatMap((l) => [l.label, l.zh])]`; `zhPauseAfter(seg)` = 700 for seg 0 and 1, 250 for an even seg ≥ 2 (a label), 700 for an odd seg ≥ 3 (a line text).
- Produces (`scripts/listen-config.mjs`): `export default` the `cfg` above, plus `glossOf(n, seg, k)` (seg 0 → `judgment.gloss`; odd seg ≥ 3 → `lines[(seg - 3) / 2].gloss`; else none).
- Pack CLIs: `scripts/build-audio.mjs` → `process.exitCode = await runListen(process.argv, cfg)`. `scripts/check-audio.mjs` → `process.exitCode = listenCheckMain(process.argv, cfg)`. `scripts/list-readings.mjs [--undecided (default) | --all] [--seed <file>]` prints TSV: `N:seg:k  ch  ctx  readings  decision(from)  gloss`; `--seed` writes `scripts/audio-readings.json` only when that file does not exist.

- [ ] **Step 1: Write the failing tests.** Port `$TAO/tests/listen.test.js` lines 9–113 to `tests/core/listen-ssml.test.js` (pass `who`). Add `a pause after a segment is a break tag in the same part`, `pauses change the source hash`, `messages name the unit with who`. Port lines 115–195, 276–292 to `tests/core/listen-build.test.js` with a test `cfg` (a `mkdtemp` app folder, stub `deps`). Add:

```js
test('the estimate counts billable characters without mark tags and calls no API', ...);
  // deps.post throws if called; runListen(['node','x','--estimate','1'], cfg) resolves 0; output names the unit and a character count
test('a missing gcloud configuration is refused', ...);   // cfg without gcloud.configuration → rejects
```

Port lines 195–275 (the Chinese `checkListen` tests) to `tests/core/listen-check.test.js` with `units` and `who`. Add `without requireAll a missing unit is not an error` and `with requireAll every unit needs a recording`. `tests/core/readings-audit.test.js`: `auditReadings lists each multi-reading character with place, context, readings, decision, and gloss` and `seedReadings keeps engine and only the chars this text needs`. `tests/listen-pack.test.js`:

```js
test('each hexagram reads judgment, image, then label and text per line', ...);
  // listenSegments(t).length === 2 + 2 * t.lines.length (16, or 18 for 1 and 2); segs[2] === t.lines[0].label; segs[3] === t.lines[0].zh
test('every spoken character is Han or a kept punctuation mark', ...);
  // buildSsml(listenSegments(t), () => null, { pauseAfter: zhPauseAfter }) does not throw for all 64
test('zhPauseAfter: 700 after a section, 250 after a label', ...);
test('the seeded readings pass the global check', ...);  // validateGlobalReadings(readings, lex) deepEqual []
```

- [ ] **Step 2: Run** them. Expected: FAIL.
- [ ] **Step 3: Port and write the four core libraries.**
- [ ] **Step 4: Write the pack files.** Then seed: `node scripts/list-readings.mjs --seed $TAO/scripts/audio-readings.json`. Expected (measured 2026-11-27): 409 spoken characters need a decision; up to 178 get a Tao seed; the rest (231 or more) stay open. The `_about` text says: seeded from the Tao app; review every entry with `scripts/list-readings.mjs --all`.
- [ ] **Step 5: Scripts in `package.json`.** `"audio": "node scripts/build-audio.mjs"`; `"check": "node scripts/check-content.mjs && node scripts/check-core.mjs && node scripts/check-audio.mjs"`.
- [ ] **Step 6: Run the tests.** Expected: PASS.
- [ ] **Step 7: Run V.** Expected extra line: `no recordings`.
- [ ] **Step 8: Run** `npm run audio -- --estimate --all`. Expected: 64 Chinese lines, up to about 165,000 billable characters (fewer phoneme tags before Task 10), and the cost lines. No network call.
- [ ] **Step 9: Docs.** `docs/template.md`: the Listen build bullet (pack supplies `listenSegments`, the pause rule, `listen-config.mjs` with units, labels, and the gcloud configuration and project, and the readings file). `CLAUDE.md`: `npm run audio`, `node scripts/check-audio.mjs [--all]`, `node scripts/list-readings.mjs` in Commands, and a **Listen** rule (gcloud configuration `tao`, project header, voices).
- [ ] **Step 10: Commit.** `git commit -m "Listen: core recording library, the Chinese pipeline, and a readings audit seeded from the Tao app"`

---

### Task 10: Reading decisions for every spoken character (content)

**Files:**
- Modify: `scripts/audio-readings.json`
- Test: extend `tests/listen-pack.test.js`

- [ ] **Step 1: Write the failing test.**

```js
test('every character that needs a reading has a decision', () => {
  const errs = text.flatMap((t) => validateReadings(t.n, listenSegments(t), readings, lex, { who: `hexagram ${t.n}` }));
  assert.deepEqual(errs, []);
});
```

- [ ] **Step 2: Run** it. Expected: FAIL with about 231 `needs a reading decision` lines.
- [ ] **Step 3: List the work.** Run `node scripts/list-readings.mjs --undecided`, then `--all`.
- [ ] **Step 4: Decide each character.** Rules:
  1. Read the gloss for that place (the listing prints it). For the characters of a hexagram name, follow `name.py` in that hexagram's file.
  2. One reading for every place in the book → `chars`. A reading that changes by place → `chars` for the usual one, and an `at` entry for each other place (`"N:seg:k": { "ch", "py", "ctx" }`, `ctx` 3–5 characters around it).
  3. A reading the lexicon lacks → `extra` with `why` (one line, our own words).
  4. `engine` stays `一`, `不` (the voice handles their tone changes).
  5. Check these first; they often differ by place: 見 (xiàn "appear" / jiàn "see"), 亨 (hēng / xiǎng "offer"), 說 (shuō / yuè / tuō), 畜 (xù / chù), 行 (xíng / háng), 中 (zhōng / zhòng), 長 (cháng / zhǎng), 朝 (zhāo / cháo), 樂 (lè / yuè), 為 (wéi / wèi), 相 (xiāng / xiàng), 重 (zhòng / chóng), 喪 (sàng / sāng), 少 (shǎo / shào), 女 (nǚ / rǔ), 號 (háo / hào), 舍 (shě / shè), 食 (shí / sì), 惡 (è / wù). Also review every seeded entry: a Tao default can be wrong here.
  6. When unsure, keep the usual modern reading and list the place in the report.
- [ ] **Step 5: Run the test.** Expected: PASS.
- [ ] **Step 6: Second review.** A second reviewer reads the `--all` output against the glosses before any recording. Fix what they find. Run the test again.
- [ ] **Step 7: Run V.**
- [ ] **Step 8: Commit.** `git commit -m "Listen: a reading decision for every spoken character of the 64 hexagrams"` Report: the `at` places, the `extra` entries, and the unsure places.

---

### Task 11: The English pipeline (no API call)

**Files:**
- Create: `scripts/core/listen-en.mjs` (port of `$TAO/scripts/lib/listen-en.mjs`)
- Create: `scripts/core/align.mjs` (port of `$TAO/scripts/lib/align.mjs`)
- Modify: `scripts/core/listen-build.mjs`, `scripts/core/listen-check.mjs`
- Modify: `app/js/text/sections.js` (add `listenSections`)
- Create: `scripts/audio-en-lexicon.json`
- Test: `tests/core/listen-en.test.js`, `tests/core/align.test.js`; extend `tests/core/listen-build.test.js`, `tests/core/listen-check.test.js`, `tests/listen-pack.test.js`

**Interfaces:**
- Produces (`listen-en.mjs`): the Tao exports, with `SECTION_PAUSE = '[pause long]'`. `buildEnMarkup(sections)`, `enPronunciations(sections, ipa)`, `enSource(sections, ipa) → { markup, count, words, pronunciations }` take `sections: string[][]`. Inside a section, lines join as in the Tao app. The last line of a section ends with `SECTION_PAUSE` instead of its own pause, except the last section. `romanizedCandidates(renderings: string[][], ipa)` is unchanged.
- Produces (`align.mjs`): the Tao exports, with `sttEndpoint(project) = `https://us-central1-speech.googleapis.com/v2/projects/${project}/locations/us-central1/recognizers/_:recognize`` in place of `STT_ENDPOINT`, and `recognize(pcm16k, { ffmpeg, post, project })`.
- Changes (`listen-build.mjs`): `enLanguage(cfg)` and the English speak step (`enTimes`, `enCheckTimes`, `spreadTimes` as in the Tao app) use `cfg.sectionsOf` and `cfg.gcloud.project`. `--en` selects English.
- Changes (`listen-check.mjs`): the Tao English checks, with `sectionsOf`.
- Produces (`app/js/text/sections.js`): `listenSections(r) = r ? [r.judgment.rendering, r.image.rendering, ...r.lines.map((l) => l.rendering)] : null`.

- [ ] **Step 1: Write the failing tests.** Port `$TAO/tests/listen-en.test.js`. Replace `buildEnMarkup on passage 1…` with an inline two-section fixture. Move `the lexicon has the required readings` and `romanizedCandidates over all 81 renderings is empty` to the pack test (64 renderings). Add `sections are joined by [pause long]`. Port `$TAO/tests/align.test.js` (`sttEndpoint('p')` contains `/projects/p/`). Port the English build tests of `$TAO/tests/listen.test.js` (lines 293–365; replace the passage 30 case with inline times) and the English check tests (lines 388–420). Pack tests:

```js
test('English sections are judgment, image, then each line', ...);
test('no English word looks romanized without a pronunciation', ...);  // romanizedCandidates(hexes.map((r) => listenSections(r).flat()), ipa) deepEqual []
```

- [ ] **Step 2: Run** them. Expected: FAIL.
- [ ] **Step 3: Port the two libraries. Extend the build and the check. Add `listenSections`.**
- [ ] **Step 4: Build the English lexicon.** Start from `$TAO/scripts/audio-en-lexicon.json`. Add each word that the pack test reports, with an IPA form of its Mandarin reading. Run the test again.
- [ ] **Step 5: Run the tests.** Expected: PASS.
- [ ] **Step 6: Run V,** then `npm run audio -- --en --estimate --all`. Expected: 64 English lines, about 71,000 billable characters and about 52 audio minutes.
- [ ] **Step 7: Commit.** `git commit -m "Listen: English pipeline with Chirp 3 HD and Speech-to-Text alignment"`

---

### Task 12: Listen on the hexagram page, and the first two recordings

**Files:**
- Modify: `app/js/views/hexagram.js`, `app/js/text/data.js` (`getListen`), `app/js/text/pack.js` (`configureListen`), `app/js/text/sections.js` (`expectedChars`, `expectedWords`), `app/css/app.css` (if the rows need spacing)
- Modify: `scripts/dev/drive.mjs` (Chrome flags `--autoplay-policy=no-user-gesture-required` and `--mute-audio`)
- Create (generated): `app/audio/listen/01.*.mp3`, `02.*.mp3`, `app/data/listen.json`
- Modify: `app/js/views/about.js`
- Test: extend `tests/listen-pack.test.js`

**Interfaces:**
- Consumes: `listenRow`, `followPage`, `sameSequence`, `configureListen` (Task 8); `wordsOf`, `plainLine`, `passageChars` (`core/markup.js`); `planLine`, `wrapWords`, `wordCell` (Task 8); `listenSegments`, `listenSections` (Tasks 9, 11).
- Produces (`app/js/text/sections.js`): `expectedChars(t) = passageChars(listenSegments(t)).map((c) => c.ch)`; `expectedWords(r) = listenSections(r).flat().flatMap((l) => wordsOf(plainLine(l)).map((w) => w.word))`.
- Produces (`app/js/text/data.js`): `getListen() → Promise<object | null>` (`data/listen.json`, `null` on error).

Page rules (`views/hexagram.js`):
- Each Chinese block gets `data-zh-seg`: the judgment `zhBlock` 0; the image 1; line `i` label 2 + 2i; line `i` text 3 + 2i. The label becomes `h('span', { lang: 'zh-Hant', 'data-zh-seg': … }, [...ln.label].map((c) => h('span', { class: 'lc', text: c })))`. It looks the same.
- `renderBlock(lines, ctx, sec)` puts each non-empty line in `span.rl` and marks the block with `data-en-sec` (judgment 0, image 1, line `i` 2 + i).
- Chinese cells: the `.han, .lc` elements of the `[data-zh-seg]` blocks, in seg order. English cells: `wrapWords` over each `.rl`, in sec order.
- Show a row only when `sameSequence(expected, actual)` is true and `rec.n` equals the cell count. Otherwise log `hexagram N: page and recording disagree` with `console.error`, and show no row.
- Put the rows (Chinese first) right after the moment, or after the header when there is no moment. They must be direct children of `article.hex`: a sticky row sticks only inside its parent box.
- Each row uses `followPage({ lineEls, lineOf, row: () => rowEl })` for `onIndex` and `onPress`.

- [ ] **Step 1: Write the failing test.**

```js
test('the page reads what was recorded', () => {
  for (const [n, e] of Object.entries(listen.zh)) assert.equal(e.n, expectedChars(text[n - 1]).length, `zh ${n}`);
  for (const [n, e] of Object.entries(listen.en)) assert.equal(e.n, expectedWords(hex(Number(n))).length, `en ${n}`);
});
test('expectedWords counts the words the English source counts', ...);  // all 64: enSource(listenSections(r), ipa).count === expectedWords(r).length
```

- [ ] **Step 2: Run** it. Expected: FAIL (`listen.json` missing, `expectedChars` not exported).
- [ ] **Step 3: Record hexagrams 1 and 2.** Run `npm run audio -- --estimate 1 2`, then `npm run audio -- 1 2`, then `npm run audio -- --en 1 2`. Expected: each prints `hexagram N: NN.zh.<h8>.mp3, <marks> marks, <s> s`; English prints `matched <a> of <b> words`. A first run asks `gcloud` for a token with `--configuration=tao`.
- [ ] **Step 4: Write the page changes, `getListen`, `configureListen({ app: PACK.app })`, and `sections.js` helpers.** Change `drive.mjs`.
- [ ] **Step 5: About.** Add a Listen credit: recordings made with Google Cloud Text-to-Speech (a Mandarin WaveNet voice and an English Chirp 3 HD voice); word timings from Google Speech-to-Text.
- [ ] **Step 6: Run the tests, then `node scripts/check-audio.mjs`.** Expected: PASS; `audio check: ok`.
- [ ] **Step 7: Run P** with `npm run serve`:

```sh
node scripts/dev/drive.mjs 'http://localhost:5174/#/h/1' "$SHOTS" '[{"wait":1500},{"shot":"h1-listen"},{"eval":"[...document.querySelectorAll(\".listen-row .listen-btn\")].map((b) => b.textContent)"},{"eval":"document.querySelector(\".listen-row .listen-btn\").click(), 1"},{"wait":3000},{"eval":"document.querySelectorAll(\".han.now, .lc.now\").length"},{"shot":"h1-playing","full":false}]'
node scripts/dev/drive.mjs 'http://localhost:5174/#/h/2' "$SHOTS" '[{"wait":1500},{"eval":"document.querySelectorAll(\".listen-row\")[1].querySelector(\"button\").click(), 1"},{"wait":3000},{"eval":"document.querySelectorAll(\".w.now\").length"},{"shot":"h2-english","full":false}]'
node scripts/dev/drive.mjs 'http://localhost:5174/#/h/3' "$SHOTS" '[{"wait":1500},{"eval":"document.querySelectorAll(\".listen-row\").length"}]'
```

Expected: two buttons, `"▶︎ Listen in Chinese"` and `"▶︎ Listen in English"`; one lit cell while playing; the playing row sticks to the screen bottom; hexagram 3 shows `0` rows (not recorded yet); `scrollWidth 390`; no `EXCEPTION`.
- [ ] **Step 8: Run V.**
- [ ] **Step 9: Commit.** `git commit -m "Listen: rows on the hexagram page; hexagrams 1 and 2 recorded"`

---

### Task 13: Record all 64 hexagrams (long-running)

**Files:**
- Create (generated): `app/audio/listen/*.mp3`, `app/data/listen.json`

- [ ] **Step 1: Gate.** Task 10 is done and reviewed. Run `npm run audio -- --estimate --all` and `npm run audio -- --en --estimate --all`. On 2026-11-27 the full run was up to about 165,000 Chinese and about 71,000 English characters, and about 52 STT minutes: under US$1 inside the free tiers (STT only), under US$4 at full list price. When the total is over US$10, stop and ask Billy.
- [ ] **Step 2: Chinese.** Run `npm run audio -- --all 2>&1 | tee "$SHOTS/audio-zh.log"` in the background. Each hexagram is saved on its own, so a stop loses at most one. A rerun skips every hexagram that is up to date. Expected: 62 new lines and 2 `up to date`; exit code 0.
- [ ] **Step 3: English.** Run `npm run audio -- --en --all 2>&1 | tee "$SHOTS/audio-en.log"` in the background. Expected: 62 new lines with `matched` counts at or over 90 %. When one fails, the run goes on; rerun only those numbers (`npm run audio -- --en 7 31`).
- [ ] **Step 4: Check.** Run `node scripts/check-audio.mjs --all`. Expected: `audio check: ok`. Run `npm run precache`.
- [ ] **Step 5: Spot check on the phone.** Run Task 12's first drive command for hexagrams 1, 31, and 64. Expected: as in Task 12.
- [ ] **Step 6: Run V.**
- [ ] **Step 7: Commit.** `git commit -m "Listen: recordings for all 64 hexagrams"` (about 35 MB of MP3).

---

### Task 14: Deploy and the live smoke test

**Files:**
- Modify: `docs/TODO.md` (tick "Ported later from the Tao app: passkey sync, search, Listen (audio), analytics.")
- Modify: `docs/template.md` (final read: the four features are under "What the core gives you"; "Still in the Tao app only" names only art galleries, stroke-order brushwork, and the margin notes)

- [ ] **Step 1: Run V,** then `node scripts/check-audio.mjs --all`. Expected: as in V; `audio check: ok`.
- [ ] **Step 2: Remote schemas.**

```sh
npx wrangler d1 execute yijing-analytics --remote --file worker/analytics-schema.sql
npx wrangler d1 execute yijing-sync --remote --file worker/sync-schema.sql
```

Expected: both report success. The schemas use `IF NOT EXISTS`, so a rerun is safe.
- [ ] **Step 3: Deploy.** Run `npm run deploy`. Expected: Wrangler uploads the assets and prints the `yijing.tensor.group` route.
- [ ] **Step 4: Live smoke test** (run the HTTP checks with Node `fetch` or curl):

| Request | Expected |
|---|---|
| `GET https://yijing.tensor.group/` | 200; the page has no `cloudflareinsights` |
| `GET /api/session` | 200 `{"account":null}` |
| `POST /api/e` body `{"ev":"view","path":"/smoke"}` | 204 |
| `GET /api/e` | 405 |
| `GET /model/potion-r29k-256-q4.json` | 200 |
| `GET /<listen.json zh["1"].file>` with `Range: bytes=0-99` | 206 |
| `GET /.assetsignore` and `sw.js` | 404, and `sw.js` does not name `.assetsignore` |

Then run `scripts/analytics.sh 1`. Expected: the `/smoke` view. Then run P against the live site for `#/search?q=waiting`, `#/h/1`, and `#/journal`. Expected: as in Tasks 4, 6, and 12.
- [ ] **Step 5: Billy's phone test** (Brave on iPhone, then a second device). Create a passkey from the sync card after a cast. Write an entry. Sign in on the second device. See the entry there. Delete the entry on one device; see it go on the other. Play Listen in both languages; check that the screen stays on during play. Open a search result for a line. Turn off sync with "Keep it here".
- [ ] **Step 6: Commit** the docs. `git commit -m "Docs: sync, search, Listen, and analytics are core features now"` Then follow superpowers:finishing-a-development-branch.

---

## Risks and open questions

Each item ends with the recommended call.

1. **Passkeys in Brave on iPhone.** The Tao app works there, but this origin is new. Automated tests cannot run a real ceremony. **Call:** Billy runs Task 14 Step 5 before anyone else uses sync.
2. **Wrong readings are baked into the audio.** 231 characters have no seed, and 178 seeds come from another text. **Call:** do the second review in Task 10 before Task 13. One hexagram costs cents to record again.
3. **The free tiers are shared with the Tao app** (same Google project). **Call:** trust `--estimate` at list price. Stop when it is over US$10.
4. **Repository size.** About 35 MB of MP3, 4 MB of model, and 4 MB of index go into git. The Tao app does the same. **Call:** accept now. Move media to R2 when the library of texts passes about 200 MB.
5. **The model's MIT notice.** The Tao app credits the model on About but ships no notice file. **Call:** add `app/model/LICENSE.txt` with the text from the model card, in both apps, as a follow-up.
6. **Font subset.** `scripts/subset-fonts.sh` does not read `app/data/translators.json`. A Han character only there falls back to a system font in a search result. **Call:** add that file to the subset script if Task 6 shows a fallback glyph.
7. **Header width at 390 px.** Brand, four links, search, and theme fill the bar. **Call:** port the Tao narrow-phone rule (Task 6). If it still overflows, shorten the nav padding further. Do not drop a link.
8. **English does not read line labels.** No English label words on the page could light. **Call:** keep it so. The 700 ms pause and the highlight show where a line starts.
9. **Chinese reads labels (`初九`).** This changes the label markup to spans (no visual change). **Call:** keep it. It matches how the text is recited.
10. **`/api/e` accepts any POST,** as in the Tao app. Events are allow-listed and clipped. **Call:** keep it.
11. **The Tao app keeps its own copies** of these modules. **Call:** do not back-port now. The TODO item "move core/ into its own repo" covers it.
12. **Rate-limit ids are per account.** 4201–4203 must not be used by another Worker. **Call:** search the other repos on this account for `namespace_id` before Task 3 Step 6.
13. **`docs/TODO.md` says "Meditations is next".** Listen and pronunciation are Han-only in parts (`listen-ssml.mjs`, `audio.js`, `readings-audit.mjs`). **Call:** leave them in the core. A Greek pack does not call them. Generalize when Meditations needs Greek audio.

---

## Amendments from the plan review (binding; they override the tasks above)

1. **Task 1 — check-core and the precache block.** `checkCore` removes the text between `// <precache>` and `// </precache>` in `sw.js` before it applies the word rules, because `build-precache` writes `const APP = 'changes';` there. Test: a quoted app id inside the block passes; the same string outside the block fails.
2. **Task 2 — no pack words in core comments.** The `core/track.js` doc example uses `track('cast', 'a 14')`, not `yarrow`.
3. **Task 4 — restore the snapshot.** After "Use only this account's journal" (`adopt('replace')`), the local journal is in `changes.journal.snapshot`. The Journal page shows a restore box (as `$TAO/app/js/views/journal.js:45-55`): it validates the snapshot, merges it, calls `persist()`, and removes the key. Put the logic in `core/sync-ui.js` as a helper. Test: replace, then restore, and the entries come back.
4. **Task 4 — Undo after Remove.** In `views/journal.js`, Undo sets `updatedAt = after(tomb.deletedAt, now)`, so the revived entry beats its own tombstone when the device clock is behind.
5. **Task 6 — line scroll timer.** `hexagramView` starts the `?l=P` scroll only after its last `await` and after `fill()` has put the page in the document.
6. **Task 7 — vendor-audio root.** `scripts/core/vendor-audio.py` takes the app folder as an argument (default `Path(__file__).resolve().parents[2] / 'app'`).
7. **Task 8 — followPage test.** Inject `events`, `scrollBy`, and the viewport into `followPage`, as `createPlayer` does. Test that a press brings the follow back and that the listeners are removed on `hashchange`.
8. **Task 9 — pause after a closed clause.** When a segment ends in `。` and no clause is open, `buildSsml` puts the break after the last closed clause. Test with a segment that ends in `。`. Segment counts: `2 + 2 × lines` is 14 for six lines and 16 for seven (hexagrams 1 and 2).
9. **Task 12 — where the Listen rows go.** The active row sticks to the screen bottom, so a row must sit below the text it follows. Put the Chinese and English Listen rows after the lines section (before the translators). Drive check: click Listen, scroll to line 6, and confirm `.listen-row.active` is inside the viewport.
10. **Task 14 — wrangler.** Set `"workers_dev": false`, so the app is not served on a `*.workers.dev` origin where passkeys fail.
