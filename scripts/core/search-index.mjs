// Write the search index that app/js/core/search.js loads in the browser. (Core script.)
// The pack builds its documents; writeIndex() embeds each with the same code that embeds a query and
// writes <out>/index.json (the documents without their bodies, the keyword text, and vecsHash, the hash of
// vecs.bin) and <out>/vecs.bin (int8, count x dim).
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { isAbsolute } from 'node:path';
import { pathToFileURL } from 'node:url';
import { MODEL, loadModel, embed, toInt8, bytesHash } from '../../app/js/core/search.js';

/** [[text|id]] marks become their text; runs of white space become one space. */
export const plain = (s) => String(s || '').replace(/\[\[([^|\]]*)\|[^\]]*\]\]/g, '$1').replace(/\s+/g, ' ').trim();
/** Plain text cut at a word boundary, with an ellipsis, when it is longer than n. */
export const snip = (s, n = 170) => { const t = plain(s); return t.length > n ? `${t.slice(0, n).replace(/\s+\S*$/, '')}…` : t; };
/** Plain text, lower case, without accents: what keywords() matches a query against. */
export const fold = (s) => plain(s).toLowerCase().normalize('NFD').replace(/\p{Mn}/gu, '');

const dirUrl = (out, root) => {
  const u = out instanceof URL ? new URL(out) : isAbsolute(out) ? pathToFileURL(out) : new URL(out, root);
  if (!u.pathname.endsWith('/')) u.pathname += '/';
  return u;
};

/**
 * docs: [{ type, key, title, body, units: number[], snippet?, names? }]. The snippet is cut from `snippet`, else
 * from the body. names: short names a reader may type alone (a surname, the name of a unit); a query equal to
 * one puts the doc first (rank() in app/js/core/search.js). They are not embedded and not keyword text.
 * root: the repository folder (URL); the model is read from app/model/ under it, and `out` resolves against it.
 */
export function writeIndex({ docs, root, model = MODEL, out = 'app/data/search/' }) {
  const meta = JSON.parse(readFileSync(new URL(`app/model/${model}.json`, root), 'utf8'));
  const bin = readFileSync(new URL(`app/model/${model}.bin`, root));
  const m = loadModel(meta, bin.buffer.slice(bin.byteOffset, bin.byteOffset + bin.byteLength));
  const rows = docs.map((d) => {
    const title = plain(d.title);
    return { type: d.type, key: d.key, title, snippet: snip(d.snippet ?? d.body), units: d.units || [], names: (d.names || []).map(plain), text: `${title}. ${plain(d.body)}` };
  });
  const vecs = new Int8Array(rows.length * m.dim);
  rows.forEach((r, i) => { const v = embed(m, r.text); if (v) vecs.set(toInt8(v), i * m.dim); });
  const dir = dirUrl(out, root);
  mkdirSync(dir, { recursive: true });
  // vecsHash: the page refuses a vecs.bin of another build (one of the two files cached), even one of the same size.
  writeFileSync(new URL('index.json', dir), JSON.stringify({
    model, dim: m.dim, count: rows.length, vecsHash: bytesHash(vecs.buffer),
    docs: rows.map(({ type, key, title, snippet, units, names }) => ({ type, key, title, snippet, units, ...(names.length ? { names } : {}) })),
    text: rows.map((r) => fold(r.text)),
  }));
  writeFileSync(new URL('vecs.bin', dir), Buffer.from(vecs.buffer));
  const byType = {};
  for (const r of rows) byType[r.type] = (byType[r.type] || 0) + 1;
  return { count: rows.length, byType };
}

/** The excerpt the Library shows for a document: its plain body, cut at 600 characters. */
export const excerpt = (s) => snip(s, 600);

/**
 * A library search over many books reads two files next to the index: library.json (the book, the result
 * labels, and each doc's link and context) and excerpts.json (each doc's body, cut). Both list the docs in the
 * order of index.json and carry its vecsHash. Call it after writeIndex with the same docs.
 * book: { id, title, origin }; labels: the label of each doc type; hrefOf(doc), contextOf(doc): strings.
 */
export function writeLibraryExport({ docs, root, book, labels, hrefOf, contextOf, out = 'app/data/search/' }) {
  const dir = dirUrl(out, root);
  const { vecsHash, count } = JSON.parse(readFileSync(new URL('index.json', dir), 'utf8'));
  if (docs.length !== count) throw new Error(`library export: ${docs.length} docs, but index.json has ${count}; call it with the docs writeIndex got`);
  writeFileSync(new URL('library.json', dir), JSON.stringify({
    v: 1, book, vecsHash, labels, docs: docs.map((d) => ({ href: hrefOf(d), context: contextOf(d) })),
  }));
  writeFileSync(new URL('excerpts.json', dir), JSON.stringify({ v: 1, vecsHash, excerpts: docs.map((d) => excerpt(d.body)) }));
  return { count: docs.length };
}
