// One hexagram: the figure and its images, judgment, Great Image, six lines, translators, lenses, questions, journal.
import { h, fill, fmtDate, keepAboveKeyboard, toast } from '../core/ui.js';
import { rich, hanify } from '../core/notes.js';
import { openSheet } from '../core/sheet.js';
import { track } from '../core/track.js';
import { getHexagram, getText, getTranslators } from '../text/data.js';
import { bitsOf, trigramsOf, TRIGRAMS, opposite, inverse, nuclear, parseLabel, POSITION } from '../text/hexagram.js';
import { figure, hexFigure, picto } from '../text/figure.js';
import { journalStore } from '../text/pack.js';
import { LENS } from '../text/sections.js';
import { state } from '../app.js';

export async function hexagramView(n, drawId, line = null) {
  if (!(n >= 1 && n <= 64)) return h('p', { text: 'There are 64 hexagrams.' });
  const [{ text: t, rich: r }, all, tr] = await Promise.all([getHexagram(n), getText(), getTranslators()]);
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
  if (r?.moment) root.append(h('p', { class: 'moment', text: r.moment }));

  // The two images.
  const triRow = (name, where) => h('div', { class: 'tri' }, picto(name, { size: 30 }),
    h('span', {}, h('b', { lang: 'zh-Hant', text: name }), ` ${TRIGRAMS[name].imageEn} `, h('span', { class: 'muted', text: `${where} · ${TRIGRAMS[name].attrEn}` })));
  root.append(h('section', { class: 'tris', 'aria-label': 'The two trigrams' },
    triRow(tri.upper, 'above'), triRow(tri.lower, 'below'),
    h('a', { class: 'small muted', href: '#/trigrams', text: 'The eight trigrams' })));

  // Relations: what it becomes, and its kin.
  const rel = (label, zh, k, extra) => h('a', { class: `rel${extra ? ' becomes' : ''}`, href: `#/h/${k}` },
    hexFigure(k, { size: 30 }), h('span', {}, h('span', { class: 'rel-label' }, label, ' ', h('span', { lang: 'zh-Hant', class: 'muted', text: zh })), h('span', { lang: 'zh-Hant', text: `${k} ${all[k - 1].name}` })));
  const rels = h('nav', { class: 'rels', 'aria-label': 'Related hexagrams' });
  if (draw?.relating && draw.unit === n) rels.append(rel('Becomes', '之', draw.relating, true));
  rels.append(rel('Nuclear', '互', nuclear(n)), rel('Opposite', '錯', opposite(n)));
  if (inverse(n) !== n) rels.append(rel('Inverse', '綜', inverse(n)));
  rels.append(h('span', { class: 'seq' },
    n > 1 ? h('a', { href: `#/h/${n - 1}`, text: `‹ ${n - 1}` }) : null,
    n < 64 ? h('a', { href: `#/h/${n + 1}`, text: `${n + 1} ›` }) : null));
  root.append(rels);

  if (draw && draw.unit === n) {
    root.append(h('p', { class: 'cast-note' }, `Cast ${fmtDate(draw.at)} by ${draw.method === 'coins' ? 'three coins' : 'yarrow stalks'}. `,
      moving.length ? `Moving lines: ${moving.map((p) => POSITION[p - 1]).join(', ')}. They are marked below.` : 'No line moves.'));
  }
  if (!r) root.append(h('p', { class: 'pending' }, 'Our rendering of this hexagram is still being written. The Chinese and Legge’s 1882 version are below.'));

  // Judgment.
  root.append(section('The judgment', '卦辭', 'Zhouyi · Western Zhou',
    zhBlock(t.judgment, r?.judgment?.gloss, ctx), renderBlock(r?.judgment?.rendering, ctx), leggeBlock(t.legge.judgment, t.legge.ocr)));

  // The Great Image (Ten Wings).
  root.append(section('The image', '大象', 'Ten Wings · later commentary',
    zhBlock(t.image, null, ctx), renderBlock(r?.image?.rendering, ctx)));

  // Lines, bottom to top.
  const lines = h('section', { class: 'lines', 'aria-label': 'The lines' }, h('h2', {}, 'The lines ', h('span', { class: 'zh-h', lang: 'zh-Hant', text: '爻辭' })),
    h('p', { class: 'muted small', text: 'Read from the bottom up: the first line is the beginning of the moment, the top line its end.' }));
  t.lines.forEach((ln, i) => {
    const { pos, firm } = parseLabel(ln.label);
    const rl = r?.lines?.[i];
    const isMoving = moving.includes(pos) || (pos === 7 && moving.length === 6);
    const where = pos === 7 ? `all lines ${firm ? 'firm' : 'open'} and moving` : `${POSITION[pos - 1]} line · ${firm ? 'firm (nine)' : 'open (six)'}`;
    lines.append(h('div', { class: `line${isMoving ? ' moving' : ''}`, id: `line-${pos}` },
      h('div', { class: 'line-fig' }, pos <= 6 ? figure(bits, { size: 30, highlight: pos }) : figure(bits, { size: 30, moving: [1, 2, 3, 4, 5, 6] })),
      h('div', { class: 'line-body' },
        h('h3', {}, h('span', { lang: 'zh-Hant', text: ln.label }), ' ', h('span', { class: 'muted', text: where }), isMoving ? h('span', { class: 'badge', text: 'moving' }) : null),
        zhBlock(ln.zh, rl?.gloss, ctx),
        renderBlock(rl?.rendering, ctx),
        rl?.comment ? h('p', { class: 'comment' }, rich(rl.comment, ctx)) : null,
        leggeBlock(t.legge.lines[i], t.legge.ocr))));
  });
  root.append(lines);

  if (r?.translators?.length) root.append(translatorsSection(r.translators, tr, ctx));
  if (r?.lenses) {
    const box = h('section', { class: 'lenses' }, h('h2', { text: 'Reflections' }));
    for (const k of Object.keys(LENS)) if (r.lenses[k]) box.append(h('div', { class: 'lens' }, h('h3', { text: LENS[k] }), rich(r.lenses[k], ctx, { block: true })));
    root.append(box);
  }
  const jbox = journalBox(n, draw);
  if (r?.questions?.length) root.append(questionSection(r.questions, jbox));
  root.append(jbox.el);
  // A search result for a line (#/h/N?l=P). The timer starts after the last await above, so it runs after
  // the router has put the page in the document and scrolled to the top.
  if (line) setTimeout(() => { if (root.isConnected) root.querySelector(`#line-${line}`)?.scrollIntoView({ block: 'start' }); }, 0);
  return root;
}

