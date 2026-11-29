// Links in prose (app/js/text/refs.js): hexagram references, in-app page names, names of people and works, and
// the sheet rule for a link to the page already open (core/sheet.js staysOnPage).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import {
  refSegments, refHref, pageSegments, nameSegments, linkRefsIn, linkNamesIn, setHexNames,
  NAME_LINKS, PASSAGE_LINKS, passageHref, zhNumber,
} from '../app/js/text/refs.js';
import { staysOnPage } from '../app/js/core/sheet.js';
import { h } from '../app/js/core/ui.js';
import { fakeBrowser, elements } from './core/helpers/fake-browser.js';

const read = (p) => JSON.parse(readFileSync(new URL(`../${p}`, import.meta.url), 'utf8'));
const TEXT = read('app/data/text.json');
const INDEX = read('app/data/index.json');
setHexNames(TEXT.map((t) => ({ n: t.n, zh: t.name, en: INDEX[t.n]?.en })));

const refs = (s) => refSegments(s).filter((x) => x.n).map((x) => (x.l ? `${x.n}:${x.l}` : String(x.n)));
const joined = (s) => refSegments(s).map((x) => x.text).join('');

test('the forms a note uses link to the right hexagram and line', () => {
  assert.deepEqual(refs('See hexagram 12.'), ['12']);
  assert.deepEqual(refs('Hexagrams 1 and 2 begin alike.'), ['1', '2']);
  assert.deepEqual(refs('in hexagrams 11–12'), ['11', '12']);
  assert.deepEqual(refs('returns in hexagrams 11, 12, and 44'), ['11', '12', '44']);
  assert.deepEqual(refs('line 5 of hexagram 8'), ['8:5']);
  assert.deepEqual(refs('line two of hexagram 8'), ['8:2']);
  assert.deepEqual(refs('the fifth line of hexagram 45, the gathering'), ['45:5']);
  assert.deepEqual(refs('the top line of hexagram 6.'), ['6:6']);
  assert.deepEqual(refs('at hexagram 54, line five, and'), ['54:5']);
  assert.deepEqual(refs('Hexagram 59, top line, has'), ['59:6']);
  assert.deepEqual(refs('hexagram 26 line three'), ['26:3']);
  assert.deepEqual(refs('(hexagram 44)'), ['44']);
  assert.deepEqual(refs('its parent (61, line 2) and'), ['61:2']);
  assert.deepEqual(refs('a lane (38, line two), rain (38, top line)'), ['38:2', '38:6']);
});

test('a list goes on only after the plural "hexagrams"', () => {
  assert.deepEqual(refs('In hexagram 3, 5 lines move'), ['3']);
  assert.deepEqual(refs('hexagram 3 and 5 lines'), ['3']);
  assert.deepEqual(refs('See hexagrams 3, 5 and 8.'), ['3', '5', '8']);
  assert.equal(joined('In hexagram 3, 5 lines move'), 'In hexagram 3, 5 lines move');
});

test('a bare (N) links only after the name of hexagram N', () => {
  assert.deepEqual(refs('Next comes 泰 (11), where'), ['11']);
  assert.deepEqual(refs('Decrease follows Release (40) in the sequence'), ['40']);
  assert.deepEqual(refs('In the Well (48) and'), ['48']);
  assert.deepEqual(refs('at the second line of 升 (46), the inverse'), ['46:2']);
  assert.deepEqual(refs('It is (1) gladness and (2) readiness.'), []);
  assert.deepEqual(refs('from rescue (1) and support (2)'), []);
  assert.deepEqual(refs('(1) 大人否。亨: for the great'), []);
  assert.deepEqual(refs('泰 (12)'), [], 'a name with another number is not a reference');
  assert.deepEqual(refs('from release (40) to rest'), [], 'an English name keeps its capital');
});

test('numbers of other books, years, and counts never link', () => {
  for (const s of ['Analects 1.5', 'chapter 9 of the Zhuangzi', 'Laozi 40', 'The Analects (13.22) cites', 'Cheng Yi (1033–1107)',
    'the 64 hexagrams', '53 times in 64 hexagrams', 'hexagram 65', 'hexagram 0', 'Odd places (1, 3, 5) are firm']) {
    assert.deepEqual(refs(s), [], s);
  }
});

