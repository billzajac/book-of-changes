// Static-embedding search: a BERT WordPiece tokenizer and a Model2Vec-style lookup. (Core.)
// A text's vector is the mean of its tokens' vectors, normalized. No neural network runs here: the
// model is a table of 4-bit token vectors (app/model/). Pure functions, used by the browser and by
// scripts/core/search-index.mjs, so queries and documents share one code path. makeSearchData()
// loads the model and the index in the browser, and the chapter search (deep.js) when the reader asks for it.
import { loadChunks, makeEncoder, loadDeep, fnv } from './deep.js';

export const MODEL = 'potion-r29k-256-q4';

const isCjk = (o) => (o >= 0x4E00 && o <= 0x9FFF) || (o >= 0x3400 && o <= 0x4DBF) || (o >= 0x20000 && o <= 0x2A6DF)
  || (o >= 0x2A700 && o <= 0x2CEAF) || (o >= 0xF900 && o <= 0xFAFF) || (o >= 0x2F800 && o <= 0x2FA1F);
const isPunct = (ch) => {
  const o = ch.codePointAt(0);
  if ((o >= 33 && o <= 47) || (o >= 58 && o <= 64) || (o >= 91 && o <= 96) || (o >= 123 && o <= 126)) return true;
  return /\p{P}/u.test(ch);
};
const isControl = (ch) => (ch === '\t' || ch === '\n' || ch === '\r') ? false : /[\p{Cc}\p{Cf}]/u.test(ch);
const isSpace = (ch) => /\s/u.test(ch);
// Lower case, no accents: the folding of the query keywords, the keyword text, and the titles.
const foldCase = (s) => String(s).toLowerCase().normalize('NFD').replace(/\p{Mn}/gu, '');
// The words of a text, folded and joined by one space: "  SMITH? " and "Smith" read the same.
const wordsOf = (s) => (foldCase(s).match(/[\p{L}\p{N}]+/gu) || []).join(' ');

/** BertNormalizer (clean text, space around CJK, lowercase, strip accents) + BertPreTokenizer. */
export function preTokenize(text) {
  let s = '';
  for (const ch of String(text)) {
    const o = ch.codePointAt(0);
    if (o === 0 || o === 0xFFFD || isControl(ch)) continue;
    if (isSpace(ch)) s += ' ';
    else if (isCjk(o)) s += ` ${ch} `;
    else s += ch;
  }
  s = foldCase(s);
  const words = [];
  for (const w of s.split(' ')) {
    if (!w) continue;
    let cur = '';
    for (const ch of w) {
      if (isPunct(ch)) { if (cur) words.push(cur); words.push(ch); cur = ''; } else cur += ch;
    }
    if (cur) words.push(cur);
  }
  return words;
}

/** Greedy longest-match WordPiece. A word that cannot be split becomes [UNK]. */
export function wordPiece(word, vocab, unk = '[UNK]') {
  const chars = [...word];
  if (chars.length > 100) return [unk];
  const out = [];
  let start = 0;
  while (start < chars.length) {
    let end = chars.length, piece = null;
    while (start < end) {
      const sub = (start > 0 ? '##' : '') + chars.slice(start, end).join('');
      if (vocab.has(sub)) { piece = sub; break; }
      end--;
    }
    if (piece == null) return [unk];
    out.push(piece);
    start = end;
  }
  return out;
}

export function tokenize(text, vocab) {
  return preTokenize(text).flatMap((w) => wordPiece(w, vocab));
}

/** meta: the model JSON; buf: ArrayBuffer of the model .bin. */
export function loadModel(meta, buf) {
  const { dim, rows } = meta;
  const scale = new Float32Array(buf, 0, rows);
  const packed = new Uint8Array(buf, rows * 4, rows * dim / 2);
  const ids = new Map(meta.tokens.map((t, i) => [t, i]));
  return { dim, rows, scale, packed, ids, vocab: ids, unk: meta.unk };
}

/** Normalized Float32Array for a text, or null when no token is known. */
export function embed(model, text) {
  const { dim, scale, packed, ids, unk } = model;
  const v = new Float32Array(dim);
  let n = 0;
  for (const t of tokenize(text, ids)) {
    const r = ids.get(t);
    if (r == null || r === unk) continue;
    const s = scale[r], base = r * dim / 2;
    for (let j = 0; j < dim / 2; j++) {
      const b = packed[base + j];
      const lo = b & 15, hi = b >> 4;
      v[2 * j] += (lo > 7 ? lo - 16 : lo) * s;
      v[2 * j + 1] += (hi > 7 ? hi - 16 : hi) * s;
    }
    n++;
  }
  if (!n) return null;
  let norm = 0;
  for (let i = 0; i < dim; i++) norm += v[i] * v[i];
  norm = Math.sqrt(norm) || 1;
  for (let i = 0; i < dim; i++) v[i] /= norm;
  return v;
}

