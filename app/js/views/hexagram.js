// One hexagram: the figure and its images, judgment, Great Image, six lines, Listen, translators, lenses, questions, journal.
import { h, fill, fmtDate, keepAboveKeyboard, toast, scrollSoon } from '../core/ui.js';
import { rich, hanify, openChar } from '../core/notes.js';
import { brushPanel, whenSeen, writer, reducedMotion } from '../core/brush.js';
import { openSheet } from '../core/sheet.js';
import { track } from '../core/track.js';
import { draftWriter } from '../core/drafts.js';
import { listenRow, followPage, recordingFits } from '../core/listen.js';
import { planLine, wrapWords, wordCell } from '../core/words.js';
import { getHexagram, getText, getTranslators, getListen, getLexicon } from '../text/data.js';
import { bitsOf, trigramsOf, TRIGRAMS, opposite, inverse, nuclear, parseLabel, POSITION } from '../text/hexagram.js';
import { figure, hexFigure, picto } from '../text/figure.js';
import { journalStore } from '../text/pack.js';
import { LENS, expectedChars, expectedWords } from '../text/sections.js';
import { state, syncer } from '../app.js';
import { picture } from './picture.js';
import { TRIGRAM_ART } from '../text/art.js';
import { whyLink } from '../text/explain.js';
import { linkRefs, namesReady } from '../text/refs.js';
import { mapStrip } from './map-strip.js';
import { restoring } from '../core/trail.js';
import { parallelsSlot } from './parallels.js';

// An address from the search can name one thing on the page. It opens once the router has put the page in (a timer, as
// scrollSoon). The address becomes the plain #/h/N first, so Back or a reload never opens it again.
const onceShown = (node, open) => setTimeout(() => { if (node.isConnected && !restoring()) open(); }, 0);

/** #/h/N?c=井: the character's sheet, over its hexagram. A character the lexicon does not hold opens nothing. */
export function openLinkedChar(node, n, c) {
  onceShown(node, async () => {
    history.replaceState(history.state, '', `#/h/${n}`);
    const lex = await getLexicon().catch(() => null);
    if (node.isConnected && location.hash === `#/h/${n}` && lex && Object.hasOwn(lex, c)) openChar(c, null, {});
  });
}

/** #/h/N?t=legge: Legge's translation unfolded under the judgment and each line, at the first one. */
export function openLegge(node) {
  onceShown(node, () => {
    const all = [...node.querySelectorAll('details.legge')];
    for (const d of all) d.open = true;
    all[0]?.scrollIntoView({ block: 'start' });
  });
}

