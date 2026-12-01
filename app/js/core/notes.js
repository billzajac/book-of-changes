// Marked text → tappable phrases and characters; note and character sheets. (Core.)
// The text pack configures note-kind labels, the lexicon loader, character links, and charHead(c, entry):
// a node shown right under the big character (this app: a play button per Mandarin reading), or null.
// linkRefs(text, plain): the pack's reference links (a node or fragment; plain(t) renders the other text), or null.
// It applies in note sheets (body and Sources), character sheets (Here, Senses, Parts, Shuowen, Story), and in
// rich(…, { refs: true }). rich() leaves it off by default: a rendering's cells belong to Listen.
import { h } from './ui.js';
import { parseMarked, isHan } from './markup.js';
import { openSheet } from './sheet.js';
import { takeTap } from './trail.js';

let CFG = { kindLabel: {}, getLexicon: async () => ({}), charLinks: () => [], extraCharRows: null, charHead: null, linkRefs: null };
export function configureNotes(cfg) { CFG = { ...CFG, ...cfg }; }

/** Punctuation that must not start a line: glue it to the phrase before it. */
const CLOSING_PUNCT = /^[.,;:!?…’”)\]»。，；：！？、」』）]+/;

/** Plain text with the pack's reference links (when it gave linkRefs); other text through plain(t). */
export function linkText(text, plain = (t) => document.createTextNode(t)) {
  return CFG.linkRefs ? CFG.linkRefs(String(text ?? ''), plain) : plain(String(text ?? ''));
}

/**
 * Render a string with [[text|id]] marks and inline Han characters.
 * ctx = { notes: {id: note} }. refs: also link references in the plain text (CFG.linkRefs). Never pass it for
 * text whose cells Listen counts or lights.
 */
export function rich(str, ctx = {}, { block = false, refs = false } = {}) {
  const plain = refs ? (t) => linkText(t, (x) => hanify(x, ctx)) : (t) => hanify(t, ctx);
  const frag = document.createDocumentFragment();
  const segs = parseMarked(str || '');
  for (let i = 0; i < segs.length; i++) {
    const seg = segs[i];
    if (seg.note && ctx.notes?.[seg.note]) {
      const btn = h('button', { type: 'button', class: 'mark', 'aria-haspopup': 'dialog', onclick: () => openNote(seg.note, ctx) }, hanify(seg.text, ctx, { inert: true }));
      const next = segs[i + 1];
      const punct = next && !next.note ? next.text.match(CLOSING_PUNCT)?.[0] : null;
      if (punct) { segs[i + 1] = { ...next, text: next.text.slice(punct.length) }; frag.append(h('span', { class: 'glue' }, btn, punct)); } else frag.append(btn);
    } else if (seg.text) frag.append(plain(seg.text));
  }
  return block ? h('p', {}, frag) : frag;
}

/** Wrap Han characters in tappable buttons (inert: styled spans); other text stays plain. */
export function hanify(text, ctx = {}, { inert = false, gloss = null } = {}) {
  const frag = document.createDocumentFragment();
  let buf = '';
  let k = 0;
  const flush = () => { if (buf) { frag.append(document.createTextNode(buf)); buf = ''; } };
  for (const c of text) {
    if (isHan(c)) {
      flush();
      const here = gloss?.[String(k)];
      frag.append(inert ? h('span', { class: 'han', lang: 'zh-Hant' }, c)
        : h('button', { type: 'button', class: here ? 'han glossed' : 'han', lang: 'zh-Hant', onclick: () => openChar(c, here, ctx) }, c));
    } else if (!buf && CLOSING_PUNCT.test(c) && frag.lastChild?.classList?.contains('han')) {
      // Closing punctuation must not start a line: glue it to the character before.
      const prev = frag.lastChild;
      frag.append(h('span', { class: 'glue' }, prev, c));
    } else if (!buf && CLOSING_PUNCT.test(c) && frag.lastChild?.classList?.contains('glue')) {
      frag.lastChild.append(c);
    } else buf += c;
    k++;
  }
  flush();
  return frag;
}

/** Chinese text in a span; each Han character is a button that opens its character sheet. */
export const hanText = (text, cls = null, ctx = {}) => h('span', { lang: 'zh-Hant', class: cls },
  [...text].map((c) => (isHan(c) ? h('button', { type: 'button', class: 'han', onclick: () => openChar(c, null, ctx) }, c) : c)));

/** origin: the tap that opened it, when the caller awaited first (takeTap() before the await); else this click's. */
export function openNote(id, ctx, origin) {
  const n = ctx.notes[id];
  openSheet({
    origin,
    key: `note:${id}`,
    kind: CFG.kindLabel[n.kind] || n.kind,
    title: n.title,
    build: () => {
      const box = h('div', {});
      for (const para of String(n.body).split(/\n{2,}/)) box.append(rich(para, ctx, { block: true, refs: true }));
      if (n.src?.length) box.append(h('p', { class: 'src' }, 'Sources: ', linkText(n.src.join('; '))));
      return box;
    },
  });
}

export async function openChar(c, occurrence, ctx = {}) {
  const origin = takeTap(); // before the await: the tap belongs to this click only
  const lex = await CFG.getLexicon().catch(() => ({}));
  const e = lex[c] || {};
  openSheet({
    origin,
    key: `char:${c}`,
    kind: 'Character',
    title: `${c}  ${(e.py || []).join(' / ')}`,
    build: () => {
      const box = h('div', {});
      box.append(h('div', { class: 'big-han', lang: 'zh-Hant', 'aria-hidden': 'true', text: c }));
      const head = CFG.charHead?.(c, e);
      if (head) box.append(head);
      const dl = h('dl', {});
      const row = (label, node) => { if (node) dl.append(h('dt', { text: label }), h('dd', {}, node)); };
      if (occurrence) row('Here', rich(occurrence, ctx, { refs: true }));
      if (e.senses?.length) row('Senses', h('span', {}, linkText(e.senses.join('; '))));
      if (e.def) row('Dictionary (Unihan)', h('span', { text: e.def }));
      if (e.parts?.length) row('Parts', h('span', {}, e.parts.map((p, i) => [i ? ' + ' : '', h('span', { lang: 'zh-Hant', class: 'zh-quote', text: p.c }), ' ', linkText(p.m)])));
      if (e.shuowen) row('Shuowen Jiezi (c. 100 CE)', h('span', {}, h('span', { class: 'zh-quote', lang: 'zh-Hant', text: e.shuowen }), e.shuowenEn ? [' — ', linkText(e.shuowenEn)] : null));
      if (e.story) row('Story', rich(e.story, ctx, { refs: true }));
      CFG.extraCharRows?.(c, e, row);
      box.append(dl);
      box.append(h('div', { class: 'links' }, CFG.charLinks(c).map((l) => h('a', { href: l.href, target: '_blank', rel: 'noopener noreferrer', text: l.label }))));
      return box;
    },
  });
}