/** Quantize a normalized vector to int8 (x127) for the document index. */
export function toInt8(v) {
  const q = new Int8Array(v.length);
  for (let i = 0; i < v.length; i++) q[i] = Math.max(-127, Math.min(127, Math.round(v[i] * 127)));
  return q;
}

const STOP = new Set('the a an and or of to in on at for with by from is are was were be been it its this that these those what which who whom how why when where do does did not no yes i me my you your we our they them their he she his her as if so but than then there here about into over under up down out very can could would should will just'.split(' '));

/** Query terms for the keyword part: words of 3+ letters (not stop words) and single Han characters. */
export function keywords(q) {
  const words = (foldCase(q).match(/[\p{L}\p{N}]+/gu) || []).flatMap((w) => (/\p{Script=Han}/u.test(w) ? [...w] : [w]));
  return [...new Set(words.filter((w) => /\p{Script=Han}/u.test(w) || (w.length >= 3 && !STOP.has(w))))];
}

/**
 * True when the model knows word w: it is one whole token, or it splits into 2 or 3 word pieces of 3 or more
 * letters each ("thankfulness" is thankful ##ness, "serenity" is ser ##enity). A made-up word splits into
 * short pieces ("zzqxv" is z ##z ##q ##x ##v, "asdf" is as ##df, "qwer" is q ##wer). On 40 real words and 31
 * made-up ones (late 2026), this kept 38 real words (not "equanimity", e ##qua ##ni ##mity, or "grieving",
 * gr ##ieving) and let in 2 made-up ones ("flurgen", "foobar"), which then get weak idea matches.
 */
