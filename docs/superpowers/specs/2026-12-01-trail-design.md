# Trail: keep the reader's place across taps, drawers, and pages

Date: 2026-12-01. Apps: Yi Jing (this repo), Tao Te Jing (`../tao-of-power`), Library (`../library`).
Revised after a deep design panel (astra, opus, kimi, flash, fable): see "Panel changes" at the end.

## Intent

Billy reads on a phone. A tap on a note, a character, or a link moves the reader to a drawer or to
another page. Today the reader can lose the place they came from. The goal: the reader always sees
where they went and where they came back to. Billy's words: "This will help users navigate
throughout the text."

## What the reader sees

1. **Tap.** The tapped thing blinks. The drawer or the new page shows about 160 ms later.
2. **Drawer in a drawer.** The new level slides in from the right. A Back button or a breadcrumb
   slides the old level in from the left. A finger swipe back does not slide (the finger already
   moved the panel).
3. **Back in a drawer.** The old level shows at the same scroll position, with the tapped thing at
   the same height. The tapped thing blinks and gets focus.
4. **Close the drawer.** The tapped thing on the page is on screen, blinks, and gets focus.
5. **Back to a page.** After a link to another page and Back, the page shows the tapped link at the
   same height. The link blinks and gets focus. This applies to all three sites.
6. **Tao, English to Chinese.** A tap on a rendering line, on plain words (not a note or a
   character), scrolls to the Chinese column. The column scrolls sideways to the matching clauses.
   Those clauses blink, and the characters whose gloss matches a word in the line show stronger.
   A note drawer opened from a rendering line has a button "Show this line in the Chinese" (for
   lines with no plain words, and for keyboard and screen-reader use). A chip "↑ Back to the
   English" stays until the reader taps it, the line is on screen again, or the page changes.
7. **Tao, journal order.** Lists sort by `createdAt`, latest first, entry id as tiebreak: the list on
   a passage page, and the margin notes on the Journal page inside each passage.
8. **Tao, margin-note list.** The end of a passage page lists its margin notes in page order. A tap on
   one scrolls up to its block, blinks it, and opens that margin note's drawer with that entry in
   focus. Closing it blinks the margin tab.

## Goals, non-goals, anti-goals

- Goal: one shared `trail.js`, the same bytes in all three apps, with no imports and no pack words
  (`check-core.mjs`), with drift tests.
- Goal: works with the back gesture, the drawer swipe, Back and Close buttons, and breadcrumbs.
- Non-goal: reopening a drawer after Back from another page.
- Anti-goal: lag. No click is stopped or replayed. Keyboard activations (`detail === 0`) and reduced
  motion get no wait.
- Anti-goal: a broken sheet history. The counting (`pending`, `queued`, `go`) does not change. Every
  writer of `history.state` keeps the fields it does not own.
- Anti-goal: a blink the reader did not ask for, or a blink on the wrong element. When a match is
  not sure, restore the scroll only.

## Approaches

- **A. Shared module, blink-only tap listener, wait inside the sheet and the router (chosen).**
- A2. Capture-phase listener that stops the click and replays `el.click()` after 160 ms. Rejected by
  all five panel seats: stale elements, double taps, lost activation and focus, SVG anchors.
- B. Per-view code. Rejected: many views, three apps, drift.
- C. Keep drawer bodies alive. Rejected: the sheet rebuilds on each show by design (Tao `onClose`,
  drafts).

## Design

### `trail.js` (`book-of-changes/app/js/core/`, `tao-of-power/app/js/`, `library/site/`)

- `TARGETS = 'a[href], button.mark, button.han, [data-trail]'`: what blinks on a tap and on a return.
  `[data-nav]` links blink on tap but are not restore targets.
- Tap listener (`startTrail()`), capture phase on `document`, passive: it never stops a click. For a
  trusted primary click with no modifier:
  - `tap = { el, at, kb }` for any `button` or `a` (kb: `e.detail === 0`); cleared by `setTimeout(0)`.
    `takeTap()` returns it during the same task. `openNote` and `openChar` call it before their
    `await`, so the origin never depends on a time window.
  - `blink(el.closest(TARGETS))` when there is one.
