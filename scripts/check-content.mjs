// Check hexagram files against the source text and the style rules.
// Usage: node scripts/check-content.mjs [NN ...] [--all]   (--all also requires all 64 files)
import { readFileSync, readdirSync, existsSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const read = (p) => JSON.parse(readFileSync(new URL(p, root), 'utf8'));
const zh = read('sources/zhouyi.json');
const translators = read('app/data/translators.json').translators;
const shuowen = readFileSync(new URL('sources/shuowen.txt', root), 'utf8');

const KINDS = new Set(['etymology', 'gap', 'history', 'wordplay', 'variant', 'wings', 'legge', 'translators', 'position', 'image', 'pair', 'practice']);
const LENSES = new Set(['ground', 'flow', 'inner', 'relating', 'body', 'practice']);
const BANNED = ['superior man', 'good fortune', 'misfortune', 'evil', 'perseverance', 'furthers', 'god', 'sin', 'destiny', 'fate'];
const MARK = /\[\[([^\[\]|]+)\|([A-Za-z0-9_\-]+)\]\]/g;
const HAN = /\p{Script=Han}/u;

const args = process.argv.slice(2);
const all = args.includes('--all');
const dir = new URL('app/data/hexagrams/', root);
const have = existsSync(dir) ? readdirSync(dir).filter((f) => /^\d\d\.json$/.test(f)).sort() : [];
const want = args.filter((a) => /^\d+$/.test(a)).map((a) => `${String(a).padStart(2, '0')}.json`);
const files = want.length ? want : have;

let errors = 0;
const err = (f, m) => { errors++; console.log(`${f}: ${m}`); };
const words = (s) => String(s || '').trim().split(/\s+/).filter(Boolean).length;

if (all) for (let n = 1; n <= 64; n++) { const f = `${String(n).padStart(2, '0')}.json`; if (!have.includes(f)) err(f, 'missing'); }

for (const f of files) {
  let d;
  try { d = JSON.parse(readFileSync(new URL(f, dir), 'utf8')); } catch (e) { err(f, `cannot read: ${e.message}`); continue; }
  const n = Number(f.slice(0, 2));
  const src = zh[n - 1];
  if (d.n !== n) err(f, `n is ${d.n}`);
  if (d.name?.zh !== src.name) err(f, `name.zh ${d.name?.zh} ≠ ${src.name}`);
  for (const k of ['py', 'en']) if (!d.name?.[k]) err(f, `name.${k} missing`);
  if (!d.title) err(f, 'title missing');
  if (words(d.moment) < 10 || words(d.moment) > 35) err(f, `moment is ${words(d.moment)} words (12–30)`);
  if (d.judgment?.zh !== src.judgment) err(f, `judgment.zh differs from source:\n   ${d.judgment?.zh}\n   ${src.judgment}`);
  if (d.image?.zh !== src.image) err(f, `image.zh differs from source:\n   ${d.image?.zh}\n   ${src.image}`);
  if (!Array.isArray(d.lines) || d.lines.length !== src.lines.length) err(f, `lines: ${d.lines?.length}, want ${src.lines.length}`);
  (d.lines || []).forEach((l, i) => {
    const s = src.lines[i] || {};
    if (l.label !== s.label) err(f, `line ${i + 1} label ${l.label} ≠ ${s.label}`);
    if (l.zh !== s.zh) err(f, `line ${i + 1} zh differs:\n   ${l.zh}\n   ${s.zh}`);
    if (!Array.isArray(l.rendering) || !l.rendering.length) err(f, `line ${i + 1} rendering missing`);
    const w = words(l.comment);
    if (w < 30 || w > 110) err(f, `line ${i + 1} comment ${w} words (40–90)`);
  });

  // Gloss offsets land on Han characters, and every Han character has a gloss at its own offset (style guide §4.9).
  const glossCheck = (sec, zhText, gloss, where) => {
    const cps = [...(zhText || '')];
    for (const k of Object.keys(gloss || {})) if (!HAN.test(cps[Number(k)] || '')) err(f, `${where} gloss key ${k} is not on a Han character`);
    const missing = cps.map((c, i) => (HAN.test(c) && !gloss?.[i] ? `${i}:${c}` : null)).filter(Boolean);
    if (missing.length) err(f, `${where} has no gloss for ${missing.join(' ')}`);
  };
  glossCheck('j', d.judgment?.zh, d.judgment?.gloss, 'judgment');
  (d.lines || []).forEach((l, i) => glossCheck('l', l.zh, l.gloss, `line ${i + 1}`));

  // Marks and notes.
  const notes = d.notes || {};
  const used = new Set();
  const texts = [
    ...(d.judgment?.rendering || []), ...(d.image?.rendering || []),
    ...(d.lines || []).flatMap((l) => [...(l.rendering || []), l.comment || '']),
    ...Object.values(d.lenses || {}), ...Object.values(notes).map((x) => x.body || ''),
  ];
  for (const t of texts) for (const m of String(t).matchAll(MARK)) { used.add(m[2]); if (!notes[m[2]]) err(f, `mark → missing note "${m[2]}"`); }
  const marksInRendering = [...(d.judgment?.rendering || []), ...(d.image?.rendering || []), ...(d.lines || []).flatMap((l) => l.rendering || [])]
    .join('\n').match(MARK)?.length || 0;
  if (marksInRendering < 8) err(f, `${marksInRendering} marked phrases in renderings (10–22)`);
  for (const [id, x] of Object.entries(notes)) {
    if (!KINDS.has(x.kind)) err(f, `note ${id}: kind "${x.kind}"`);
    if (!x.title) err(f, `note ${id}: no title`);
    const w = words(x.body);
    if (w < 30 || w > 200) err(f, `note ${id}: ${w} words (40–180)`);
    if (!used.has(id)) err(f, `note ${id} is never marked`);
  }
  if (!Object.values(notes).some((x) => x.kind === 'pair')) err(f, 'no pair note');

  // The pipeline never shows to a reader (style guide §4.9).
  const LEAK = /\b(our source|the source (?:file|text) (?:lacks|drops|omits)|in our (?:copy|file|data)|the scan|OCR|zhouyi\.json|legge\.json)\b/i;
  for (const [where, t] of [...Object.entries(notes).map(([id, x]) => [`note ${id}`, x.body]), ...Object.entries(d.lenses || {}).map(([k, v]) => [`lens ${k}`, v]),
    ...(d.lines || []).map((l, i) => [`line ${i + 1} comment`, l.comment]), ...(d.translators || []).map((x) => [`translators ${x.who}`, x.body])]) {
    const m = String(t || '').match(LEAK);
    if (m) err(f, `${where} shows the pipeline to the reader: "${m[0]}"`);
  }

  // Banned frames in renderings (a note may discuss them).
  const rendered = [...(d.judgment?.rendering || []), ...(d.image?.rendering || []), ...(d.lines || []).flatMap((l) => l.rendering || []), d.moment || '', d.title || '']
    .join(' ').replace(MARK, '$1').toLowerCase();
  for (const b of BANNED) if (new RegExp(`\\b${b}\\b`).test(rendered)) err(f, `banned frame in rendering: "${b}"`);

  const lens = Object.keys(d.lenses || {});
  if (lens.length < 4) err(f, `${lens.length} lenses (≥4)`);
  for (const k of lens) { if (!LENSES.has(k)) err(f, `lens "${k}"`); const w = words(d.lenses[k]); if (w < 45 || w > 180) err(f, `lens ${k}: ${w} words (60–160)`); }

  const tr = d.translators || [];
  if (tr.length < 2 || tr.length > 4) err(f, `${tr.length} translators entries (2–4)`);
  for (const t of tr) { if (!translators[t.who]) err(f, `translators who "${t.who}"`); if (!t.on || words(t.body) < 30 || words(t.body) > 140) err(f, `translators ${t.who}: on/body`); }

  const qs = d.questions || [];
  if (qs.length < 2 || qs.length > 3) err(f, `${qs.length} questions (2–3)`);
  for (const q of qs) {
    if (!q.id || !q.claim) err(f, 'question without id/claim');
    const w = words(q.claim); if (w < 6 || w > 30) err(f, `question ${q.id}: claim ${w} words`);
    if (!Array.isArray(q.prompts) || q.prompts.length < 3 || q.prompts.length > 5) err(f, `question ${q.id}: ${q.prompts?.length} prompts`);
  }

  for (const [c, e] of Object.entries(d.chars || {})) {
    if ([...c].length !== 1 || !HAN.test(c)) err(f, `chars key "${c}"`);
    if (e.shuowen && !shuowen.includes(e.shuowen)) err(f, `chars ${c}: shuowen line not found in sources/shuowen.txt`);
  }
}

console.log(errors ? `\n${errors} problem(s) in ${files.length} file(s).` : `OK: ${files.length} hexagram file(s).`);
process.exit(errors ? 1 : 0);
