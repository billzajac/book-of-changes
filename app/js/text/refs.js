// Links in prose (pack). Hexagram references become in-app links; names of people and works link to
// Wikipedia; Ten Wings passages link to Wikisource.
//
// API (used by core/notes.js through configureNotes, and by the views):
//   refSegments(text, names?) → [{text} | {n, l?, text}]   pure; n = hexagram 1–64, l = line 1–6
//   refHref({n, l}) → '#/h/N' or '#/h/N?l=P'
//   linkRefs(text, plain?) → DocumentFragment              hexagram refs as a.ref; other text through plain(t)
//   linkRefsIn(root) → root          links hexagram refs and in-app page names ("the Journal page") in a built subtree
//   nameSegments(text, seen?) → [{text} | {key, href, text}] pure; the first mention of each name (seen: a Set of keys)
//   linkNamesIn(root, seen?) → root  links the first mention of each name in a built subtree (a.ref.ext, new tab)
//   NAME_LINKS: [{key, names, href}]   people and works (English Wikipedia; each URL checked by its page title)
//   PASSAGE_LINKS: {work: {href, en}}  the Ten Wings on zh.wikisource (易傳/…)
//   passageHref(work, chapter?) → a Wikisource URL, at '#第N章' when a chapter is given
//   setHexNames([{n, zh, en}]), namesReady: the names a bare "(N)" must follow (pack.js loads them at start).
//     A view whose prose has a bare "觀 (20)" awaits namesReady before linkRefsIn; "hexagram 20" needs no names.
// Both walkers skip a, button, h1–h3, svg, script, style, and every Listen block ([data-zh-seg], [data-en-sec],
// .rendering, .rl, .lc): Listen counts and lights those cells, so their text is never split.
import { h } from '../core/ui.js';

// ---------- Hexagram references ----------

const LINE_WORD = {
  1: 1, 2: 2, 3: 3, 4: 4, 5: 5, 6: 6, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6,
  first: 1, beginning: 1, bottom: 1, second: 2, third: 3, fourth: 4, fifth: 5, sixth: 6, top: 6,
};
const ORD = 'first|beginning|bottom|second|third|fourth|fifth|sixth|top';
const NUM = '[1-6]|one|two|three|four|five|six';
const N = String.raw`\d{1,2}(?!\d|\.\d)`;
// "hexagrams 1 and 2", "hexagrams 11–12", "hexagrams 11, 12, and 44"
const LIST = String.raw`${N}(?:(?:\s*[–-]\s*|,\s+(?:and\s+|or\s+)?|\s+(?:and|or|to)\s+)${N})*`;
// After one number: "hexagram 11, line four", "hexagram 61 line 2", "Hexagram 59, top line"
const LINE_AFTER = String.raw`(?:,\s*|\s+)(?:line\s+(${NUM})|(${ORD})\s+line)\b`;
const REF_RE = new RegExp([
  // "the fifth line of hexagram 45", "line 5 of hexagram 8", "line two of hexagram 8"
  String.raw`\b(?:(${ORD})\s+line|line\s+(${NUM}))\s+of\s+hexagram\s+(${N})`,
  // "hexagram 12", "hexagrams 1 and 2", "hexagram 11, line four"
  String.raw`\b(hexagrams?\s+)(${LIST})(?:${LINE_AFTER})?`,
  // "(44)" after the hexagram's name, "(61, line 2)", "(38, top line)"
  String.raw`\((\d{1,2})(?:,\s*(?:line\s+(${NUM})|(${ORD})\s+line))?\)`,
].join('|'), 'gi');

let NAMES = new Map(); // n → {zh, en}
let resolveNames;
/** Resolves once setHexNames has run (pack.js calls it when text.json and index.json load). */
export const namesReady = new Promise((r) => { resolveNames = r; });
/** The hexagram names that a bare "(N)" must follow to link: 復 (24), Release (40), the Well (48). */
export function setHexNames(list) {
  NAMES = new Map(list.filter((x) => x?.n).map((x) => [Number(x.n), { zh: x.zh || '', en: x.en || '' }]));
  resolveNames();
}

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const ok = (n) => n >= 1 && n <= 64;
const lineOf = (w) => (w ? LINE_WORD[w.toLowerCase()] : undefined);

/** The name of hexagram n right before a "(", in Chinese or English: then the "(n)" is a reference. */
function nameBefore(before, n, names) {
  const e = names.get(n);
  if (!e) return null;
  const alts = [e.zh && esc(e.zh), e.en && `(?<![\\p{L}])${esc(e.en.replace(/^the\s+/i, ''))}`].filter(Boolean);
  if (!alts.length) return null;
  // "the second line of 升 (46)": the line too.
  const m = before.match(new RegExp(`(?:\\b(${ORD})\\s+line\\s+of\\s+)?(?:\\bthe\\s+)?(${alts.join('|')})\\s*$`, 'iu'));
  // An English name keeps its capital: "dispute (6)" in a list of line steps is not 訟 (6).
  if (!m || /^\p{Ll}/u.test(m[2])) return null;
  return { l: lineOf(m[1]) };
}

