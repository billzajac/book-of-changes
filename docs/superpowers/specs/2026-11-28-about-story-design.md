# About page: the story cards

## Intent

The reader should leave the About page wanting to cast. The page shows why and
when people open the book, its history beside world history, its names and its
key character, the people who read it, and what a hexagram is. It does this
with short, tappable cards, not long text. (Billy, 2026-11-28.)

## Goals

- One About page (Billy chose this over a separate Story page). The new cards
  come first; the reference parts (translation, terms, translators, privacy,
  sources) stay below them.
- Cards look: each section is a soft tinted card. Header: a small red seal
  with one character, a small label, a clear title. A very faint large
  character sits in the lower-right corner, behind the text, and never under
  a title or label. (Mockup v4, approved.)
- Cards, in order:
  1. **Names** (dark opening card): 易經, "The Book of Changes", chips I Ching,
     Yijing, Zhouyi 周易, Book of Changes, 易 Yi; a tap explains each name.
  2. **The word 易**: tap the character to step through the lizard (Shuowen),
     sun over moon (Shuowen, quoting 祕書), the three meanings.
  3. **Why and when**: four tiles (turning point, two choices, an ordinary
     morning, seeing a question whole) and "It does not predict."
  4. **Timeline**: the book's story on the left, the rest of the world on the
     right, Shang to the 20th century. A tap opens a row's detail (and photo).
  5. **People**: a two-column grid, no side scrolling. A tap opens the card to
     full width with a one-line story.
  6. **What a hexagram is**: six lines bottom up, two trigrams, a kind of time;
     why cast; 2⁶ = 64; Leibniz binary toy (tap a line; the number and the
     hexagram's name update, with a link to it); 4⁶ = 4,096 casts; a
     "Cast a hexagram" button.

## Non-goals and anti-goals

- No side scrolling. No text over text. No new libraries, fonts, or CDNs.
- Not a second page; not a rewrite of the reference sections.
- No copyrighted photos. Modern people (Jung, Cage, Dick) get a letter avatar.

## Constraints

- CSP: same-origin only, no inline styles or scripts, no `innerHTML`. Build
  with `h()` / `s()`; SVG drawings in code.
- Phone first (390 px, Brave). Tap targets 44 px. Works in dark theme.
- Facts follow the existing About text and the scholarship rules: Shuowen
  quotes are in `sources/shuowen.txt`; excavated readings are "reported".

## Approaches

1. **Cards now, photos as a second step** (chosen). Drawn figures and seal
   avatars first; then public-domain photos, each after a licence check,
   lazy-loaded and cached on first view, not precached.
2. Everything at once: later and a larger change.
3. No photos: lightest, but loses the "this is real and old" feeling.

Billy chose 1 and asked to go on to the photos without a stop.

## Calls made by Claude (for Billy to check)

- Card data lives in a new pack module `app/js/text/story.js`; the view code in
  `app/js/views/about.js`; styles in `app/css/app.css`.
- Timeline left lane is "The book" (mostly China, plus Leibniz, Legge,
  Wilhelm); right lane is "Elsewhere".
- People: Fu Xi, King Wen, Confucius, Wang Bi, Shao Yong, Zhu Xi, Leibniz,
  Legge, Wilhelm, Jung, Cage, Philip K. Dick.
- Photos go in `app/art/lazy/` (skipped by the precache list), credited in Sources, `loading="lazy"`; the
  service worker caches them on first view.
- The binary toy reads the figure from the top line down, as in the mockup.