export async function hexagramView(n, drawId, line = null, { live = () => true } = {}) {
  if (!(n >= 1 && n <= 64)) return h('p', { text: 'There are 64 hexagrams.' });
  const [{ text: t, rich: r }, all, tr, listen, lex] = await Promise.all([getHexagram(n), getText(), getTranslators(), getListen(), getLexicon().catch(() => ({})), namesReady]); // names first: a bare "復 (24)" links only once they are set
  if (!live()) return null;
  const draw = drawId ? state.journal.draws.find((d) => d.id === drawId) : null;
  const moving = draw?.unit === n ? draw.moving || [] : [];
  const ctx = { notes: r?.notes || {} };
  const bits = bitsOf(n);
  const tri = trigramsOf(n);
  const root = h('article', { class: 'hex' });

  // Header: figure, names, moment.
  root.append(h('header', { class: 'hex-head' },
    h('div', { class: 'hex-fig' }, figure(bits, { size: 104, moving, label: `Hexagram ${n}` })),
    h('div', { class: 'hex-names' },
      h('p', { class: 'eyebrow', text: `Hexagram ${n} of 64` }),
      h('h1', {}, h('span', { class: 'zh-name', lang: 'zh-Hant' }, hanify(t.name, ctx)), ' ', h('span', { class: 'py', text: r?.name.py || '' })),
      r ? h('p', { class: 'en-name', text: r.name.en }) : null,
      r ? h('p', { class: 'title', text: r.title }) : null)));
  // The thread across the pages: step 2 (the moment), or step 4 on the figure a cast became (the cast page and
  // the journal link it with ?d=).
  const becameFrom = draw?.relating === n && draw.unit !== n ? draw.unit : null;
  root.append(becameFrom ? mapStrip('becomes', { from: becameFrom, to: n }) : mapStrip('moment', { from: n, to: draw?.unit === n ? draw.relating : null }));
  if (r?.moment) root.append(h('p', { class: 'moment', text: r.moment }));

  // The two images.
  const triRow = (name, where) => h('div', { class: 'tri' }, picto(name, { size: 30 }),
    h('span', {}, h('b', { lang: 'zh-Hant', text: name }), ` ${TRIGRAMS[name].imageEn} `, h('span', { class: 'muted', text: `${where} · ${TRIGRAMS[name].attrEn}` })));
  // Each trigram over its painting (text/art.js): above on the left, below on the right. A doubled trigram
  // shows its painting once, with both rows under it.
  const cols = tri.upper === tri.lower ? [[tri.upper, ['above', 'below']]] : [[tri.upper, ['above']], [tri.lower, ['below']]];
  root.append(h('section', { class: 'tris', 'aria-label': 'The two trigrams' },
    h('div', { class: `tri-cols${cols.length === 1 ? ' one' : ''}` }, cols.map(([name, wheres]) => h('div', { class: 'tri-col' },
      picture(TRIGRAM_ART[name], { small: true }), wheres.map((w) => triRow(name, w))))),
    h('p', { class: 'small muted tris-links' }, h('a', { href: '#/trigrams', text: 'The eight trigrams' }), whyLink('trigrams', 'why two?'))));

  // Relations: what it becomes, and its kin.
  // Each relation is its link and, under it, the operation that makes it with a "why?" (the figure's six lines as bits:
  // firm 1, open 0). The button sits beside the link, never inside it.
  const rel = (label, zh, k, extra, op, why) => h('div', { class: 'rel-item' },
    h('a', { class: `rel${extra ? ' becomes' : ''}`, href: `#/h/${k}` },
      hexFigure(k, { size: 30 }), h('span', {}, h('span', { class: 'rel-label' }, label, ' ', h('span', { lang: 'zh-Hant', class: 'muted', text: zh })), h('span', { lang: 'zh-Hant', text: `${k} ${all[k - 1].name}` }))),
    h('span', { class: 'rel-op' }, h('span', { class: 'op', text: op }), whyLink(why)));
  const rels = h('nav', { class: 'rels', 'aria-label': 'Related hexagrams' });
  if (draw?.relating && draw.unit === n) rels.append(rel('Becomes', '之', draw.relating, true, 'XOR', 'becomes'));
  rels.append(rel('Nuclear', '互', nuclear(n), false, 'middle lines', 'nuclear'), rel('Opposite', '錯', opposite(n), false, 'NOT', 'opposite'));
  if (inverse(n) !== n) rels.append(rel('Inverse', '綜', inverse(n), false, 'reverse', 'inverse'));
  rels.append(h('span', { class: 'seq' },
    n > 1 ? h('a', { href: `#/h/${n - 1}`, text: `‹ ${n - 1}` }) : null,
    n < 64 ? h('a', { href: `#/h/${n + 1}`, text: `${n + 1} ›` }) : null));
  root.append(rels);

  if (draw && draw.unit === n) {
    root.append(h('p', { class: 'cast-note' }, `Cast ${fmtDate(draw.at)} by ${draw.method === 'coins' ? 'three coins' : 'yarrow stalks'}. `,
      moving.length ? `Moving lines: ${moving.map((p) => POSITION[p - 1]).join(', ')}. They are marked below.` : 'No line moves.', ' ', whyLink('moving', 'why do lines move?')));
  } else if (draw?.relating === n) {
    root.append(h('p', { class: 'cast-note' }, `Cast ${fmtDate(draw.at)}: hexagram ${draw.unit} became this one, as its moving lines turned. `, whyLink('becomes', 'why?')));
  }
  if (!r) root.append(h('p', { class: 'pending' }, 'Our rendering of this hexagram is still being written. The Chinese and Legge’s 1882 version are below.'));

  // Judgment. Listen reads the Chinese blocks in data-zh-seg order and the English blocks in data-en-sec order
  // (listenSegments and listenSections in text/sections.js).
  root.append(section('The judgment', '卦辭', 'Zhouyi · Western Zhou',
    zhBlock(t.judgment, r?.judgment?.gloss, ctx, 0), renderBlock(r?.judgment?.rendering, ctx, 0), leggeBlock(t.legge.judgment, t.legge.ocr)));

  // The Great Image (Ten Wings).
  root.append(section('The image', '大象', 'Ten Wings · later commentary',
    zhBlock(t.image, null, ctx, 1), renderBlock(r?.image?.rendering, ctx, 1)));

  // Lines, bottom to top.
  const lines = h('section', { class: 'lines', 'aria-label': 'The lines' }, h('h2', {}, 'The lines ', h('span', { class: 'zh-h', lang: 'zh-Hant', text: '爻辭' })),
    h('p', { class: 'muted small' }, 'Read ', h('a', { class: 'ref', href: '#/about?s=big-picture', text: 'from the bottom up' }), ': the first line is the beginning of the moment, the top line its end.'));
  t.lines.forEach((ln, i) => {
    const { pos, firm } = parseLabel(ln.label);
    const rl = r?.lines?.[i];
    const isMoving = moving.includes(pos) || (pos === 7 && moving.length === 6);
    const where = pos === 7 ? `all lines ${firm ? 'firm' : 'open'} and moving` : `${POSITION[pos - 1]} line · ${firm ? 'firm (nine)' : 'open (six)'}`;
    lines.append(h('div', { class: `line${isMoving ? ' moving' : ''}`, id: `line-${pos}` },
      h('div', { class: 'line-fig' }, pos <= 6 ? figure(bits, { size: 30, highlight: pos }) : figure(bits, { size: 30, moving: [1, 2, 3, 4, 5, 6] })),
      h('div', { class: 'line-body' },
        // The label is read too (初九): one span.lc per character, so Listen can light it.
        h('h3', {}, h('span', { lang: 'zh-Hant', 'data-zh-seg': 2 + 2 * i }, [...ln.label].map((c) => h('span', { class: 'lc', text: c }))),
          ' ', h('span', { class: 'muted', text: where }), isMoving ? h('span', { class: 'badge', text: 'moving' }) : null),
        zhBlock(ln.zh, rl?.gloss, ctx, 3 + 2 * i),
        renderBlock(rl?.rendering, ctx, 2 + i),
        rl?.comment ? h('p', { class: 'comment' }, rich(rl.comment, ctx, { refs: true })) : null,
        leggeBlock(t.legge.lines[i], t.legge.ocr))));
  });
  root.append(lines);
  // Below the text it reads: a playing row sticks to the screen bottom, which only moves it up.
  root.append(...listenRows(n, t, r, root, listen));
  // The name by brush: outside every Listen block (no data-zh-seg, data-en-sec, .lc, or .rl in it).
  root.append(namePlate(t.name, r, lex));

  if (r?.translators?.length) root.append(translatorsSection(r.translators, tr, ctx));
  if (r?.lenses) {
    const box = h('section', { class: 'lenses' }, h('h2', { text: 'Reflections' }));
    for (const k of Object.keys(LENS)) if (r.lenses[k]) box.append(h('div', { class: 'lens' }, h('h3', { text: LENS[k] }), rich(r.lenses[k], ctx, { block: true, refs: true })));
    root.append(box);
  }
  root.append(parallelsSlot(n));
  const jbox = journalBox(n, draw);
  if (r?.questions?.length) root.append(questionSection(r.questions, jbox));
  root.append(jbox.el);
  // A search result for a line (#/h/N?l=P), after the last await above (scrollSoon).
  if (line) scrollSoon(() => (root.isConnected ? root.querySelector(`#line-${line}`) : null));
  return root;
}