function section(title, zh, layer, ...kids) {
  return h('section', { class: 'part' }, h('h2', {}, title, ' ', h('span', { class: 'zh-h', lang: 'zh-Hant', text: zh }), h('span', { class: 'layer', text: layer })), ...kids);
}
const zhBlock = (txt, gloss, ctx) => h('p', { class: 'zh-text', lang: 'zh-Hant' }, hanify(txt || '', ctx, { gloss }));
function renderBlock(lines, ctx) {
  if (!lines?.length) return null;
  const box = h('div', { class: 'rendering' });
  let stanza = h('p', {});
  for (const l of lines) {
    if (l === '') { if (stanza.childNodes.length) box.append(stanza); stanza = h('p', {}); continue; }
    if (stanza.childNodes.length) stanza.append(h('br'));
    stanza.append(rich(l, ctx));
  }
  if (stanza.childNodes.length) box.append(stanza);
  return box;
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
      rich(e.body, ctx, { block: true })));
  }
  return box;
}

export function openTranslator(id, tr) {
  const p = tr.translators[id];
  if (!p) return;
  openSheet({
    key: `tr:${id}`, kind: 'Translator', title: `${p.name}, ${p.year}`,
    build: () => h('div', {},
      h('p', {}, h('i', { text: p.work })),
      tr.schools[p.school] ? h('p', {}, h('b', { text: `${tr.schools[p.school].name}. ` }), tr.schools[p.school].short) : null,
      h('p', { text: p.frame }), p.story ? h('p', { text: p.story }) : null,
      h('p', {}, h('b', { text: 'What it sees. ' }), p.sees), h('p', {}, h('b', { text: 'What it hides. ' }), p.hides),
      p.pd ? h('p', { class: 'muted small', text: 'Public domain: quoted in this app.' }) : h('p', { class: 'muted small', text: 'In copyright: described here, never quoted.' })),
  });
}

function questionSection(qs, jbox) {
  return h('section', { class: 'questions' }, h('h2', { text: 'Sit with it' }),
    qs.map((q) => h('div', { class: 'q' }, h('p', { class: 'claim', text: q.claim }), h('ul', {}, q.prompts.map((p) => h('li', { text: p }))),
      h('button', { class: 'btn quiet small', type: 'button', text: 'Write about this', onclick: () => jbox.answer(q) }))));
}

function journalBox(n, draw) {
  const ta = keepAboveKeyboard(h('textarea', { id: `journal-${n}`, rows: 5, placeholder: 'What arises?', 'aria-label': 'Journal entry' }));
  ta.value = journalStore.loadDraft(n);
  let q = null;
  const qLine = h('p', { class: 'muted small', hidden: true });
  ta.addEventListener('input', () => journalStore.saveDraft(n, ta.value));
  const list = h('ul', { class: 'entries' });
  const drawList = () => fill(list, state.journal.entries.filter((e) => e.unit === n).reverse().map((e) => h('li', {},
    h('p', { class: 'muted small', text: `${fmtDate(e.createdAt)}${e.q ? ` · ${e.q.claim}` : ''}` }), h('p', { class: 'entry-text', text: e.text }))));
  drawList();
  const save = () => {
    const text = ta.value.trim();
    if (!text) return;
    journalStore.addEntry(state.journal, { unit: n, text, drawId: draw?.id, q });
    if (state.persist()) { ta.value = ''; journalStore.saveDraft(n, ''); q = null; qLine.hidden = true; drawList(); toast('Saved to your journal.'); track('journal-save', n); }
  };
  const el = h('section', { class: 'journal-box' }, h('h2', { text: 'Journal' }), qLine, ta,
    h('div', { class: 'row' }, h('button', { class: 'btn primary', type: 'button', text: 'Save', onclick: save }), h('a', { class: 'muted small', href: '#/journal', text: 'All entries' })), list);
  return { el, answer: (question) => { q = question; qLine.textContent = `Answering: ${question.claim}`; qLine.hidden = false; ta.focus(); } };
}
