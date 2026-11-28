# About story cards Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Six tappable story cards at the top of the About page, then public-domain photos.

**Architecture:** Card content is data in a new pack module `app/js/text/story.js`. A new view module `app/js/views/about-story.js` builds the cards with `h()`/`s()` and exports `storyCards()`; `about.js` puts them first. Photos live in `app/art/lazy/`, which the precache list skips, so the service worker caches each one on first view.

**Tech Stack:** Vanilla ES modules, `node --test`, the app's CSS variables.

**Spec:** `docs/superpowers/specs/2026-11-28-about-story-design.md`

## Global Constraints

- CSP same-origin; no `innerHTML`, no inline style or script; build with `h()`, `s()`, `fill()`.
- Phone first, 390 px; taps ≥ 44 px; dark theme uses the same variables.
- No side scrolling; no text over text; the faint character sits lower right, `aria-hidden`.
- Shuowen quotes must be in `sources/shuowen.txt`; excavated items are "reported".
- Modern people (Jung, Cage, Dick) have no photo.

## Review Focus

- Dark theme: the opening card and the faint character stay readable.
- 320 px width: the 2⁶ row and the timeline do not overflow (`scrollWidth` equals the viewport).
- Keyboard and screen reader: every tappable thing is a `<button>` with `aria-expanded` or `aria-pressed`.
- `#/about?s=translators` still scrolls to the translators.
- A missing photo file leaves the card readable (alt text, no layout jump: width and height set).

---

### Task 1: Story data and the binary helper

**Files:** Create `app/js/text/story.js`; Test `tests/story.test.js`.

**Interfaces — Produces:** `NAMES: {label, zh?, text}[]`, `YI_STEPS: {title, text, draw: 'lizard'|'sunmoon'|'char'}[]`, `WHEN: {zh, text}[]`, `TIMELINE: {year: number, when: string, book: string, world: string, more: string, photo?: string}[]` (year ascending, BCE negative), `PEOPLE: {id, zh, name, dates, story, photo?}[]`, `binaryOf(bits: number[6]) → {bits: string, value: number}` (top line first).

- [ ] Tests: `binaryOf([1,0,1,0,1,0])` → `{bits:'010101', value:21}`; all 64 `bitsOf(n)` give distinct values 0–63; TIMELINE years ascending; every PEOPLE entry has a story; Jung, Cage, Dick have no `photo`.
- [ ] Implement; run `node --test tests/story.test.js`.

### Task 2: The cards

**Files:** Create `app/js/views/about-story.js`; Modify `app/js/views/about.js` (cards before `#why`; the old "Why read it" and "Where it came from" text stays below as reading), `app/css/app.css`; Test `tests/about-story.test.js` (uses `tests/core/helpers/fake-browser.js`).

**Interfaces — Consumes:** Task 1. `hexFigure`, `numberOf` from the pack. `index.json` names via `getIndex()`.
**Produces:** `storyCards(index) → Element[]`.

- [ ] Tests: six `section.story-card`; tapping the 易 button walks `YI_STEPS` and wraps; tapping a toy line updates `.lz-bits` and the link `#/h/N` (numberOf); tapping a person sets `aria-expanded="true"` and shows the story; tapping a timeline row opens its detail.
- [ ] Implement; CSS per mockup v4 (seal header, faint `.ghost` char, people grid, timeline grid).
- [ ] `npm test`, `npm run check`, `npm run build`; screenshot at 390 and 320 px, light and dark, with `scripts/dev/drive.mjs`.

### Task 3: Photos

**Files:** Add `app/art/lazy/*.jpg`; Modify `scripts/build-precache.mjs` (skip `art/lazy/`), `tests/core/precache.test.js`, `story.js` (`photo` fields), `about.js` Sources (one credit per photo), `CLAUDE.md` (one line on `art/lazy/`).

- [ ] Test: `listFiles()` leaves out `art/lazy/x.jpg`.
- [ ] Copy only photos whose licence page was read; `<img loading="lazy" width height alt>`; credit each.
- [ ] `npm test`, `npm run check`, `npm run build`; screenshot.