/**
 * The hexagram's name written stroke by stroke, with each character's reading in this name, first sense, and
 * parts. Built at once; the brush panels fill in when their stroke data loads, so the page never waits for it.
 */
function namePlate(name, r, lex) {
  const chars = [...name];
  // The name's own reading of each character, when the name's pinyin has one syllable per character.
  const syl = (r?.name?.py || '').split(/\s+/).filter(Boolean);
  const readingOf = (c) => (syl.length === chars.length ? syl[chars.indexOf(c)] : null);
  const row = h('div', { class: `np-row${chars.length > 1 ? ' two' : ''}` });
  const again = h('button', { class: 'btn quiet', type: 'button', text: 'Write it again', hidden: true });
  const orderBtn = h('button', { class: 'btn quiet', type: 'button', 'aria-pressed': 'false', text: 'Stroke order', hidden: true });
  const el = h('section', { class: 'name-plate', 'aria-labelledby': 'name-plate-h' },
    h('h2', { id: 'name-plate-h' }, 'The name, by brush ', h('span', { class: 'zh-h', lang: 'zh-Hant', text: '卦名' })),
    h('span', { class: 'chop', lang: 'zh-Hant', 'aria-hidden': 'true', text: '易' }),
    row,
    h('div', { class: 'controls' }, again, orderBtn),
    r?.name?.en ? h('p', { class: 'np-en' }, h('span', { class: 'py', text: r.name.py }), ` ${r.name.en}`) : null,
    h('ul', { class: 'np-chars' }, [...new Set(chars)].map((c) => {
      const e = lex[c] || {};
      const sense = e.senses?.[0] || e.def?.split(/[;,]/)[0];
      const here = readingOf(c);
      const py = here ? [here, ...(e.py || []).filter((x) => x !== here)] : (e.py || []);
      return h('li', {},
        h('p', {}, h('b', { class: 'np-zh', lang: 'zh-Hant', text: c }), ' ', h('span', { class: 'py', text: py.join(' · ') }), sense ? ` ${sense}` : null),
        e.parts?.length ? h('p', { class: 'np-parts' }, e.parts.map((p) => h('span', { class: 'np-part' }, h('span', { lang: 'zh-Hant', text: p.c }), ` ${p.m}`))) : null,
        h('button', { class: 'btn quiet', type: 'button', onclick: () => openChar(c, null, {}) }, 'More about ', h('span', { lang: 'zh-Hant', text: c })));
    })));
  Promise.all(chars.map((c) => brushPanel(c, { label: `${c}${readingOf(c) ? ` (${readingOf(c)})` : ''}, written with a brush` })
    .catch(() => null))).then((panels) => {
    panels = panels.filter(Boolean);
    fill(row, panels.map((p) => p.el));
    if (!panels.some((p) => p.hasStrokes)) return;
    const writeAll = writer(panels);
    let order = false;
    again.onclick = writeAll;
    orderBtn.onclick = () => { order = !order; for (const p of panels) p.showOrder(order); orderBtn.setAttribute('aria-pressed', String(order)); };
    again.hidden = reducedMotion(); // under reduced motion the name is already written, all at once
    orderBtn.hidden = false;
    whenSeen(row, writeAll);
  });
  return el;
}

