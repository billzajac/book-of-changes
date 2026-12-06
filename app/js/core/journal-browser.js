// The journal browser: one search box, filters (units, dates, kinds), sort, month groups, and a second group
// "Close in meaning" ranked by the app's static-embedding model. One file, no imports: the core of every text
// app holds it, and apps outside the core (a classic-script app) load a byte copy with import().
// The app passes an adapter (see journalBrowser below); rows stay the app's own markup.
// No innerHTML and no style attributes: text goes in through textContent, looks come from journal-browser.css.

// ---------------------------------------------------------------------------------------------------------------
// The pure part (tested in node): folding, terms, dates, filters, counts, sort, groups, the meaning cut.

/** Lower case, accents removed: the folding of the query and of every searchable text. */
export const fold = (s) => String(s ?? '').toLowerCase().normalize('NFD').replace(/\p{Mn}/gu, '').normalize('NFC');

/** The query's terms: folded, split on spaces, each once. */
export function terms(q) {
  return [...new Set(fold(q).split(/\s+/u).filter(Boolean))];
}

/** True when every term is in the text (a substring, so Han characters, dates, and word parts match). */
export function matchesTerms(text, ts) {
  if (!ts.length) return true;
  const f = fold(text);
  return ts.every((t) => f.includes(t));
}

const ms = (iso) => Date.parse(iso);

/** The start of the local day of d, in ms. */
export const dayStart = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();

/** YYYY-MM of the local month an ISO time falls in. */
export function monthKey(iso) {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

/** "December 2026" for a month key, in the reader's language. */
export function monthLabel(key, locale = undefined) {
  const [y, m] = key.split('-').map(Number);
  try { return new Date(y, m - 1, 1).toLocaleDateString(locale, { month: 'long', year: 'numeric' }); } catch { return key; }
}

/** The range of a date preset, in local days: { from, to } in ms, null for open. */
export function presetRange(name, now = new Date()) {
  const d = (back) => new Date(now.getFullYear(), now.getMonth(), now.getDate() - back).getTime();
  if (name === '7d') return { from: d(6), to: null };
  if (name === '30d') return { from: d(29), to: null };
  if (name === 'year') return { from: new Date(now.getFullYear(), 0, 1).getTime(), to: null };
  return { from: null, to: null };
}

/** The months that hold items, with counts, newest first. */
export function monthsOf(items) {
  const c = new Map();
  for (const x of items) { const k = monthKey(x.time); c.set(k, (c.get(k) || 0) + 1); }
  return [...c].sort((a, b) => (a[0] < b[0] ? 1 : -1)).map(([key, count]) => ({ key, count }));
}

/** The state of a fresh view: no query, no filter, newest first. */
export const emptyState = () => ({ q: '', units: new Set(), tags: new Set(), range: { kind: 'preset', name: 'any' }, sort: 'new' });

function inRange(x, range, now) {
  if (!range || (range.kind === 'preset' && range.name === 'any')) return true;
  if (range.kind === 'month') return monthKey(x.time) === range.key;
  const { from, to } = presetRange(range.name, now);
  const t = ms(x.time);
  return (from == null || t >= from) && (to == null || t < to);
}

/**
 * The items the state lets through: OR inside a facet (any picked unit, any picked kind), AND across facets
 * (query, units, dates, kinds). skip: 'units' leaves the unit facet out (the counts in the unit picker).
 */
export function applyFilters(items, st, now = new Date(), { skip = null } = {}) {
  const ts = terms(st.q || '');
  return items.filter((x) => (skip === 'units' || !st.units.size || x.units.some((u) => st.units.has(u)))
    && (!st.tags.size || x.tags.some((g) => st.tags.has(g)))
    && inRange(x, st.range, now)
    && matchesTerms(x.text, ts));
}

/** How many items each unit holds under every facet but the units: an item counts once per distinct unit. */
export function unitCounts(items, st, now = new Date()) {
  const c = new Map();
  for (const x of applyFilters(items, st, now, { skip: 'units' })) for (const u of new Set(x.units)) c.set(u, (c.get(u) || 0) + 1);
  return c;
}

const byId = (a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
/** Sort: 'new' (newest first), 'old', or 'unit' (unitOrder: unit id → position; then newest first). */
export function sortItems(items, sort = 'new', unitOrder = new Map()) {
  const pos = (x) => (x.units.length ? Math.min(...x.units.map((u) => unitOrder.get(u) ?? Infinity)) : Infinity);
  const out = [...items];
  if (sort === 'old') out.sort((a, b) => ms(a.time) - ms(b.time) || byId(a, b));
  else if (sort === 'unit') out.sort((a, b) => pos(a) - pos(b) || ms(b.time) - ms(a.time) || byId(a, b));
  else out.sort((a, b) => ms(b.time) - ms(a.time) || byId(a, b));
  return out;
}

/** Consecutive items of one local month, in the order given. */
export function groupByMonth(items) {
  const out = [];
  for (const x of items) {
    const key = monthKey(x.time);
    if (out.at(-1)?.key !== key) out.push({ key, label: monthLabel(key), items: [] });
    out.at(-1).items.push(x);
  }
  return out;
}

/** Consecutive items of one (first) unit, in the order given. */
export function groupByUnit(items, unitLabel) {
  const out = [];
  for (const x of items) {
    const key = x.units.length ? String(x.units[0]) : '';
    if (out.at(-1)?.key !== key) out.push({ key, label: key ? unitLabel(x.units[0]) : '', items: [] });
    out.at(-1).items.push(x);
  }
  return out;
}

const dot = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * b[i]; return s; };

/**
 * The meaning group: items whose vector is close to the query's. A relative cut, tuned on short personal
 * writing with the apps' static model (tests/core/journal-browser.test.js): idea queries top out near 0.15,
 * unrelated text stays under 0.07. score ≥ min and ≥ rel × the best; at most max. Null vectors are skipped.
 */
export function rankMeaning(qVec, items, vecOf, { min = 0.10, rel = 0.6, max = 12 } = {}) {
  if (!qVec) return [];
  const scored = [];
  for (const item of items) {
    const v = vecOf(item);
    if (v) scored.push({ item, score: dot(qVec, v) });
  }
  scored.sort((a, b) => b.score - a.score || byId(a.item, b.item));
  const top = scored[0]?.score ?? 0;
  return scored.filter((r) => r.score >= min && r.score >= rel * top).slice(0, max);
}

/** Items whose id was not in the last update and that the view does not show now (null prev: the first draw). */
export function hiddenNew(prevIds, items, shownIds) {
  if (!prevIds) return [];
  return items.filter((x) => !prevIds.has(x.id) && !shownIds.has(x.id));
}