/**
 * Split text into plain pieces ({text}) and hexagram references ({n, l?, text}). Pure; tested in tests/refs.test.js.
 * A bare "(N)" links only after the name of hexagram N (names from setHexNames, or the names argument), so
 * "(1)" in a list, "Analects (13.22)", or "chapter 9" never links. Numbers outside 1–64 stay plain.
 */
export function refSegments(text, names = NAMES) {
  const t = String(text ?? '');
  const out = [];
  let last = 0;
  const plain = (x) => { if (!x) return; const p = out.at(-1); if (p && p.n == null) p.text += x; else out.push({ text: x }); };
  const ref = (n, text, l) => { if (ok(n)) out.push(l ? { n, l, text } : { n, text }); else plain(text); };
  for (const m of t.matchAll(REF_RE)) {
    const [all, ord1, num1, n1, word, list, numA, ordA, n3, num3, ord3] = m;
    if (n1) { // line … of hexagram N
      plain(t.slice(last, m.index));
      ref(Number(n1), all, lineOf(ord1 || num1));
    } else if (list) { // hexagram(s) N[, M…]
      plain(t.slice(last, m.index));
      plain(word);
      // A list goes on only after the plural: "hexagrams 11, 12" is two links; "hexagram 3, 5 lines move" is one.
      if (!/s\s*$/i.test(word) && !/^\d{1,2}$/.test(list)) {
        const first = list.match(/^\d{1,2}/)[0];
        ref(Number(first), first);
        last = m.index + word.length + first.length;
        continue;
      }
      const parts = list.split(/(\d{1,2})/).filter(Boolean);
      const single = parts.length === 1;
      const l = single ? lineOf(numA || ordA) : undefined;
      if (single && l) ref(Number(list), all.slice(word.length), l);
      else {
        for (const p of parts) if (/^\d+$/.test(p)) ref(Number(p), p); else plain(p);
        plain(all.slice(word.length + list.length));
      }
    } else { // (N), (N, line P)
      const n = Number(n3);
      const l = lineOf(num3 || ord3);
      const by = l ? { l } : nameBefore(t.slice(0, m.index), n, names);
      if (!by || !ok(n)) continue;
      plain(t.slice(last, m.index));
      plain('(');
      ref(n, all.slice(1, -1), by.l);
      plain(')');
    }
    last = m.index + all.length;
  }
  plain(t.slice(last));
  return out;
}

export const refHref = ({ n, l }) => `#/h/${n}${l ? `?l=${l}` : ''}`;

const textNode = (t) => document.createTextNode(t);

/** Text → a fragment: hexagram references as a.ref links, everything else through plain(t) (default: a text node). */
export function linkRefs(text, plain = textNode) {
  const frag = document.createDocumentFragment();
  for (const seg of refSegments(text)) frag.append(seg.n ? h('a', { class: 'ref', href: refHref(seg), text: seg.text }) : plain(seg.text));
  return frag;
}

// The app's own pages, as prose names them.
const PAGES = [
  [/\b(?:the )?Cast page\b/, '#/'], [/\b(?:the )?Browse page\b/, '#/browse'], [/\b(?:the )?Journal page\b/, '#/journal'],
  [/\b(?:the )?Search page\b/, '#/search'], [/\b(?:the )?[Tt]rigrams page\b/, '#/trigrams'], [/\b(?:the )?How page\b/, '#/how'],
  [/\b(?:the )?About page\b/, '#/about'],
];

/** Split text into plain pieces and in-app page names ({href, text}). Pure. */
export function pageSegments(text) {
  const t = String(text ?? '');
  let best = null;
  for (const [re, href] of PAGES) {
    const m = t.match(re);
    if (m && (!best || m.index < best.m.index)) best = { m, href };
  }
  if (!best) return t ? [{ text: t }] : [];
  const { m, href } = best;
  const out = [];
  if (m.index) out.push({ text: t.slice(0, m.index) });
  out.push({ href, text: m[0] });
  return out.concat(pageSegments(t.slice(m.index + m[0].length)));
}

// ---------- DOM walking ----------