function section(title, zh, layer, ...kids) {
  return h('section', { class: 'part' }, h('h2', {}, title, ' ', h('span', { class: 'zh-h', lang: 'zh-Hant', text: zh }), h('span', { class: 'layer', text: layer })), ...kids);
}
const zhBlock = (txt, gloss, ctx, seg) => h('p', { class: 'zh-text', lang: 'zh-Hant', 'data-zh-seg': seg }, hanify(txt || '', ctx, { gloss }));
/** An English rendering: stanzas of lines, each line in span.rl (the line Listen follows); sec is its Listen section. */
function renderBlock(lines, ctx, sec) {
  if (!lines?.length) return null;
  const box = h('div', { class: 'rendering', 'data-en-sec': sec });
  let stanza = h('p', {});
  for (const l of lines) {
    if (l === '') { if (stanza.childNodes.length) box.append(stanza); stanza = h('p', {}); continue; }
    if (stanza.childNodes.length) stanza.append(h('br'));
    stanza.append(h('span', { class: 'rl' }, rich(l, ctx)));
  }
  if (stanza.childNodes.length) box.append(stanza);
  return box;
}

/** The blocks of root marked with attr (data-zh-seg or data-en-sec), in that number's order. */
const blocksBy = (root, attr) => [...root.querySelectorAll(`[${attr}]`)].sort((a, b) => Number(a.getAttribute(attr)) - Number(b.getAttribute(attr)));