test('the text is kept whole, and a link goes to the page or the line', () => {
  for (const s of ['line 5 of hexagram 8.', 'hexagrams 11, 12, and 44', 'Next comes 泰 (11), where', 'Hexagram 59, top line, has']) assert.equal(joined(s), s);
  assert.equal(refHref({ n: 8, l: 5 }), '#/h/8?l=5');
  assert.equal(refHref({ n: 12 }), '#/h/12');
});

// Every string field of every hexagram file, with its path.
function strings() {
  const out = [];
  const walk = (v, p) => {
    if (typeof v === 'string') out.push([p, v]);
    else if (Array.isArray(v)) v.forEach((x) => walk(x, `${p}[]`));
    else if (v && typeof v === 'object') for (const k of Object.keys(v)) walk(v[k], `${p}.${k}`);
  };
  const dir = new URL('../app/data/hexagrams/', import.meta.url);
  for (const f of readdirSync(dir).filter((x) => x.endsWith('.json')).sort()) walk(JSON.parse(readFileSync(new URL(f, dir), 'utf8')), f);
  return out;
}

test('hexagram data: every "hexagram N" links, and no bare (N) that is a list item or a line number links', () => {
  let links = 0;
  const missed = [];
  for (const [p, s] of strings()) {
    if (/rendering/.test(p)) continue; // never linked: Listen reads those cells
    const segs = refSegments(s);
    assert.equal(segs.map((x) => x.text).join(''), s, p);
    links += segs.filter((x) => x.n).length;
    for (const g of segs) {
      if (g.n) continue;
      // A "hexagram" or "hexagrams" right before a number of 1–64 is always a reference.
      for (const m of g.text.matchAll(/\bhexagrams?\s+(\d{1,2})(?!\d|\.\d)/gi)) if (Number(m[1]) >= 1 && Number(m[1]) <= 64) missed.push(`${p}: ${m[0]}`);
      // A bare "(N)" that stays plain: it must not follow a hexagram name (Han characters, or a capital word).
      for (const m of g.text.matchAll(/(\S+)\s*\((\d{1,2})\)/g)) {
        const name = TEXT[Number(m[2]) - 1]?.name;
        if (name && m[1].endsWith(name)) missed.push(`${p}: ${m[0]}`);
      }
    }
  }
  assert.deepEqual(missed, []);
  assert.ok(links > 500, `${links} links`);
});

test('in-app page names', () => {
  const segs = pageSegments('Export from the Journal page now, or open the Browse page.');
  assert.deepEqual(segs.filter((x) => x.href).map((x) => [x.text, x.href]), [['the Journal page', '#/journal'], ['the Browse page', '#/browse']]);
  assert.equal(segs.map((x) => x.text).join(''), 'Export from the Journal page now, or open the Browse page.');
});

test('names: first mention only, longest form first, no false friends', () => {
  const seen = new Set();
  const a = nameSegments('Gottfried Wilhelm Leibniz read Bouvet. Leibniz wrote back.', seen);
  assert.deepEqual(a.filter((x) => x.href).map((x) => [x.text, x.key]), [['Gottfried Wilhelm Leibniz', 'leibniz'], ['Bouvet', 'bouvet']]);
  assert.deepEqual(nameSegments('Leibniz again; Joachim Bouvet again.', seen).filter((x) => x.href), [], 'seen keys stay plain');
  const w = nameSegments('The Wilhelm–Baynes English, and Hellmut Wilhelm, and the Leibniz Library.');
  assert.deepEqual(w.filter((x) => x.href).map((x) => x.key), ['wilhelm', 'baynes']);
  assert.deepEqual(nameSegments('the Shanghai Museum holds it').filter((x) => x.href), [], 'the museum is not the slips');
  assert.deepEqual(nameSegments('Jungle and Legged').filter((x) => x.href), [], 'whole words only');
  const z = nameSegments('繫辭下 第三章 and the 說卦.');
  assert.deepEqual(z.filter((x) => x.href).map((x) => x.key), ['passage:繫辭下', 'passage:說卦']);
});