const SKIP_TAGS = new Set(['A', 'BUTTON', 'H1', 'H2', 'H3', 'SVG', 'SCRIPT', 'STYLE', 'TEXTAREA', 'INPUT', 'SELECT']);
const SKIP_CLASSES = ['rendering', 'rl', 'lc', 'zh-text'];
function skips(el) {
  if (SKIP_TAGS.has(String(el.tagName).toUpperCase())) return true;
  if (el.getAttribute('data-zh-seg') != null || el.getAttribute('data-en-sec') != null) return true;
  const cls = (el.getAttribute('class') || '').split(/\s+/);
  return SKIP_CLASSES.some((c) => cls.includes(c));
}

/** The text nodes under root, in document order, outside the skipped elements. */
function textNodes(root) {
  const out = [];
  const walk = (n) => {
    for (const c of [...n.childNodes]) {
      if (c.nodeType === 3) out.push(c);
      else if (c.nodeType === 1 && !skips(c)) walk(c);
    }
  };
  if (root.nodeType === 1 && skips(root)) return out;
  walk(root);
  return out;
}

/** Replace a text node by nodes built from segments (only when one of them is a link). */
function replaceText(node, segs, build) {
  if (!segs.some((s) => s.href || s.n)) return;
  node.replaceWith(...segs.map(build));
}

/** Link hexagram references and in-app page names in the plain text of a built subtree. Returns root. */
export function linkRefsIn(root) {
  for (const node of textNodes(root)) {
    const segs = refSegments(node.textContent).flatMap((s) => (s.n ? [s] : pageSegments(s.text)));
    replaceText(node, segs, (s) => (s.n ? h('a', { class: 'ref', href: refHref(s), text: s.text })
      : s.href ? h('a', { class: 'ref', href: s.href, text: s.text }) : textNode(s.text)));
  }
  return root;
}

// ---------- Names and works ----------

const WP = (title) => `https://en.wikipedia.org/wiki/${title}`;

/** People and works the site names. names: the forms prose uses, longest first within an entry. */
export const NAME_LINKS = [
  { key: 'fuxi', names: ['Fu Xi', 'Fuxi'], href: WP('Fuxi') },
  { key: 'king-wen', names: ['King Wen of Zhou', 'King Wen'], href: WP('King_Wen_of_Zhou') },
  { key: 'duke-of-zhou', names: ['Duke of Zhou'], href: WP('Duke_of_Zhou') },
  { key: 'confucius', names: ['Confucius'], href: WP('Confucius') },
  { key: 'wang-bi', names: ['Wang Bi'], href: WP('Wang_Bi') },
  { key: 'kong-yingda', names: ['Kong Yingda'], href: WP('Kong_Yingda') },
  { key: 'zheng-xuan', names: ['Zheng Xuan'], href: WP('Zheng_Xuan') },
  { key: 'shao-yong', names: ['Shao Yong'], href: WP('Shao_Yong') },
  { key: 'zhu-xi', names: ['Zhu Xi'], href: WP('Zhu_Xi') },
  { key: 'bouvet', names: ['Joachim Bouvet', 'Bouvet'], href: WP('Joachim_Bouvet') },
  { key: 'leibniz', names: ['Gottfried Wilhelm Leibniz', 'Leibniz'], href: WP('Gottfried_Wilhelm_Leibniz'), not: /^ Library/ },
  { key: 'legge', names: ['James Legge', 'Legge'], href: WP('James_Legge') },
  // "Wilhelm" alone is Richard Wilhelm (as in "the Wilhelm–Baynes English"), never Leibniz's or Hellmut's.
  { key: 'wilhelm', names: ['Richard Wilhelm', 'Wilhelm'], href: WP('Richard_Wilhelm_(sinologist)'), notAfter: /(?:Gottfried|Hellmut)\s$/, not: /^ Leibniz/ },
  { key: 'baynes', names: ['Cary F. Baynes', 'Cary Baynes', 'Baynes'], href: WP('Cary_Baynes') },
  { key: 'jung', names: ['Carl Jung', 'C. G. Jung', 'Jung'], href: WP('Carl_Jung') },
  { key: 'cage', names: ['John Cage'], href: WP('John_Cage') },
  { key: 'music-of-changes', names: ['Music of Changes'], href: WP('Music_of_Changes') },
  { key: 'dick', names: ['Philip K. Dick'], href: WP('Philip_K._Dick') },
  { key: 'high-castle', names: ['The Man in the High Castle'], href: WP('The_Man_in_the_High_Castle') },
  { key: 'mawangdui', names: ['Mawangdui Silk Texts', 'Mawangdui silk texts', 'Mawangdui'], href: WP('Mawangdui_Silk_Texts') },
  // Not the bare "Shanghai Museum": that is the museum, not the slips.
  { key: 'shangbo', names: ['Shanghai Museum bamboo slips', 'Shanghai Museum slips', 'Shangbo'], href: WP('Shanghai_Museum_bamboo_slips') },
  { key: 'shuowen', names: ['Shuowen Jiezi', 'Shuowen'], href: WP('Shuowen_Jiezi') },
  { key: 'ten-wings', names: ['Ten Wings'], href: WP('Ten_Wings') },
  { key: 'zuozhuan', names: ['Zuozhuan', 'Zuo Zhuan', 'Zuo zhuan'], href: WP('Zuo_Zhuan') },
  { key: 'baguazhang', names: ['Baguazhang'], href: WP('Baguazhang') },
  { key: 'korea-flag', names: ['flag of South Korea', 'South Korea’s flag', "South Korea's flag"], href: WP('Flag_of_South_Korea') },
  { key: 'burning-books', names: ['burning of the books', 'Burning of the books', 'burning of books'], href: WP('Burning_of_books_and_burying_of_scholars') },
  { key: 'five-classics', names: ['Five Classics'], href: WP('Four_Books_and_Five_Classics') },
  { key: 'oracle-bone', names: ['oracle bones', 'Oracle bones', 'oracle bone', 'Oracle bone'], href: WP('Oracle_bone') },
];