/**
 * The Listen rows of hexagram n (Chinese first), for the recordings in listen (data/listen.json), as
 * recordingFits() decides. The page's characters or words must equal the text's, and their count the number
 * of recorded times; if not, it logs the disagreement and shows no row. The recording's seq (the hash of the
 * characters or words it reads, written when it was recorded) must also equal the hash of the page's cells:
 * the counts alone pass a same-length edit. If seq differs, the row plays but lights nothing, so a text edited
 * after its recording never lights the wrong cell. English words are wrapped in span.w only when lit.
 */
function listenRows(n, t, r, root, listen) {
  const rows = [];
  const fits = (lang, rec, expected, actual) => {
    const v = recordingFits(rec, expected, actual);
    if (!v) console.error(`hexagram ${n}: page and recording disagree (${lang}: ${actual.length} on the page, ${expected.length} in the text, ${rec.n} recorded)`);
    if (v === 'unlit') console.error(`hexagram ${n}: the ${lang} recording reads another text (seq differs); it plays without lighting`);
    return v;
  };
  const row = (kind, rec, cells, lineEls, lineOf) => {
    let el = null;
    const f = followPage({ lineEls, lineOf, row: () => el });
    el = listenRow({ kind, n, file: rec.file, times: rec.t, end: rec.end, cells, onIndex: f.follow, onPress: f.press });
    if (el) rows.push(el);
  };
  // Play only: no cells and no times, so nothing lights and the page does not follow.
  const unlitRow = (kind, rec) => row(kind, { ...rec, t: [] }, [], [], []);

  const zh = listen?.zh?.[n];
  if (zh) {
    const segs = blocksBy(root, 'data-zh-seg');
    const cells = [], lineOf = [];
    segs.forEach((b, li) => { for (const c of b.querySelectorAll('.han, .lc')) { cells.push(c); lineOf.push(li); } });
    const v = fits('Chinese', zh, expectedChars(t), cells.map((c) => c.textContent));
    if (v === 'lit') row('zh', zh, cells, segs, lineOf);
    else if (v === 'unlit') unlitRow('zh', zh);
  }
  const en = r ? listen?.en?.[n] : null;
  if (en) {
    const lineEls = blocksBy(root, 'data-en-sec').flatMap((b) => [...b.querySelectorAll('.rl')]);
    const plans = lineEls.map(planLine);
    const v = fits('English', en, expectedWords(r), plans.flatMap((p) => p.words));
    if (v === 'lit') {
      const cells = [], lineOf = [];
      lineEls.forEach((el, li) => { for (const c of wrapWords(el, cells.length, plans[li]).cells) { cells.push(wordCell(c)); lineOf.push(li); } });
      row('en', en, cells, lineEls, lineOf);
    } else if (v === 'unlit') unlitRow('en', en);
  }
  return rows;
}
function leggeBlock(txt, ocr) {
  if (!txt) return h('p', { class: 'legge-missing muted small', text: 'Legge 1882: this line is not yet transcribed from the scan.' });
  return h('details', { class: 'legge' }, h('summary', { text: 'Legge, 1882' }), h('p', { text: txt }),
    ocr ? h('p', { class: 'muted small', text: 'From an OCR scan of Sacred Books of the East 16; small errors may remain.' }) : null);
}

function translatorsSection(list, tr, ctx) {
  const box = h('section', { class: 'translators' }, h('h2', { text: 'How translators split' }),
    h('p', { class: 'muted small' }, 'Each translator brings a frame. ', h('a', { href: '#/about?s=translators', text: 'All the translators' })));
  for (const e of list) {
    const p = tr.translators[e.who];
    const school = tr.schools[p?.school];
    box.append(h('div', { class: 'tr' },
      h('button', { type: 'button', class: 'tr-who', onclick: () => openTranslator(e.who, tr) }, p ? `${p.name.split(',')[0]} (${p.year})` : e.who),
      school ? h('span', { class: 'chip', text: school.name }) : null,
      h('p', { class: 'tr-on', lang: 'zh-Hant' }, hanify(e.on, ctx)),
      rich(e.body, ctx, { block: true, refs: true })));
  }
  return box;
}