- Leaving: a bubble-phase `click` listener on `window` (after the page's own handlers). When an in-app
  link was activated and the click was not `defaultPrevented`, it calls `leave(el)`. `leave(el)`
  writes `trail = { y: scrollY, rec }` into the current entry with `replaceState({...history.state,
  trail})`. `rec` is the record of `el` in `#view`, or of the sheet's level-1 origin when `el` is in
  the sheet. Code that sets `location.hash` itself (Yi picker, Tao draw) calls `leave(el)` first.
- `waitLeft(at)`: ms left of the 160 ms wait since `at` (0 for keyboard or reduced motion).
- Records: `recordOf(root, el) = { idx, text, href, before, after, top }`; `before` and `after` are the
  texts of the neighbor targets; `top` is the offset of `el` inside its scroller. `findRecord(root,
  rec)`: the target at `idx` when text and href match; else the candidates with the same text and
  href whose neighbors match, nearest to `idx`; one-character text with more than one candidate and
  no neighbor match gives null. Skips elements with no layout box.
- `alignTo(el, top, scroller)`: scroll so `el` sits at `top`, clamped below the sticky bar and inside
  `visualViewport`. `restore(fn)`: runs `fn` now, then again on `#view` mutations and resizes until it
  returns true and the layout is still, for 2 s at most; any reader input stops it. `restoring()` is
  true while it runs.
- `blink(el)`: adds `trail-blink` (CSS animation) or, under reduced motion, `trail-mark` (a static
  outline and tint, removed by a 600 ms timer).
- `history.scrollRestoration = 'manual'` in the two apps.

### Sheet (`sheet.js`)

- `openSheet({ …, origin })`: `origin` is a tap (from `takeTap()`), or an element. When the tap is in
  the body, the current top level gets `ret = { ...recordOf(bodyEl, el), scrollTop }`. When the sheet
  opens, level 1 gets `origin = { el, rec: recordOf(view, el), top }`.
- The wait: `openSheet` pushes the level and history at once, as today. It delays only what shows
  (`render('fwd')`, or the panel `in` class on first open) by `waitLeft(tap.at)`, behind a token that
  any later `render`, `hide`, or `openSheet` cancels.
- `render(dir)`: `'fwd'` slides from the right; `'back'` slides from the left, restores `scrollTop`,
  finds `ret`, aligns, blinks, focuses. `popTo` and the history trim path use `'back'`; a gesture back
  sets `gesture = true` and skips the slide.
- `closeAll({ leaving })`: the router and "Read more" pass `leaving: true`. Otherwise `hide()` waits
  for the slide-out (280 ms; none under reduced motion), then finds the origin (the element when
  still connected, else its record), aligns it only when off screen, blinks and focuses it. A
  `hashchange` or reader input cancels this.
- `sheetOrigin()` exports the level-1 origin for `leave()`.
- Line 41 keeps other fields: `const { sheet, ...rest } = history.state; replaceState(rest, '')`.

### Routers

- A `popstate` listener stores `back = e.state?.trail` only when `location.hash` differs from the hash
  last routed. `route()` takes `back` once at its start. Synthetic `hashchange` events and sheet
  `go()` moves never see it.
- `route()` waits `waitLeft(tap.at)` before `fill` (the old page shows the blink).
- After `fill`, with `back`: `restore()` scrolls to `back.y`, finds `back.rec`, aligns, blinks,
  focuses. Without it: today's rule. `scrollSoon()` does nothing while `restoring()`.
- Search keeps history state (`replaceState({...history.state}, …)` in `search-view.js:191`, Tao
  `views/search.js:153`, Library `site/search/page.js:189`).

### Library

- `site/trail.js` and `site/trail-page.js` on every page. No wait: the browser keeps the old page on
  screen until the new one paints, so the tap blink shows.
- Leaving by a same-site or app link writes `trail` into `history.state` of the current entry.
- `pageshow` with a back or forward move: find, align, blink, focus. A bfcache return keeps the
  browser's scroll and only blinks. Same-document `#section` links: blink the section heading.
- Atlas: on dialog close, blink and focus the gallery item that opened it.

### Tao: English to Chinese

- `zhClauses(segments)` in `markup.js` gives the clauses (end at `，；。：！？,﹕﹗`, at least one Han
  character). The view builds its clauses from it (one rule) and sets `data-clause`.
- `scripts/build-align.mjs` (in `npm run build`) writes `app/data/align.json`:
  `{ "<n>": { hash, lines: [ { c: [from, to], hot: [charIndex…] } | null ] } }`. `hash` is the hash of
  the rendering and the clauses; `npm run check` fails when a passage's hash is stale.
- Draft: a monotone DP over lines and clauses (anchors may repeat, so a clause can serve two lines;
  same-anchor penalty 2, distance penalty 4, Han in note titles or the line +3, gloss word +1.5);
  an orphan clause goes to the neighbor line with the higher raw score (next on a tie).
- `scripts/align-overrides.json`: `{ "<n>": { "<line>": [from, to] | null } }` wins over the draft.
  The build prints lines with a low score margin; they get a human review before ship.
- `hot`: characters in the range whose gloss or lexicon senses share a stem with a line word.
- Tap guards: ignore a click with a text selection, a click on a target, and a click within 300 ms
  after a scroll. The jump sets the column's `touched` flag, so the column does not snap back.
- Focus moves to the first clause character on the jump; the chip returns focus to the line.

### Tao: journal and margin list

- `byNewest(a, b)` (exported, tested): `createdAt` descending, then id.
- `marginTabs()` returns `openAt(key, entryId)`. The passage page adds "Margin notes" after the
  journal box, rebuilt on `onChange`.

### CSS

- `trail-blink`: two pulses of `--wash` background with a `--seal` outline, 700 ms. `trail-mark`:
  static outline and tint. Both have `forced-colors` outline.
- `slide-from-right`, `slide-from-left`: `translateX(±40%)` and opacity, 220 ms; none under reduced
  motion.

## Tests

- `trail.js`: `findRecord` (exact, shifted, neighbor tie-break, ambiguous → null), `waitLeft`, the
  popstate capture rule as a pure function `returnFor(state, hash, lastHash)`.
- Drift tests in Tao and Library (skip without the sibling repo).
- Tao: `zhClauses` count equals the column's clause count (view uses it); `align.json` entry count and
  hash per passage; spot checks (16 "bright" → 知常曰明, hot 明; 1 "Nameless" → 無名; 52 "Use the
  light" → 用其光); `byNewest`.
- Browser (`scripts/dev/drive.mjs` with a new trusted `tap` step through CDP `Input`): note, nested
  note, Back, close; page link and Back; search result and Back; double tap; Read more; a link from a
  nested sheet and Back; reduced motion.

## Panel changes (2026-12-01, deep panel)

Click replay removed; origin passed explicitly; popstate capture in place of a flag; neighbor-aware
records with no guess; `closeAll({ leaving })`; restore retry for late content and priority over
`scrollSoon`; state writers keep fields; Library per-entry state; chip with no timer; focus moves;
static reduced-motion mark; no slide after a gesture; explicit drawer control for fully marked
lines; alignment overrides, staleness hash, and low-margin review; sort by `createdAt`.