const WS = (page) => `https://zh.wikisource.org/wiki/${encodeURIComponent('易傳')}/${encodeURIComponent(page)}`;
/** The Ten Wings parts on Wikisource (the pages sources/tenwings/*.txt came from). */
export const PASSAGE_LINKS = {
  繫辭上: { href: WS('繫辭上'), en: 'Great Commentary, part one' },
  繫辭下: { href: WS('繫辭下'), en: 'Great Commentary, part two' },
  說卦: { href: WS('說卦'), en: 'Discussion of the Trigrams' },
  序卦: { href: WS('序卦'), en: 'Sequence of the Hexagrams' },
  雜卦: { href: WS('雜卦'), en: 'Mixed Hexagrams' },
};

const ZH_DIGIT = ['', '一', '二', '三', '四', '五', '六', '七', '八', '九'];
/** 11 → 十一, 20 → 二十 (chapter numbers as the Wikisource headings write them). */
export function zhNumber(n) {
  if (n < 10) return ZH_DIGIT[n];
  return `${n >= 20 ? ZH_DIGIT[Math.floor(n / 10)] : ''}十${ZH_DIGIT[n % 10]}`;
}
/** The Wikisource page of a Ten Wings part, at its chapter ("第十一章") when one is given. */
export function passageHref(work, chapter) {
  const p = PASSAGE_LINKS[work];
  if (!p) return null;
  return chapter ? `${p.href}#${encodeURIComponent(`第${zhNumber(chapter)}章`)}` : p.href;
}

// One pattern for every name and passage: the longest form wins where two start at the same place.
const FORMS = [
  ...NAME_LINKS.flatMap((e) => e.names.map((name) => ({ name, e }))),
  ...Object.entries(PASSAGE_LINKS).map(([work, p]) => ({ name: work, e: { key: `passage:${work}`, href: p.href, han: true } })),
].sort((a, b) => b.name.length - a.name.length);
const BY_FORM = new Map(FORMS.map((f) => [f.name, f.e]));
const NAME_RE = new RegExp(FORMS.map((f) => (f.e.han ? esc(f.name) : `(?<![\\p{L}\\p{N}])${esc(f.name)}(?![\\p{L}\\p{N}])`)).join('|'), 'gu');

/**
 * Split text into plain pieces ({text}) and name links ({key, href, text}): only the first mention of each
 * key (seen: a Set shared across the text nodes of one page or sheet; it is updated). Pure apart from seen.
 */
export function nameSegments(text, seen = new Set()) {
  const t = String(text ?? '');
  const out = [];
  let last = 0;
  for (const m of t.matchAll(NAME_RE)) {
    const e = BY_FORM.get(m[0]);
    if (!e || seen.has(e.key)) continue;
    if (e.not?.test(t.slice(m.index + m[0].length))) continue;
    if (e.notAfter?.test(t.slice(0, m.index))) continue;
    seen.add(e.key);
    if (m.index > last) out.push({ text: t.slice(last, m.index) });
    out.push({ key: e.key, href: e.href, text: m[0] });
    last = m.index + m[0].length;
  }
  if (last < t.length) out.push({ text: t.slice(last) });
  return out;
}

/**
 * Link the first mention of each name and Ten Wings part in a built subtree: a.ref.ext, opening in a new tab.
 * For About, How, and Trigrams prose (not notes). Pass one seen Set when a page links in several calls.
 */
export function linkNamesIn(root, seen = new Set()) {
  for (const node of textNodes(root)) {
    replaceText(node, nameSegments(node.textContent, seen), (s) => (s.href
      ? h('a', { class: 'ref ext', href: s.href, target: '_blank', rel: 'noopener noreferrer', text: s.text })
      : textNode(s.text)));
  }
  return root;
}