export function openTranslator(id, tr, origin) {
  const p = tr.translators[id];
  if (!p) return;
  openSheet({
    origin,
    key: `tr:${id}`, kind: 'Translator', title: `${p.name}, ${p.year}`,
    build: () => h('div', {},
      h('p', { class: 'work', text: `“${p.work}”` }),
      tr.schools[p.school] ? h('p', {}, h('b', { text: `${tr.schools[p.school].name}. ` }), tr.schools[p.school].short) : null,
      h('p', { text: p.frame }), p.story ? h('p', { text: p.story }) : null,
      h('p', {}, h('b', { text: 'What it sees. ' }), p.sees), h('p', {}, h('b', { text: 'What it hides. ' }), p.hides),
      p.pd ? h('p', { class: 'muted small', text: 'Public domain: quoted in this app.' }) : h('p', { class: 'muted small', text: 'In copyright: described here, never quoted.' })),
  });
}

function questionSection(qs, jbox) {
  return h('section', { class: 'questions' }, h('h2', { text: 'Sit with it' }),
    qs.map((q) => h('div', { class: 'q' }, h('p', { class: 'claim', text: q.claim }), h('ul', {}, q.prompts.map((p) => h('li', {}, linkRefs(p)))),
      h('button', { class: 'btn quiet small', type: 'button', text: 'Write about this', onclick: () => jbox.answer(q) }))));
}

// The box's draft writer ends when the router has put another page in its place (releaseGone). After "Remove it
// from this browser", a box with typed text keeps it (afterWipeDrafts in app.js).

function journalBox(n, draw) {
  const ta = keepAboveKeyboard(h('textarea', { id: `journal-${n}`, rows: 5, placeholder: 'What arises?', 'aria-label': 'Journal entry' }));
  ta.value = journalStore.loadDraft(n);
  let q = null;
  const stamp = syncer.stamp(); // the box belongs to the account it opened under: a save under another is refused
  const qLine = h('p', { class: 'muted small', hidden: true });
  const writer = draftWriter({ load: () => journalStore.loadDraft(n), save: (v) => journalStore.saveDraft(n, v), text: () => ta.value, el: ta });
  ta.addEventListener('input', () => writer.schedule());
  const list = h('ul', { class: 'entries' });
  const drawList = () => fill(list, state.journal.entries.filter((e) => e.unit === n).reverse().map((e) => h('li', {},
    h('p', { class: 'muted small', text: `${fmtDate(e.createdAt)}${e.q ? ` · ${e.q.claim}` : ''}` }), h('p', { class: 'entry-text', text: e.text }))));
  drawList();
  let saving = false;
  const save = async () => {
    const raw = ta.value;
    const text = raw.trim();
    if (!text || saving) return;
    // The save may wait while another tab removes the journal: the text stays in the box meanwhile, and a
    // second tap adds nothing. Not saved (storage full): it stays in memory, for Export, and in the box.
    saving = true;
    const question = q;
    let ok = false;
    try { ok = await state.change((j) => { journalStore.addEntry(j, { unit: n, text, drawId: draw?.id, q: question }); }, stamp); } finally { saving = false; }
    if (!ok) return;
    if (ta.value === raw) { ta.value = ''; q = null; qLine.hidden = true; } // the reader may have typed more meanwhile
    writer.saved(raw);
    drawList(); toast('Saved to your journal.'); track('journal-save', n);
  };
  const el = h('section', { class: 'journal-box' }, h('h2', { text: 'Journal' }), qLine, ta,
    h('div', { class: 'row' }, h('button', { class: 'btn primary', type: 'button', text: 'Save', onclick: save }), h('a', { class: 'muted small', href: '#/journal', text: 'All entries' })), list);
  return { el, answer: (question) => { q = question; qLine.textContent = `Answering: ${question.claim}`; qLine.hidden = false; ta.focus(); } };
}