test('the name links point at the checked articles and pages', () => {
  for (const e of NAME_LINKS) {
    assert.match(e.href, /^https:\/\/en\.wikipedia\.org\/wiki\/[\w().%-]+$/, e.key);
    assert.ok(e.names.length && e.names.every(Boolean), e.key);
  }
  assert.equal(new Set(NAME_LINKS.map((e) => e.key)).size, NAME_LINKS.length);
  assert.deepEqual(Object.keys(PASSAGE_LINKS), ['繫辭上', '繫辭下', '說卦', '序卦', '雜卦']);
  for (const p of Object.values(PASSAGE_LINKS)) assert.match(p.href, /^https:\/\/zh\.wikisource\.org\/wiki\/%E6%98%93%E5%82%B3\//);
  assert.equal(zhNumber(1), '一');
  assert.equal(zhNumber(10), '十');
  assert.equal(zhNumber(11), '十一');
  assert.equal(zhNumber(12), '十二');
  assert.equal(decodeURIComponent(passageHref('繫辭上', 11)), 'https://zh.wikisource.org/wiki/易傳/繫辭上#第十一章');
});

test('the walkers link plain text and leave links, buttons, headings, and Listen blocks alone', () => {
  const b = fakeBrowser();
  Object.defineProperty(Object.getPrototypeOf(document.createTextNode('')), 'nodeType', { value: 3, configurable: true });
  Object.defineProperty(Object.getPrototypeOf(h('p')), 'nodeType', { value: 1, configurable: true });
  try {
    const root = h('div', {},
      h('p', {}, 'See hexagram 12 and line 5 of hexagram 8. Leibniz read it; Leibniz again. Open the Journal page.'),
      h('h2', {}, 'Hexagram 3 and Leibniz'),
      h('button', {}, 'hexagram 4'),
      h('div', { class: 'rendering', 'data-en-sec': '0' }, h('span', { class: 'rl' }, 'hexagram 5')),
      h('p', { 'data-zh-seg': '0' }, 'hexagram 6'));
    b.document.body.append(root);
    linkRefsIn(root);
    linkNamesIn(root);
    const as = elements(root).filter((e) => e.tagName === 'A');
    assert.deepEqual(as.map((a) => [a.textContent, a.getAttribute('href')]), [
      ['12', '#/h/12'], ['line 5 of hexagram 8', '#/h/8?l=5'],
      ['Leibniz', 'https://en.wikipedia.org/wiki/Gottfried_Wilhelm_Leibniz'], ['the Journal page', '#/journal']]);
    const ext = as[2];
    assert.equal(ext.getAttribute('class'), 'ref ext');
    assert.equal(ext.getAttribute('target'), '_blank');
    assert.equal(ext.getAttribute('rel'), 'noopener noreferrer');
    assert.equal(root.textContent, 'See hexagram 12 and line 5 of hexagram 8. Leibniz read it; Leibniz again. Open the Journal page.Hexagram 3 and Leibnizhexagram 4hexagram 5hexagram 6');
  } finally {
    delete Object.getPrototypeOf(document.createTextNode('')).nodeType;
    delete Object.getPrototypeOf(h('p')).nodeType;
    b.restore();
  }
});

test('a link in a sheet to the page already open stays on the page (the sheet closes itself)', () => {
  assert.equal(staysOnPage('#/h/5', '#/h/5'), true);
  assert.equal(staysOnPage('#/', ''), true);
  assert.equal(staysOnPage('#/', '#'), true);
  assert.equal(staysOnPage('#/h/5', '#/h/6'), false);
  assert.equal(staysOnPage('#/h/5?l=2', '#/h/5'), false, 'a line link changes the hash: the router runs');
  assert.equal(staysOnPage('https://en.wikipedia.org/wiki/Fuxi', '#/'), false);
  assert.equal(staysOnPage(null, '#/'), false);
});