function knownWord(model, w) {
  if (model.ids.has(w)) return true;
  const pieces = wordPiece(w, model.ids);
  return pieces.length >= 2 && pieces.length <= 3 && pieces.every((p) => p.replace(/^##/, '').length >= 3);
}

/**
 * True when a word of the query (not a stop word, 2+ letters) is a word the model knows (knownWord). The
 * mean of a made-up word's pieces lands near random texts with a meaning score as high as a real query's
 * (0.31 for "asdf qwer", 0.26 for "loneliness"), so the page keeps meaning-only results only for a query
 * with a known word.
 */
export function knowsAWord(model, query) {
  if (!model) return false;
  return preTokenize(query).some((w) => w.length >= 2 && /\p{L}/u.test(w) && !STOP.has(w) && knownWord(model, w));
}

/** True when every letter and digit of q is a Han character. */
const hanOnly = (q) => { const c = String(q).match(/[\p{L}\p{N}]/gu) || []; return c.length > 0 && c.every((ch) => /\p{Script=Han}/u.test(ch)); };

/**
 * Rank documents (model may be null: keyword part only). vecs: Int8Array (n x dim); texts: lower-cased search text per doc.
 * Score = cosine similarity + a keyword bonus (exact terms, with a bonus for the title).
 * A query of Han characters only scores on exact matches: the model knows few Han characters, and the
 * vector of one character puts a text full of it far above a text about it.
 * A doc that the whole query names goes first: names[d] (from loadIndex) holds its title and the short
 * names the pack gave it ("Smith" for "Jane Smith, 1901"). A word in many titles cannot do this: when many
 * titles read "Smith on …", a bonus for the word lifts them all. The doc's score rises to the best other
 * score at most, so the share of the top score that the page keeps does not move, and every other doc keeps
 * its score. Each result is [doc, score, exact]: exact when a query word is in the doc or the query names it.
 */
export function rank(model, query, { vecs, dim, texts, titles, names }, { limit = 40, filter } = {}) {
  const qv = model && !hanOnly(query) ? embed(model, query) : null;
  const terms = keywords(query);
  const whole = names ? wordsOf(query) : '';
  const n = texts.length;
  const out = [];
  for (let d = 0; d < n; d++) {
    if (filter && !filter(d)) continue;
    let s = 0, exact = false;
    if (qv) {
      const off = d * dim;
      for (let i = 0; i < dim; i++) s += qv[i] * vecs[off + i];
      s /= 127;
    }
    if (terms.length) {
      let hit = 0, inTitle = 0;
      for (const t of terms) {
        if (texts[d].includes(t)) hit++;
        if (titles[d].includes(t)) inTitle++;
      }
      s += 0.12 * (hit / terms.length) + 0.06 * (inTitle / terms.length);
      exact = hit > 0;
    }
    const named = whole !== '' && names[d].includes(whole);
    out.push([d, s, named, s, exact || named]);
  }
  let best = -Infinity;
  for (const r of out) if (!r[2] && r[1] > best) best = r[1];
  for (const r of out) if (r[2]) r[1] = Math.max(r[1], best);
  out.sort((a, b) => (b[2] - a[2]) || (b[1] - a[1]) || (b[3] - a[3])); // named first; then score; then own score
  return out.slice(0, limit).map(([d, s, , , exact]) => [d, s, exact]);
}

/**
 * A short hash of the bytes of an ArrayBuffer (FNV-1a, 32 bits, 8 hex digits): index.json names the vecs.bin it
 * was built with (vecsHash). Not a security hash: it tells two builds apart, with no async call.
 */
export function bytesHash(buf) {
  const b = new Uint8Array(buf);
  let x = 0x811c9dc5;
  for (let i = 0; i < b.length; i++) x = Math.imul(x ^ b[i], 0x01000193) >>> 0;
  return x.toString(16).padStart(8, '0');
}

const mismatch = (message) => Object.assign(new Error(`search index: ${message}`), { code: 'index-mismatch' });

/**
 * The index as rank() reads it, from index.json and the ArrayBuffer of vecs.bin. titles are folded like the
 * query keywords; names[d] is the word form of the title and of each name in docs[d].names. Throws (code
 * 'index-mismatch') when vecs.bin does not hold count x dim values or does not hash to the vecsHash that
 * index.json names: the two files come from different builds (one of them cached), and a pair of the same
 * size would score each doc on another doc's vector.
 */
export function loadIndex(ix, buf) {
  const vecs = new Int8Array(buf);
  if (vecs.length !== ix.count * ix.dim) throw mismatch(`vecs.bin holds ${vecs.length} values; index.json needs ${ix.count} x ${ix.dim}`);
  const got = bytesHash(buf);
  if (got !== ix.vecsHash) throw mismatch(`vecs.bin hashes to ${got}; index.json names ${ix.vecsHash ?? 'no hash'}`);
  return {
    docs: ix.docs, dim: ix.dim, vecs, texts: ix.text,
    titles: ix.docs.map((d) => foldCase(d.title)),
    names: ix.docs.map((d) => [d.title, ...(d.names || [])].map(wordsOf)),
  };
}

/** The search files that load on first use (never precached): the index pair, then the model pair. */
export const searchFiles = ({ model = MODEL, modelDir = 'model/', indexDir = 'data/search/' } = {}) =>
  [`${indexDir}index.json`, `${indexDir}vecs.bin`, `${modelDir}${model}.json`, `${modelDir}${model}.bin`];

let used = false;
/** True once this page started to load a search file (the router warms them for the offline copy). */
export const searchUsed = () => used;
let deepFiles = [];
/** The chapter-search files this page loaded (the router warms them too, after a first visit). */
export const deepFilesUsed = () => deepFiles;

/**
 * The browser side: fetch the index (index.json + vecs.bin) and the model (.json + .bin) from this site.
 * Each loads once; a failed load is forgotten, so the next call tries again (for example, back online).
 * When the two index files do not pair (loadIndex), both files are
 * fetched once more from the server; only a second mismatch is an error.
 */
export function makeSearchData({ model = MODEL, modelDir = 'model/', indexDir = 'data/search/', fetchFn = (...a) => fetch(...a), forget } = {}) {
  const get = (path, as, init) => fetchFn(path, init).then((r) => {
    if (!r.ok) throw new Error(`${path}: ${r.status}`);
    return r[as]();
  });
  const [ixJson, ixBin, modelJson, modelBin] = searchFiles({ model, modelDir, indexDir });
  const files = [ixJson, ixBin];
  let raw = null; // index.json of the loaded pair: the chapter-search vectors must pair with it
  const loadPair = (init) => Promise.all([get(files[0], 'json', init), get(files[1], 'arrayBuffer', init)])
    .then(([ix, buf]) => { const idx = loadIndex(ix, buf); raw = ix; return idx; });
  let indexP = null;
  let modelP = null;
  let deepP = null;
  let deepTries = 0; // a failed wasm start stays failed in its module: a new try imports a new copy
  return {
    fetchIndex() {
      used = true;
      indexP ||= loadPair()
        .catch(async (e) => {
          if (e?.code !== 'index-mismatch') throw e;
          // The worker replaces the active generation on reload. Other windows keep their cached pairs.
          await forget?.(files);
          return loadPair({ cache: 'reload' });
        })
        .catch((e) => { indexP = null; throw e; });
      return indexP;
    },
    fetchModel() {
      used = true;
      modelP ||= Promise.all([get(modelJson, 'json'), get(modelBin, 'arrayBuffer')])
        .then(([meta, buf]) => loadModel(meta, buf))
        .catch((e) => { modelP = null; throw e; });
      return modelP;
    },
    /**
     * Chapter search (deep.js), only after the reader asked for it: the vectors of this index (indexDir deep.json +
     * deep.bin), the runtime (ortDir), and the model in chunks (bgeDir/manifest.json). The small files come first and
     * are checked before any model byte loads: a pair from another build is fetched once more from the server, and
     * a site that turned chapter search off rejects with code 'deep-off'. onBytes(n, total) reports the model
     * download. Resolves to { encode, deep, direction }; a failed load is forgotten (resetDeep() forgets a loaded one).
     */
    fetchDeep({ onBytes = () => {}, ortDir = 'ort/', bgeDir = `${modelDir}bge/` } = {}) {
      deepP ||= (async () => {
        await this.fetchIndex();
        const manifest = await get(`${bgeDir}manifest.json`, 'json');
        // The files to fetch again when the worker first takes control (router.js), known before any of them loads.
        const runtime = Object.keys(manifest.ort.files).map((f) => `${ortDir}${f}`);
        deepFiles = [`${bgeDir}manifest.json`, `${bgeDir}${manifest.vocab.file}`, ...manifest.chunks.map((c) => `${bgeDir}${c.file}`), ...runtime, `${indexDir}deep.json`, `${indexDir}deep.bin`];
        const pair = (init) => Promise.all([get(`${indexDir}deep.json`, 'json', init), get(`${indexDir}deep.bin`, 'arrayBuffer', init)])
          .then(([dj, buf]) => { loadDeep(dj, buf, raw, null, { anyModel: true }); return [dj, buf]; });
        const [dj, buf] = await pair().catch((e) => (e?.code === 'deep-mismatch' ? pair({ cache: 'reload' }) : Promise.reject(e)));
        const deep = loadDeep(dj, buf, raw, manifest.sha256); // vectors of this model, before the 34 MB
        const base = globalThis.document?.baseURI ?? globalThis.location?.href;
        const tries = deepTries++;
        const ort = await import(new URL(`${ortDir}ort.wasm.min.mjs${tries ? `?try=${tries}` : ''}`, base).href);
        // Same origin only: without wasmPaths the runtime looks for its wasm next to its own URL or on a CDN.
        ort.env.wasm.wasmPaths = new URL(ortDir, base).href;
        ort.env.wasm.numThreads = 1;
        ort.env.wasm.proxy = false;
        const modelBytes = await loadChunks(manifest, (f) => get(`${bgeDir}${f}`, 'arrayBuffer'), (n) => onBytes(n, manifest.total));
        const vocabText = await get(`${bgeDir}${manifest.vocab.file}`, 'text');
        if (fnv(new TextEncoder().encode(vocabText)) !== manifest.vocab.fnv) throw Object.assign(new Error('vocab.json is not the one the manifest names'), { code: 'deep-mismatch' });
        const vocab = new Map(JSON.parse(vocabText).map((t, i) => [t, i]));
        const enc = await makeEncoder(ort, modelBytes, vocab, tokenize);
        return { encode: enc.encode, deep, direction: Float32Array.from(manifest.direction) };
      })().catch((e) => { deepP = null; throw e; });
      return deepP;
    },
    /** Forget a loaded chapter search (after it failed on a query): the next fetchDeep() starts again. */
    resetDeep() { deepP = null; },
    /**
     * True when this browser already holds the chapter-search model (the service worker's cache): then a reader who
     * asked for it once gets it with no new download. False without CacheStorage.
     */
    async deepCached({ bgeDir = `${modelDir}bge/` } = {}) {
      try {
        const base = globalThis.document?.baseURI ?? globalThis.location?.href;
        const m = await caches.match(new URL(`${bgeDir}manifest.json`, base).href);
        if (!m) return false;
        const manifest = await m.json();
        for (const c of manifest.chunks) if (!(await caches.match(new URL(`${bgeDir}${c.file}`, base).href))) return false;
        return true;
      } catch { return false; }
    },
  };
}
